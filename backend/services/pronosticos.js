// =====================================================
// pronosticos.js - Pronósticos sobre series de tiempo
// Cálculo puro (sin base de datos) de los métodos cuantitativos del curso:
//   Métodos de suavización
//     promedio_movil            : promedios móviles simples de orden k
//     promedio_movil_ponderado  : promedios móviles con pesos
//     suavizacion_exponencial   : F(t+1) = α·Y(t) + (1 − α)·F(t)
//   Proyección de la tendencia
//     tendencia                 : mínimos cuadrados, Y = a + b·t
//     semipromedios             : Yc = a + b·x (datos pares e impares)
//   Estacionalidad
//     estacional                : índices por razón al promedio móvil centrado,
//                                 desestacionalización y tendencia ajustada
//
// Medidas de error en todos los métodos: ME, MAD, MSE, RMSE y MAPE.
// =====================================================

const METODOS = {
  promedio_movil: 'Promedios móviles simples',
  promedio_movil_ponderado: 'Promedios móviles ponderados',
  suavizacion_exponencial: 'Suavización exponencial',
  tendencia: 'Proyección de la tendencia (mínimos cuadrados)',
  semipromedios: 'Semipromedios',
  estacional: 'Estacional (tendencia ajustada por estacionalidad)',
};

const MAX_OBSERVACIONES = 500;
const MAX_FUTUROS = 60;

// ---------- Validación ----------

function validarMetodo(metodo) {
  if (!Object.prototype.hasOwnProperty.call(METODOS, metodo)) {
    throw new Error('El método debe ser promedio_movil, promedio_movil_ponderado, suavizacion_exponencial, tendencia, semipromedios o estacional.');
  }
}

// Acepta [{ etiqueta?, valor }] o una lista simple de números
function validarObservaciones(lista, minimo = 2) {
  if (!Array.isArray(lista) || lista.length === 0) throw new Error('Ingresa los datos históricos de la serie.');
  if (lista.length > MAX_OBSERVACIONES) throw new Error(`La serie admite como máximo ${MAX_OBSERVACIONES} observaciones.`);
  const obs = lista.map((o, i) => {
    const bruto = o !== null && typeof o === 'object' ? o.valor : o;
    const valor = typeof bruto === 'number' ? bruto : Number(bruto);
    if (bruto === null || bruto === undefined || bruto === '' || !Number.isFinite(valor)) {
      throw new Error(`El valor del periodo ${i + 1} no es un número válido.`);
    }
    const etiqueta = o !== null && typeof o === 'object' && o.etiqueta ? String(o.etiqueta).trim() : String(i + 1);
    if (etiqueta.length > 50) throw new Error('Cada etiqueta de periodo admite máximo 50 caracteres.');
    return { t: i + 1, etiqueta, valor };
  });
  if (obs.length < minimo) throw new Error(`Este método necesita al menos ${minimo} observaciones.`);
  return obs;
}

function entero(valor, etiqueta, min, max) {
  const n = typeof valor === 'number' ? valor : Number(valor);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new Error(`${etiqueta} debe ser un entero entre ${min} y ${max}.`);
  }
  return n;
}

// ---------- Medidas de error ----------

// filas: [{ real, pronostico }] (las que no tienen pronóstico se ignoran)
function medidasError(filas) {
  const comp = filas.filter((f) => f.pronostico !== null && f.pronostico !== undefined);
  if (comp.length === 0) return null;
  let sumaE = 0; let sumaAbs = 0; let sumaCuad = 0; let sumaPct = 0; let conPct = 0;
  comp.forEach((f) => {
    const e = f.real - f.pronostico;
    sumaE += e;
    sumaAbs += Math.abs(e);
    sumaCuad += e * e;
    if (f.real !== 0) { sumaPct += Math.abs(e / f.real); conPct++; }
  });
  const n = comp.length;
  return {
    n,
    me: sumaE / n,                                   // error medio (sesgo)
    mad: sumaAbs / n,                                // error medio absoluto
    mse: sumaCuad / n,                               // error medio cuadrático
    rmse: Math.sqrt(sumaCuad / n),
    mape: conPct ? (sumaPct / conPct) * 100 : null,  // error medio absoluto porcentual
  };
}

