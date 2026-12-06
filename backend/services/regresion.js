// =====================================================
// regresion.js - Análisis de regresión lineal simple y múltiple
// Estimación por mínimos cuadrados ordinarios (MCO):
//   Y = β0 + β1·X1 + β2·X2 + ... + βk·Xk + u
//
// Devuelve los coeficientes, su error estándar y su estadístico t (prueba de
// hipótesis H0: βj = 0), el coeficiente de determinación R² y el R² ajustado,
// la prueba F de significación global, los residuos y las predicciones.
// =====================================================

const MAX_OBSERVACIONES = 500;
const MAX_VARIABLES = 10;

// ---------- Álgebra ----------

// Resuelve A·x = b por eliminación de Gauss con pivoteo parcial
function resolver(A, b) {
  const n = A.length;
  const M = A.map((fila, i) => [...fila, b[i]]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let f = col + 1; f < n; f++) if (Math.abs(M[f][col]) > Math.abs(M[piv][col])) piv = f;
    if (Math.abs(M[piv][col]) < 1e-12) {
      throw new Error('Las variables explicativas están relacionadas entre sí (colinealidad exacta): quita una de ellas.');
    }
    [M[col], M[piv]] = [M[piv], M[col]];
    for (let f = 0; f < n; f++) {
      if (f === col) continue;
      const factor = M[f][col] / M[col][col];
      for (let c = col; c <= n; c++) M[f][c] -= factor * M[col][c];
    }
  }
  return M.map((fila, i) => fila[n] / fila[i]);
}

// Inversa de una matriz simétrica (la de X'X), por Gauss-Jordan
function invertir(A) {
  const n = A.length;
  const M = A.map((fila, i) => [...fila, ...fila.map((_, j) => (i === j ? 1 : 0))]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let f = col + 1; f < n; f++) if (Math.abs(M[f][col]) > Math.abs(M[piv][col])) piv = f;
    if (Math.abs(M[piv][col]) < 1e-12) {
      throw new Error('Las variables explicativas están relacionadas entre sí (colinealidad exacta): quita una de ellas.');
    }
    [M[col], M[piv]] = [M[piv], M[col]];
    const d = M[col][col];
    for (let c = 0; c < 2 * n; c++) M[col][c] /= d;
    for (let f = 0; f < n; f++) {
      if (f === col) continue;
      const factor = M[f][col];
      for (let c = 0; c < 2 * n; c++) M[f][c] -= factor * M[col][c];
    }
  }
  return M.map((fila) => fila.slice(n));
}

// ---------- Distribuciones (para los valores p) ----------

// Función beta incompleta regularizada I_x(a, b), por fracciones continuas
function betaIncompleta(x, a, b) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const lnBeta = lnGamma(a) + lnGamma(b) - lnGamma(a + b);
  const frente = Math.exp(a * Math.log(x) + b * Math.log(1 - x) - lnBeta);
  if (x < (a + 1) / (a + b + 2)) return (frente * fraccionContinua(x, a, b)) / a;
  return 1 - (Math.exp(b * Math.log(1 - x) + a * Math.log(x) - lnBeta) * fraccionContinua(1 - x, b, a)) / b;
}

function fraccionContinua(x, a, b) {
  const TINY = 1e-30;
  let c = 1;
  let d = 1 - ((a + b) * x) / (a + 1);
  if (Math.abs(d) < TINY) d = TINY;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= 300; m++) {
    const m2 = 2 * m;
    let num = (m * (b - m) * x) / ((a + m2 - 1) * (a + m2));
    d = 1 + num * d; if (Math.abs(d) < TINY) d = TINY;
    c = 1 + num / c; if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    h *= d * c;
    num = (-(a + m) * (a + b + m) * x) / ((a + m2) * (a + m2 + 1));
    d = 1 + num * d; if (Math.abs(d) < TINY) d = TINY;
    c = 1 + num / c; if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < 1e-12) break;
  }
  return h;
}

