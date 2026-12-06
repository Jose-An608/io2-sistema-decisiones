// =====================================================
// colas.js - Teoría de colas (líneas de espera)
// Cálculo puro (sin base de datos) de las medidas de desempeño:
//   mm1  : modelo básico, un servidor, población infinita
//   mg1  : modelo generalizado, un servidor, servicio con distribución general (σ)
//   mms  : s servidores idénticos, población infinita
//   mm1n : modelo básico con población finita (N clientes)
// Más el costo total de operación y la comparación entre números de servidores.
//
// Notación (igual que en las diapositivas del curso):
//   λ = tasa de llegadas, μ = tasa de servicio de cada servidor, s = servidores,
//   ρ = utilización, P0 = prob. de sistema vacío, Pn = prob. de n clientes,
//   L / Lq = clientes en el sistema / en cola, W / Wq = tiempo en el sistema / en cola.
// =====================================================

const MODELOS = {
  mm1: 'Modelo básico (M/M/1)',
  mg1: 'Modelo generalizado (M/G/1)',
  mms: 'S servidores idénticos (M/M/s)',
  mm1n: 'Población finita (M/M/1/N)',
};
const UNIDADES = ['segundo', 'minuto', 'hora', 'dia'];

const MAX_SERVIDORES = 200;
const MAX_POBLACION = 500;
const MAX_FILAS_COMPARACION = 30;

// ---------- Validación ----------

function positivo(valor, etiqueta) {
  if (typeof valor !== 'number' || !Number.isFinite(valor) || valor <= 0) {
    throw new Error(`${etiqueta} debe ser un número mayor que 0.`);
  }
}

function entero(valor, etiqueta, maximo) {
  if (typeof valor !== 'number' || !Number.isInteger(valor) || valor < 1 || valor > maximo) {
    throw new Error(`${etiqueta} debe ser un entero entre 1 y ${maximo}.`);
  }
}

function validarModelo(modelo) {
  if (!Object.prototype.hasOwnProperty.call(MODELOS, modelo)) {
    throw new Error('El modelo debe ser mm1, mg1, mms o mm1n.');
  }
}

function validarUnidad(unidad) {
  if (!UNIDADES.includes(unidad)) {
    throw new Error('La unidad de tiempo debe ser segundo, minuto, hora o dia.');
  }
}

// Valida las entradas de cada modelo y devuelve solo las que le corresponden
function validarEntradas(modelo, d) {
  validarModelo(modelo);
  positivo(d.lambda, modelo === 'mm1n' ? 'La tasa de llegadas de cada cliente (λ)' : 'La tasa de llegadas (λ)');
  positivo(d.mu, 'La tasa de servicio (μ)');

  const e = { lambda: d.lambda, mu: d.mu, servidores: 1, sigma: null, poblacion: null };

  if (modelo === 'mm1') {
    if (!(e.lambda < e.mu)) {
      throw new Error(`El sistema no es estable: λ (${e.lambda}) debe ser menor que μ (${e.mu}).`);
    }
  } else if (modelo === 'mg1') {
    if (typeof d.sigma !== 'number' || !Number.isFinite(d.sigma) || d.sigma < 0) {
      throw new Error('La desviación estándar del servicio (σ) debe ser un número mayor o igual a 0.');
    }
    if (!(e.lambda < e.mu)) {
      throw new Error(`El sistema no es estable: λ (${e.lambda}) debe ser menor que μ (${e.mu}).`);
    }
    e.sigma = d.sigma;
  } else if (modelo === 'mms') {
    entero(d.servidores, 'El número de servidores (s)', MAX_SERVIDORES);
    e.servidores = d.servidores;
    if (!(e.lambda < e.servidores * e.mu)) {
      throw new Error(`El sistema no es estable: λ (${e.lambda}) debe ser menor que s·μ (${e.servidores * e.mu}).`);
    }
  } else {
    entero(d.poblacion, 'El tamaño de la población (N)', MAX_POBLACION);
    e.poblacion = d.poblacion;
  }
  return e;
}

// Costos opcionales: se piden juntos (costo por servidor, costo de espera y tiempo de operación)
function validarCostos(costos) {
  if (costos === undefined || costos === null) return null;
  if (typeof costos !== 'object') throw new Error('Los costos tienen un formato inválido.');
  const vacio = (v) => v === undefined || v === null || v === '';
  if (vacio(costos.costoServidor) && vacio(costos.costoEspera) && vacio(costos.tiempoOperacion)) return null;

  const { costoServidor, costoEspera } = costos;
  const h = vacio(costos.tiempoOperacion) ? 1 : costos.tiempoOperacion;
  if (typeof costoServidor !== 'number' || !Number.isFinite(costoServidor) || costoServidor < 0) {
    throw new Error('El costo de cada servidor (Cs) debe ser un número mayor o igual a 0.');
  }
  if (typeof costoEspera !== 'number' || !Number.isFinite(costoEspera) || costoEspera < 0) {
    throw new Error('El costo de espera (Cw) debe ser un número mayor o igual a 0.');
  }
  positivo(h, 'El tiempo de operación (h)');
  return { costoServidor, costoEspera, tiempoOperacion: h };
}