// Completa cada fila con su error (y deja null donde no hay pronóstico)
function conErrores(obs, pronosticos) {
  return obs.map((o, i) => {
    const p = pronosticos[i];
    const hay = p !== null && p !== undefined && Number.isFinite(p);
    const error = hay ? o.valor - p : null;
    return {
      t: o.t,
      etiqueta: o.etiqueta,
      real: o.valor,
      pronostico: hay ? p : null,
      error,
      errorAbs: hay ? Math.abs(error) : null,
      errorCuad: hay ? error * error : null,
      errorPct: hay && o.valor !== 0 ? Math.abs(error / o.valor) * 100 : null,
    };
  });
}

// ---------- Métodos de suavización ----------

// F(t+1) = promedio de las últimas k observaciones
function promedioMovil(obs, k) {
  const pron = obs.map(() => null);
  for (let i = k; i < obs.length; i++) {
    let suma = 0;
    for (let j = i - k; j < i; j++) suma += obs[j].valor;
    pron[i] = suma / k;
  }
  // Pronóstico del siguiente periodo
  let suma = 0;
  for (let j = obs.length - k; j < obs.length; j++) suma += obs[j].valor;
  return { pron, siguiente: suma / k };
}

// Igual que el anterior, pero con pesos: el primer peso es el del dato más antiguo
function promedioMovilPonderado(obs, pesos) {
  const k = pesos.length;
  const total = pesos.reduce((a, p) => a + p, 0);
  const pron = obs.map(() => null);
  const calcular = (desde) => {
    let suma = 0;
    for (let j = 0; j < k; j++) suma += pesos[j] * obs[desde + j].valor;
    return suma / total;
  };
  for (let i = k; i < obs.length; i++) pron[i] = calcular(i - k);
  return { pron, siguiente: calcular(obs.length - k) };
}

// F(1) = Y(1); F(t+1) = α·Y(t) + (1 − α)·F(t)
function suavizacionExponencial(obs, alfa) {
  const pron = obs.map(() => null);
  let f = obs[0].valor;
  for (let i = 1; i < obs.length; i++) {
    pron[i] = f;
    f = alfa * obs[i].valor + (1 - alfa) * f;
  }
  return { pron, siguiente: f };
}

// ---------- Mínimos cuadrados ----------

// Ajusta Y = a + b·x por mínimos cuadrados
function minimosCuadrados(xs, ys) {
  const n = xs.length;
  const sx = xs.reduce((a, v) => a + v, 0);
  const sy = ys.reduce((a, v) => a + v, 0);
  const sxy = xs.reduce((a, v, i) => a + v * ys[i], 0);
  const sxx = xs.reduce((a, v) => a + v * v, 0);
  const den = n * sxx - sx * sx;
  if (Math.abs(den) < 1e-12) throw new Error('No se puede ajustar la recta: los periodos no varían.');
  const b = (n * sxy - sx * sy) / den;
  const a = (sy - b * sx) / n;
  return { a, b, sumas: { n, sumaX: sx, sumaY: sy, sumaXY: sxy, sumaX2: sxx } };
}

// Coeficiente de determinación de un ajuste
function r2De(reales, ajustados) {
  const media = reales.reduce((a, v) => a + v, 0) / reales.length;
  let sct = 0; let sce = 0;
  reales.forEach((y, i) => { sct += (y - media) ** 2; sce += (y - ajustados[i]) ** 2; });
  return sct === 0 ? 1 : 1 - sce / sct;
}

const etiquetaFutura = (obs, k) => `t+${k}`;

// Y = a + b·t, con t = 1, 2, 3, ...
function tendencia(obs, futuros) {
  const xs = obs.map((o) => o.t);
  const ys = obs.map((o) => o.valor);
  const { a, b, sumas } = minimosCuadrados(xs, ys);
  const pron = xs.map((t) => a + b * t);
  const siguientes = [];
  for (let k = 1; k <= futuros; k++) {
    const t = obs.length + k;
    siguientes.push({ t, etiqueta: etiquetaFutura(obs, k), valor: a + b * t });
  }
  return {
    pron,
    siguientes,
    detalle: {
      tipo: 'tendencia',
      a, b, sumas,
      r2: r2De(ys, pron),
      ecuacion: `Y = ${a.toFixed(4)} + ${b.toFixed(4)}·t`,
    },
  };
}