// Logaritmo de la función gamma (aproximación de Lanczos)
function lnGamma(z) {
  const g = [76.18009172947146, -86.50532032941677, 24.01409824083091,
    -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let x = z;
  let y = z;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (let j = 0; j < 6; j++) ser += g[j] / ++y;
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

// Valor p a dos colas de la distribución t con gl grados de libertad
function pValorT(t, gl) {
  if (!Number.isFinite(t) || gl <= 0) return null;
  return betaIncompleta(gl / (gl + t * t), gl / 2, 0.5);
}

// Valor p (cola derecha) de la distribución F
function pValorF(f, gl1, gl2) {
  if (!Number.isFinite(f) || f <= 0 || gl1 <= 0 || gl2 <= 0) return null;
  return betaIncompleta(gl2 / (gl2 + gl1 * f), gl2 / 2, gl1 / 2);
}

// ---------- Validación ----------

// datos: { variables: [nombres de las X], filas: [{ y, x: [..] }] } o
//        { variables, y: [...], x: [[...]] }
function validarDatos(body) {
  if (!body || typeof body !== 'object') throw new Error('Datos vacíos.');

  let filas = body.filas;
  if (!Array.isArray(filas)) {
    if (Array.isArray(body.y) && Array.isArray(body.x)) {
      filas = body.y.map((v, i) => ({ y: v, x: body.x[i] }));
    } else {
      throw new Error('Ingresa las observaciones de la regresión.');
    }
  }
  if (filas.length === 0) throw new Error('Ingresa las observaciones de la regresión.');
  if (filas.length > MAX_OBSERVACIONES) throw new Error(`La regresión admite como máximo ${MAX_OBSERVACIONES} observaciones.`);

  const k = Array.isArray(body.variables) && body.variables.length
    ? body.variables.length
    : (Array.isArray(filas[0].x) ? filas[0].x.length : 1);
  if (!Number.isInteger(k) || k < 1 || k > MAX_VARIABLES) {
    throw new Error(`El número de variables explicativas debe estar entre 1 y ${MAX_VARIABLES}.`);
  }
  if (filas.length < k + 2) {
    throw new Error(`Con ${k} variable${k > 1 ? 's' : ''} explicativa${k > 1 ? 's' : ''} se necesitan al menos ${k + 2} observaciones.`);
  }

  const nombres = Array.isArray(body.variables) && body.variables.length
    ? body.variables.map((n, j) => {
      const t = String(n ?? '').trim() || `X${j + 1}`;
      if (t.length > 50) throw new Error('Cada nombre de variable admite máximo 50 caracteres.');
      return t;
    })
    : Array.from({ length: k }, (_, j) => `X${j + 1}`);
  if (new Set(nombres.map((n) => n.toLowerCase())).size !== nombres.length) {
    throw new Error('Hay variables explicativas con el mismo nombre.');
  }

  const numero = (v, donde) => {
    const n = typeof v === 'number' ? v : Number(v);
    if (v === null || v === undefined || v === '' || !Number.isFinite(n)) throw new Error(`${donde} no es un número válido.`);
    return n;
  };

  const Y = [];
  const X = [];
  filas.forEach((f, i) => {
    Y.push(numero(f.y, `El valor de Y en la observación ${i + 1}`));
    const fila = Array.isArray(f.x) ? f.x : [f.x];
    if (fila.length !== k) throw new Error(`La observación ${i + 1} debe tener ${k} valor${k > 1 ? 'es' : ''} de las variables explicativas.`);
    X.push(fila.map((v, j) => numero(v, `El valor de ${nombres[j]} en la observación ${i + 1}`)));
  });

  const dependiente = String(body.dependiente ?? 'Y').trim() || 'Y';
  if (dependiente.length > 50) throw new Error('El nombre de la variable dependiente admite máximo 50 caracteres.');

  return { dependiente, variables: nombres, Y, X };
}

// ---------- Estimación ----------

function estimar(datos) {
  const d = validarDatos(datos);
  const { Y, X, variables } = d;
  const n = Y.length;
  const k = variables.length;
  const p = k + 1;                      // parámetros, incluida la constante

  // Matriz de diseño con la columna de unos (la constante)
  const D = X.map((fila) => [1, ...fila]);

  // Ecuaciones normales: (X'X)·β = X'Y
  const XtX = Array.from({ length: p }, (_, i) =>
    Array.from({ length: p }, (_, j) => D.reduce((a, fila) => a + fila[i] * fila[j], 0)));
  const XtY = Array.from({ length: p }, (_, i) => D.reduce((a, fila, t) => a + fila[i] * Y[t], 0));
  const beta = resolver(XtX.map((f) => [...f]), [...XtY]);

  const ajustados = D.map((fila) => fila.reduce((a, v, j) => a + v * beta[j], 0));
  const residuos = Y.map((y, i) => y - ajustados[i]);

  const media = Y.reduce((a, v) => a + v, 0) / n;
  const sct = Y.reduce((a, y) => a + (y - media) ** 2, 0);            // suma de cuadrados total
  const sce = residuos.reduce((a, e) => a + e * e, 0);                // suma de cuadrados del error
  const scr = sct - sce;                                             // suma de cuadrados de la regresión
  const gl = n - p;
  const r2 = sct === 0 ? 1 : scr / sct;
  const r2Ajustado = gl > 0 && sct !== 0 ? 1 - ((1 - r2) * (n - 1)) / gl : null;
  const varianza = gl > 0 ? sce / gl : null;                          // σ² estimada
  const errorEstandar = varianza === null ? null : Math.sqrt(varianza);

  // Errores estándar de los coeficientes: raíz de la diagonal de σ²·(X'X)⁻¹
  let inversa = null;
  try { inversa = invertir(XtX.map((f) => [...f])); } catch (_) { inversa = null; }

  const nombresCoef = ['Constante (β₀)', ...variables];
  const coeficientes = beta.map((valor, j) => {
    const ee = inversa && varianza !== null ? Math.sqrt(Math.max(varianza * inversa[j][j], 0)) : null;
    const t = ee && ee > 0 ? valor / ee : null;
    return {
      nombre: nombresCoef[j],
      variable: j === 0 ? null : variables[j - 1],
      valor,
      errorEstandar: ee,
      t,
      pValor: t === null ? null : pValorT(t, gl),
      significativo: t === null ? null : pValorT(t, gl) < 0.05,
    };
  });

  // Prueba F de significación global
  const f = gl > 0 && k > 0 && sce > 0 ? (scr / k) / (sce / gl) : null;
  const prueba = {
    f,
    glNumerador: k,
    glDenominador: gl,
    pValor: f === null ? null : pValorF(f, k, gl),
    significativa: f === null ? null : pValorF(f, k, gl) < 0.05,
  };

  // Correlación simple, solo cuando hay una variable explicativa
  const correlacion = k === 1 ? Math.sign(beta[1]) * Math.sqrt(Math.max(r2, 0)) : null;

  const signo = (v) => (v >= 0 ? '+' : '−');
  const ecuacion = `${d.dependiente} = ${beta[0].toFixed(4)}`
    + variables.map((v, j) => ` ${signo(beta[j + 1])} ${Math.abs(beta[j + 1]).toFixed(4)}·${v}`).join('');

  return {
    dependiente: d.dependiente,
    variables,
    n,
    k,
    coeficientes,
    ecuacion,
    r2,
    r2Ajustado,
    correlacion,
    errorEstandar,
    sumaCuadrados: { total: sct, regresion: scr, error: sce },
    gradosLibertad: gl,
    prueba,
    observaciones: Y.map((y, i) => ({
      i: i + 1,
      y,
      x: X[i],
      ajustado: ajustados[i],
      residuo: residuos[i],
    })),
  };
}

// Predice Y para nuevos valores de las X
function predecir(modelo, nuevas) {
  if (!Array.isArray(nuevas) || nuevas.length === 0) return [];
  if (nuevas.length > 100) throw new Error('Se admiten como máximo 100 predicciones a la vez.');
  const beta = modelo.coeficientes.map((c) => c.valor);
  return nuevas.map((fila, i) => {
    const x = Array.isArray(fila) ? fila : fila.x;
    if (!Array.isArray(x) || x.length !== modelo.k) {
      throw new Error(`La predicción ${i + 1} debe tener ${modelo.k} valor${modelo.k > 1 ? 'es' : ''}.`);
    }
    const valores = x.map((v, j) => {
      const n = typeof v === 'number' ? v : Number(v);
      if (v === null || v === undefined || v === '' || !Number.isFinite(n)) {
        throw new Error(`El valor de ${modelo.variables[j]} en la predicción ${i + 1} no es un número válido.`);
      }
      return n;
    });
    return { x: valores, y: beta[0] + valores.reduce((a, v, j) => a + v * beta[j + 1], 0) };
  });
}

// Estima el modelo y, si se piden, calcula las predicciones
function analizar(datos) {
  const modelo = estimar(datos);
  modelo.predicciones = datos && datos.predicciones ? predecir(modelo, datos.predicciones) : [];
  return modelo;
}

module.exports = { analizar, estimar, predecir, validarDatos, pValorT, pValorF };