// ---------- Modelos ----------

// Resultado común de los cuatro modelos. `pn(n)` es null si no hay fórmula cerrada (M/G/1).
function resultado({ utilizacion, p0, l, lq, w, wq, lambdaEfectiva, probEspera = null, pn = null, maxN = 0 }) {
  return { utilizacion, p0, l, lq, w, wq, lambdaEfectiva, probEspera, pn, maxN };
}

function resolverMM1({ lambda, mu }) {
  const rho = lambda / mu;
  const lq = (lambda * lambda) / (mu * (mu - lambda));
  return resultado({
    utilizacion: rho,
    p0: 1 - rho,
    l: lambda / (mu - lambda),
    lq,
    w: 1 / (mu - lambda),
    wq: lambda / (mu * (mu - lambda)),
    lambdaEfectiva: lambda,
    probEspera: rho,
    pn: (n) => (1 - rho) * rho ** n,
    maxN: 60,
  });
}

// Fórmula de Pollaczek-Khinchine
function resolverMG1({ lambda, mu, sigma }) {
  const rho = lambda / mu;
  const lq = (lambda * lambda * sigma * sigma + rho * rho) / (2 * (1 - rho));
  const wq = lq / lambda;
  return resultado({
    utilizacion: rho,
    p0: 1 - rho,
    l: lq + rho,
    lq,
    w: wq + 1 / mu,
    wq,
    lambdaEfectiva: lambda,
    probEspera: rho,
  });
}

function resolverMMS({ lambda, mu, servidores: s }) {
  const a = lambda / mu;           // carga ofrecida
  const rho = a / s;
  // Términos a^n / n! calculados de forma iterativa (evita desbordes con factoriales grandes)
  const terminos = [1];
  for (let n = 1; n <= s; n++) terminos.push((terminos[n - 1] * a) / n);
  const suma = terminos.slice(0, s).reduce((acc, t) => acc + t, 0);
  const ultimo = terminos[s] / (1 - rho);               // a^s / (s! (1 - ρ))
  const p0 = 1 / (suma + ultimo);
  const lq = (p0 * terminos[s] * rho) / ((1 - rho) * (1 - rho));
  const wq = lq / lambda;
  return resultado({
    utilizacion: rho,
    p0,
    l: lq + a,
    lq,
    w: wq + 1 / mu,
    wq,
    lambdaEfectiva: lambda,
    probEspera: ultimo * p0,     // probabilidad de que un cliente deba esperar (Erlang C)
    pn: (n) => (n <= s ? terminos[n] * p0 : terminos[s] * rho ** (n - s) * p0),
    maxN: 60,
  });
}

function resolverMM1N({ lambda, mu, poblacion: N }) {
  const r = lambda / mu;
  // Pn = N! / (N-n)! · r^n · P0
  const terminos = [1];
  for (let n = 1; n <= N; n++) terminos.push(terminos[n - 1] * (N - n + 1) * r);
  const suma = terminos.reduce((acc, t) => acc + t, 0);
  if (!Number.isFinite(suma)) {
    throw new Error('Los datos producen números demasiado grandes; reduce N o la razón λ/μ.');
  }
  const p0 = 1 / suma;
  const pn = (n) => terminos[n] * p0;
  let l = 0;
  for (let n = 1; n <= N; n++) l += n * pn(n);
  const utilizacion = 1 - p0;
  const lq = l - utilizacion;
  const lambdaEfectiva = lambda * (N - l);       // llegadas que realmente entran al sistema
  return resultado({
    utilizacion,
    p0,
    l,
    lq,
    w: l / lambdaEfectiva,
    wq: lq / lambdaEfectiva,
    lambdaEfectiva,
    probEspera: null,
    pn: (n) => (n <= N ? pn(n) : 0),
    maxN: N,
  });
}

function resolver(modelo, e) {
  switch (modelo) {
    case 'mm1': return resolverMM1(e);
    case 'mg1': return resolverMG1(e);
    case 'mms': return resolverMMS(e);
    default: return resolverMM1N(e);
  }
}

// Tabla de Pn hasta acumular el 99.9 % (o hasta el máximo del modelo)
function distribucion(r) {
  if (!r.pn) return null;
  const filas = [];
  let acumulada = 0;
  for (let n = 0; n <= r.maxN; n++) {
    const p = r.pn(n);
    acumulada += p;
    filas.push({ n, pn: p, acumulada });
    if (n >= 5 && acumulada >= 0.999) break;
  }
  return filas;
}

// ---------- Costos ----------