// Semipromedios: divide la serie en dos mitades iguales y usa Yc = a + b·x.
// Con un número impar de observaciones, la del centro se reparte entre las dos mitades.
function semipromedios(obs, futuros) {
  const n = obs.length;
  const valores = obs.map((o) => o.valor);
  const mitad = Math.floor(n / 2);
  const tamanoGrupo = n / 2;                 // 3 con 6 datos; 2.5 con 5 datos
  const impar = n % 2 === 1;

  let suma1 = 0;
  for (let i = 0; i < mitad; i++) suma1 += valores[i];
  let suma2 = 0;
  for (let i = n - mitad; i < n; i++) suma2 += valores[i];
  const mitadCentral = impar ? valores[mitad] / 2 : 0;
  if (impar) { suma1 += mitadCentral; suma2 += mitadCentral; }

  const semi1 = suma1 / tamanoGrupo;
  const semi2 = suma2 / tamanoGrupo;
  const b = (semi2 - semi1) / tamanoGrupo;
  const a = semi2;                           // a = valor del segundo semipromedio

  // x = 0 en la observación que marca el origen (la primera del segundo grupo,
  // o la central cuando el número de datos es impar)
  const origen = mitad + 1;                  // posición 1..n
  const pron = obs.map((o) => a + b * (o.t - origen));
  const siguientes = [];
  for (let k = 1; k <= futuros; k++) {
    const t = n + k;
    siguientes.push({ t, etiqueta: etiquetaFutura(obs, k), valor: a + b * (t - origen), x: t - origen });
  }
  return {
    pron,
    siguientes,
    detalle: {
      tipo: 'semipromedios',
      datos: impar ? 'impares' : 'pares',
      semi1, semi2, a, b,
      tamanoGrupo,
      mitadCentral: impar ? mitadCentral : null,
      origen: obs[origen - 1].etiqueta,
      r2: r2De(valores, pron),
      ecuacion: `Yc = ${a.toFixed(2)} + ${b.toFixed(2)}·x`,
    },
  };
}

// ---------- Estacionalidad ----------

// Promedio móvil centrado de longitud L (con L par se promedian dos promedios móviles)
function promedioMovilCentrado(valores, L) {
  const n = valores.length;
  const cma = valores.map(() => null);
  if (n < L + 1) return cma;
  if (L % 2 === 0) {
    const m = L / 2;
    for (let i = m; i <= n - m - 1; i++) {
      let suma = 0;
      for (let j = i - m; j < i + m; j++) suma += valores[j];
      let suma2 = 0;
      for (let j = i - m + 1; j < i + m + 1; j++) suma2 += valores[j];
      cma[i] = (suma / L + suma2 / L) / 2;
    }
  } else {
    const m = (L - 1) / 2;
    for (let i = m; i <= n - m - 1; i++) {
      let suma = 0;
      for (let j = i - m; j <= i + m; j++) suma += valores[j];
      cma[i] = suma / L;
    }
  }
  return cma;
}

// Método de razón al promedio móvil: índices estacionales, desestacionalización
// y recta de tendencia sobre los datos desestacionalizados.
function estacional(obs, L, futuros) {
  const n = obs.length;
  const valores = obs.map((o) => o.valor);
  const cma = promedioMovilCentrado(valores, L);

  // Componente estacional-irregular de cada periodo con promedio móvil centrado
  const si = valores.map((v, i) => (cma[i] === null || cma[i] === 0 ? null : v / cma[i]));

  // Índice de cada estación: promedio de sus valores estacionales-irregulares
  const crudos = [];
  for (let s = 0; s < L; s++) {
    const propios = [];
    for (let i = s; i < n; i += L) if (si[i] !== null) propios.push(si[i]);
    if (propios.length === 0) throw new Error('No hay datos suficientes para calcular los índices estacionales; agrega más periodos.');
    crudos.push(propios.reduce((a, v) => a + v, 0) / propios.length);
  }
  // Se normalizan para que su promedio sea 1.00 (lo exige el modelo multiplicativo)
  const sumaCrudos = crudos.reduce((a, v) => a + v, 0);
  const indices = crudos.map((v) => (v * L) / sumaCrudos);

  // Y / índice = datos desestacionalizados; sobre ellos se ajusta la tendencia
  const desestacionalizados = valores.map((v, i) => v / indices[i % L]);
  const { a, b } = minimosCuadrados(obs.map((o) => o.t), desestacionalizados);

  const pron = obs.map((o, i) => (a + b * o.t) * indices[i % L]);
  const siguientes = [];
  for (let k = 1; k <= futuros; k++) {
    const t = n + k;
    const indice = indices[(t - 1) % L];
    siguientes.push({
      t,
      etiqueta: etiquetaFutura(obs, k),
      valor: (a + b * t) * indice,
      tendencia: a + b * t,
      indice,
    });
  }

  return {
    pron,
    siguientes,
    detalle: {
      tipo: 'estacional',
      longitud: L,
      indices,
      a, b,
      r2: r2De(desestacionalizados, obs.map((o) => a + b * o.t)),
      ecuacion: `T = ${a.toFixed(4)} + ${b.toFixed(4)}·t  (sobre datos desestacionalizados)`,
      tabla: obs.map((o, i) => ({
        t: o.t,
        etiqueta: o.etiqueta,
        estacion: (i % L) + 1,
        real: o.valor,
        promedioMovilCentrado: cma[i],
        estacionalIrregular: si[i],
        indice: indices[i % L],
        desestacionalizado: desestacionalizados[i],
      })),
    },
  };
}

// ---------- API del servicio ----------

// datos: { metodo, observaciones, k?, pesos?, alfa?, longitudEstacion?, periodosFuturos? }
function analizar(datos) {
  if (!datos || typeof datos !== 'object') throw new Error('Datos vacíos.');
  const metodo = datos.metodo;
  validarMetodo(metodo);
  const futuros = datos.periodosFuturos === undefined || datos.periodosFuturos === null || datos.periodosFuturos === ''
    ? 1 : entero(datos.periodosFuturos, 'El número de periodos a pronosticar', 1, MAX_FUTUROS);

  let obs;
  let pron;
  let siguientes;
  let detalle = null;
  let parametros = {};

  if (metodo === 'promedio_movil') {
    obs = validarObservaciones(datos.observaciones, 2);
    const k = entero(datos.k, 'El orden del promedio móvil (k)', 1, obs.length);
    const r = promedioMovil(obs, k);
    pron = r.pron;
    siguientes = [{ t: obs.length + 1, etiqueta: etiquetaFutura(obs, 1), valor: r.siguiente }];
    parametros = { k };
    detalle = { tipo: 'suavizacion', descripcion: `Promedio de las últimas ${k} observaciones.` };
  } else if (metodo === 'promedio_movil_ponderado') {
    obs = validarObservaciones(datos.observaciones, 2);
    if (!Array.isArray(datos.pesos) || datos.pesos.length === 0) throw new Error('Ingresa los pesos del promedio móvil ponderado.');
    const pesos = datos.pesos.map((p, i) => {
      const v = typeof p === 'number' ? p : Number(p);
      if (!Number.isFinite(v) || v < 0) throw new Error(`El peso ${i + 1} debe ser un número mayor o igual a 0.`);
      return v;
    });
    if (pesos.length > obs.length) throw new Error('Hay más pesos que observaciones.');
    if (pesos.reduce((a, p) => a + p, 0) <= 0) throw new Error('La suma de los pesos debe ser mayor que 0.');
    const r = promedioMovilPonderado(obs, pesos);
    pron = r.pron;
    siguientes = [{ t: obs.length + 1, etiqueta: etiquetaFutura(obs, 1), valor: r.siguiente }];
    parametros = { pesos };
    detalle = { tipo: 'suavizacion', descripcion: 'El primer peso corresponde al dato más antiguo de cada grupo.' };
  } else if (metodo === 'suavizacion_exponencial') {
    obs = validarObservaciones(datos.observaciones, 2);
    const alfa = typeof datos.alfa === 'number' ? datos.alfa : Number(datos.alfa);
    if (!Number.isFinite(alfa) || !(alfa > 0 && alfa <= 1)) throw new Error('La constante de suavización (α) debe estar entre 0 y 1.');
    const r = suavizacionExponencial(obs, alfa);
    pron = r.pron;
    siguientes = [{ t: obs.length + 1, etiqueta: etiquetaFutura(obs, 1), valor: r.siguiente }];
    parametros = { alfa };
    detalle = { tipo: 'suavizacion', descripcion: 'F(t+1) = α·Y(t) + (1 − α)·F(t), con F(1) = Y(1).' };
  } else if (metodo === 'tendencia') {
    obs = validarObservaciones(datos.observaciones, 2);
    const r = tendencia(obs, futuros);
    pron = r.pron; siguientes = r.siguientes; detalle = r.detalle;
  } else if (metodo === 'semipromedios') {
    obs = validarObservaciones(datos.observaciones, 3);
    const r = semipromedios(obs, futuros);
    pron = r.pron; siguientes = r.siguientes; detalle = r.detalle;
  } else {
    obs = validarObservaciones(datos.observaciones, 4);
    const L = entero(datos.longitudEstacion, 'La longitud de la estación', 2, Math.floor(obs.length / 2));
    const r = estacional(obs, L, futuros);
    pron = r.pron; siguientes = r.siguientes; detalle = r.detalle;
    parametros = { longitudEstacion: L };
  }

  const filas = conErrores(obs, pron);
  return {
    metodo,
    nombreMetodo: METODOS[metodo],
    parametros,
    periodosFuturos: siguientes.length,
    filas,
    pronosticos: siguientes,
    medidas: medidasError(filas),
    detalle,
  };
}