// Ctotal = h · (Cs · s + Cw · L)
function calcularCostos(costos, servidores, l) {
  if (!costos) return null;
  const costoServidores = costos.costoServidor * servidores * costos.tiempoOperacion;
  const costoEspera = costos.costoEspera * l * costos.tiempoOperacion;
  return { costoServidores, costoEspera, costoTotal: costoServidores + costoEspera };
}

// Compara distintos números de servidores (M/M/s) para elegir el más económico
function comparar(e, costos, servidoresActual) {
  const minimo = Math.floor(e.lambda / e.mu) + 1;     // menor s con λ < s·μ
  const fin = Math.min(Math.max(minimo + 5, servidoresActual), minimo + MAX_FILAS_COMPARACION - 1, MAX_SERVIDORES);
  const filas = [];
  for (let s = minimo; s <= fin; s++) {
    const r = resolverMMS({ lambda: e.lambda, mu: e.mu, servidores: s });
    const c = calcularCostos(costos, s, r.l);
    filas.push({
      servidores: s,
      utilizacion: r.utilizacion,
      probEspera: r.probEspera,
      l: r.l, lq: r.lq, w: r.w, wq: r.wq,
      costoServidores: c ? c.costoServidores : null,
      costoEspera: c ? c.costoEspera : null,
      costoTotal: c ? c.costoTotal : null,
      actual: s === servidoresActual,
      optimo: false,
    });
  }
  if (costos && filas.length) {
    const menor = Math.min(...filas.map((f) => f.costoTotal));
    filas.forEach((f) => { f.optimo = f.costoTotal === menor; });
  }
  return filas;
}

// ---------- API del servicio ----------

// datos: { modelo, unidad?, lambda, mu, servidores?, sigma?, poblacion?, costos? }
function analizar(datos) {
  if (!datos || typeof datos !== 'object') throw new Error('Datos vacíos.');
  const modelo = datos.modelo;
  validarModelo(modelo);
  const unidad = datos.unidad ?? 'hora';
  validarUnidad(unidad);
  const e = validarEntradas(modelo, datos);
  const costos = validarCostos(datos.costos);

  const r = resolver(modelo, e);
  return {
    modelo,
    nombreModelo: MODELOS[modelo],
    unidad,
    entradas: e,
    utilizacion: r.utilizacion,
    p0: r.p0,
    l: r.l,
    lq: r.lq,
    w: r.w,
    wq: r.wq,
    lambdaEfectiva: r.lambdaEfectiva,
    probEspera: r.probEspera,
    distribucion: distribucion(r),
    costos: calcularCostos(costos, e.servidores, r.l),
    comparacion: modelo === 'mm1' || modelo === 'mms' ? comparar(e, costos, e.servidores) : null,
  };
}

// Casos de práctica. Los dos primeros son los ejercicios de las diapositivas del curso
// (verificados con POM-QM); los otros dos son ejemplos propios para los demás modelos.
function ejemplos() {
  return [
    {
      nombre: 'Ejemplo: cajero automático (M/M/1)',
      descripcion: 'Ejercicio 1 de clase: llegan 10 clientes por hora y el cajero atiende 12 por hora. POM-QM: ρ = 0.83, Lq = 4.17, L = 5, Wq = 0.42 h, W = 0.5 h.',
      modelo: 'mm1', unidad: 'hora', lambda: 10, mu: 12,
    },
    {
      nombre: 'Ejemplo: tienda por departamentos (M/M/s)',
      descripcion: 'Ejercicio 2 de clase: 4 cajas idénticas con λ = 1.84 y μ = 0.62 (datos ingresados en POM-QM). POM-QM: ρ = 0.74, Lq = 1.43, L = 4.39, Wq = 46.5 min, W = 143.27 min. Los costos son ilustrativos.',
      modelo: 'mms', unidad: 'hora', lambda: 1.84, mu: 0.62, servidores: 4,
      costos: { costoServidor: 10, costoEspera: 20, tiempoOperacion: 8 },
    },
    {
      nombre: 'Ejemplo: taller de reparaciones (M/G/1)',
      descripcion: 'Ejemplo propio: 10 trabajos por hora, el taller atiende 12 por hora y el tiempo de servicio varía poco (σ = 0.04 h).',
      modelo: 'mg1', unidad: 'hora', lambda: 10, mu: 12, sigma: 0.04,
    },
    {
      nombre: 'Ejemplo: mantenimiento de 5 máquinas (M/M/1/N)',
      descripcion: 'Ejemplo propio: 5 máquinas, cada una se avería en promedio 0.1 veces por hora; un técnico repara 0.5 por hora.',
      modelo: 'mm1n', unidad: 'hora', lambda: 0.1, mu: 0.5, poblacion: 5,
    },
  ];
}

module.exports = { MODELOS, UNIDADES, analizar, ejemplos, validarModelo, validarUnidad, validarEntradas, validarCostos };