// Compara varios métodos sobre la misma serie y los ordena por su MAD
function comparar(observaciones, opciones = {}) {
  const obs = validarObservaciones(observaciones, 3);
  const candidatos = [
    { metodo: 'promedio_movil', k: Math.min(3, obs.length - 1) },
    { metodo: 'promedio_movil_ponderado', pesos: [1, 2, 3] },
    { metodo: 'suavizacion_exponencial', alfa: opciones.alfa ?? 0.2 },
    { metodo: 'tendencia' },
  ];
  if (obs.length >= 3) candidatos.push({ metodo: 'semipromedios' });
  if (opciones.longitudEstacion && obs.length >= 2 * opciones.longitudEstacion) {
    candidatos.push({ metodo: 'estacional', longitudEstacion: opciones.longitudEstacion });
  }
  const filas = [];
  candidatos.forEach((c) => {
    try {
      const r = analizar({ ...c, observaciones, periodosFuturos: 1 });
      if (!r.medidas) return;
      filas.push({
        metodo: r.metodo,
        nombreMetodo: r.nombreMetodo,
        parametros: r.parametros,
        me: r.medidas.me,
        mad: r.medidas.mad,
        mse: r.medidas.mse,
        rmse: r.medidas.rmse,
        mape: r.medidas.mape,
        siguiente: r.pronosticos[0] ? r.pronosticos[0].valor : null,
        mejor: false,
      });
    } catch (_) { /* un método que no aplica a esta serie simplemente no se compara */ }
  });
  if (filas.length) {
    const menor = Math.min(...filas.map((f) => f.mad));
    filas.forEach((f) => { f.mejor = f.mad === menor; });
    filas.sort((a, b) => a.mad - b.mad);
  }
  return filas;
}

// Busca el α que minimiza el MSE (en pasos de 0.05), como sugieren las diapositivas
function mejorAlfa(observaciones) {
  const obs = validarObservaciones(observaciones, 2);
  let mejor = null;
  for (let a = 0.05; a <= 1.0001; a += 0.05) {
    const alfa = Math.round(a * 100) / 100;
    const r = suavizacionExponencial(obs, alfa);
    const m = medidasError(conErrores(obs, r.pron));
    if (!mejor || m.mse < mejor.mse) mejor = { alfa, mse: m.mse, mad: m.mad };
  }
  return mejor;
}

module.exports = {
  METODOS, analizar, comparar, mejorAlfa,
  validarMetodo, validarObservaciones, medidasError, minimosCuadrados, promedioMovilCentrado,
};
