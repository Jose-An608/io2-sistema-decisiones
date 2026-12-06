// =====================================================
// Pruebas del servicio de teoría de colas (services/colas.js)
// Los valores de referencia salen de los ejercicios de clase (POM-QM)
// y de identidades entre modelos.
// =====================================================
const test = require('node:test');
const assert = require('node:assert/strict');
const colas = require('../services/colas');

const casi = (real, esperado, tol = 1e-4) =>
  assert.ok(Math.abs(real - esperado) <= tol, `esperado ${esperado}, obtenido ${real}`);

// ---------- M/M/1 ----------

test('M/M/1: ejercicio 1 de clase (λ=10, μ=12)', () => {
  const r = colas.analizar({ modelo: 'mm1', lambda: 10, mu: 12 });
  casi(r.utilizacion, 10 / 12);
  casi(r.p0, 1 / 6);
  casi(r.lq, 4.1667);
  casi(r.l, 5);
  casi(r.wq, 0.4167);
  casi(r.w, 0.5);
  assert.equal(r.costos, null);
});

test('M/M/1: Pn = (1-ρ)ρⁿ y la distribución acumula casi 1', () => {
  const r = colas.analizar({ modelo: 'mm1', lambda: 10, mu: 12 });
  casi(r.distribucion[0].pn, 1 / 6);
  casi(r.distribucion[2].pn, (1 / 6) * (10 / 12) ** 2);
  assert.ok(r.distribucion.at(-1).acumulada >= 0.999);
});

test('M/M/1: se cumplen las fórmulas de Little (L = λW, Lq = λWq)', () => {
  const r = colas.analizar({ modelo: 'mm1', lambda: 3, mu: 5 });
  casi(r.l, 3 * r.w);
  casi(r.lq, 3 * r.wq);
  casi(r.w, r.wq + 1 / 5);
});

test('M/M/1: sistema inestable (λ ≥ μ) lanza error', () => {
  assert.throws(() => colas.analizar({ modelo: 'mm1', lambda: 12, mu: 12 }), /no es estable/);
  assert.throws(() => colas.analizar({ modelo: 'mm1', lambda: 15, mu: 12 }), /no es estable/);
});

// ---------- M/M/s ----------

test('M/M/s: ejercicio 2 de clase (λ=1.84, μ=0.62, s=4) coincide con POM-QM', () => {
  const r = colas.analizar({ modelo: 'mms', lambda: 1.84, mu: 0.62, servidores: 4 });
  casi(r.utilizacion, 0.74, 0.005);
  casi(r.lq, 1.43, 0.005);
  casi(r.l, 4.39, 0.005);
  casi(r.wq * 60, 46.5, 0.05);       // minutos
  casi(r.w * 60, 143.27, 0.05);
  casi(r.wq * 3600, 2789.86, 1);     // segundos
});

test('M/M/s con s = 1 equivale a M/M/1', () => {
  const a = colas.analizar({ modelo: 'mms', lambda: 10, mu: 12, servidores: 1 });
  const b = colas.analizar({ modelo: 'mm1', lambda: 10, mu: 12 });
  for (const k of ['utilizacion', 'p0', 'l', 'lq', 'w', 'wq']) casi(a[k], b[k], 1e-9);
});

test('M/M/s: las probabilidades Pn suman 1 y la espera (Erlang C) está entre 0 y 1', () => {
  const r = colas.analizar({ modelo: 'mms', lambda: 8, mu: 3, servidores: 4 });
  assert.ok(r.distribucion.at(-1).acumulada >= 0.999 && r.distribucion.at(-1).acumulada <= 1 + 1e-9);
  assert.ok(r.probEspera > 0 && r.probEspera < 1);
  // Comprobación independiente: P0 y L = Σ n·Pn con la fórmula directa (sin truncar la cola)
  const lambda = 8; const mu = 3; const s = 4; const a = lambda / mu;
  const fact = (k) => (k <= 1 ? 1 : k * fact(k - 1));
  let suma0 = 0;
  for (let n = 0; n < s; n++) suma0 += a ** n / fact(n);
  const p0 = 1 / (suma0 + (a ** s / fact(s)) / (1 - a / s));
  casi(r.p0, p0, 1e-12);
  let l = 0;
  for (let n = 0; n < 300; n++) {
    const pn = n <= s ? (a ** n / fact(n)) * p0 : (a ** n / (fact(s) * s ** (n - s))) * p0;
    l += n * pn;
  }
  casi(r.l, l, 1e-9);
});

test('M/M/s: más servidores reducen la espera', () => {
  const dos = colas.analizar({ modelo: 'mms', lambda: 5, mu: 3, servidores: 2 });
  const tres = colas.analizar({ modelo: 'mms', lambda: 5, mu: 3, servidores: 3 });
  assert.ok(tres.wq < dos.wq && tres.lq < dos.lq && tres.utilizacion < dos.utilizacion);
});

test('M/M/s: λ ≥ s·μ lanza error y s debe ser entero', () => {
  assert.throws(() => colas.analizar({ modelo: 'mms', lambda: 7, mu: 3, servidores: 2 }), /s·μ/);
  assert.throws(() => colas.analizar({ modelo: 'mms', lambda: 1, mu: 3, servidores: 2.5 }), /entero/);
  assert.throws(() => colas.analizar({ modelo: 'mms', lambda: 1, mu: 3 }), /servidores/);
});

// ---------- M/G/1 ----------

test('M/G/1 con σ = 1/μ (servicio exponencial) coincide con M/M/1', () => {
  const g = colas.analizar({ modelo: 'mg1', lambda: 10, mu: 12, sigma: 1 / 12 });
  const m = colas.analizar({ modelo: 'mm1', lambda: 10, mu: 12 });
  for (const k of ['utilizacion', 'p0', 'l', 'lq', 'w', 'wq']) casi(g[k], m[k], 1e-9);
  assert.equal(g.distribucion, null);
});

test('M/G/1: con servicio constante (σ = 0) la cola es la mitad de la de M/M/1', () => {
  const g = colas.analizar({ modelo: 'mg1', lambda: 10, mu: 12, sigma: 0 });
  const m = colas.analizar({ modelo: 'mm1', lambda: 10, mu: 12 });
  casi(g.lq, m.lq / 2, 1e-9);
});

test('M/G/1: exige σ ≥ 0 y estabilidad', () => {
  assert.throws(() => colas.analizar({ modelo: 'mg1', lambda: 10, mu: 12 }), /σ/);
  assert.throws(() => colas.analizar({ modelo: 'mg1', lambda: 10, mu: 12, sigma: -1 }), /σ/);
  assert.throws(() => colas.analizar({ modelo: 'mg1', lambda: 12, mu: 12, sigma: 0.1 }), /no es estable/);
});

// ---------- M/M/1/N ----------

test('M/M/1/N: las probabilidades suman 1 y se cumple Lq = N − ((λ+μ)/λ)(1−P0)', () => {
  const N = 5; const lambda = 0.1; const mu = 0.5;
  const r = colas.analizar({ modelo: 'mm1n', lambda, mu, poblacion: N });
  casi(r.distribucion.reduce((acc, f) => acc + f.pn, 0), 1, 1e-9);
  assert.equal(r.distribucion.length, N + 1);
  casi(r.lq, N - ((lambda + mu) / lambda) * (1 - r.p0), 1e-9);   // fórmula de las diapositivas
  casi(r.l, r.lq + (1 - r.p0), 1e-9);
  casi(r.utilizacion, 1 - r.p0, 1e-12);
});

test('M/M/1/N: usa la tasa efectiva de llegadas λ(N − L) en W y Wq', () => {
  const r = colas.analizar({ modelo: 'mm1n', lambda: 0.1, mu: 0.5, poblacion: 5 });
  casi(r.lambdaEfectiva, 0.1 * (5 - r.l), 1e-12);
  casi(r.w, r.l / r.lambdaEfectiva, 1e-12);
  casi(r.wq, r.lq / r.lambdaEfectiva, 1e-12);
  casi(r.w, r.wq + 1 / 0.5, 1e-9);
});

test('M/M/1/N: con N = 1 solo hay un cliente y nunca hace cola', () => {
  const r = colas.analizar({ modelo: 'mm1n', lambda: 2, mu: 3, poblacion: 1 });
  casi(r.lq, 0, 1e-12);
  casi(r.wq, 0, 1e-12);
  casi(r.w, 1 / 3, 1e-9);
});

test('M/M/1/N: población inválida lanza error; no exige λ < μ', () => {
  assert.throws(() => colas.analizar({ modelo: 'mm1n', lambda: 1, mu: 1 }), /población/);
  assert.throws(() => colas.analizar({ modelo: 'mm1n', lambda: 1, mu: 1, poblacion: 0 }), /entero/);
  assert.doesNotThrow(() => colas.analizar({ modelo: 'mm1n', lambda: 5, mu: 1, poblacion: 4 }));
});

// ---------- Costos y comparación ----------

test('Costos: Ctotal = h · (Cs·s + Cw·L)', () => {
  const r = colas.analizar({
    modelo: 'mms', lambda: 1.84, mu: 0.62, servidores: 4,
    costos: { costoServidor: 10, costoEspera: 20, tiempoOperacion: 8 },
  });
  casi(r.costos.costoServidores, 10 * 4 * 8);
  casi(r.costos.costoEspera, 20 * r.l * 8);
  casi(r.costos.costoTotal, r.costos.costoServidores + r.costos.costoEspera);
});

test('Costos: tiempo de operación por defecto es 1 y no hay costos si no se envían', () => {
  const con = colas.analizar({ modelo: 'mm1', lambda: 10, mu: 12, costos: { costoServidor: 5, costoEspera: 2 } });
  casi(con.costos.costoTotal, 5 + 2 * 5);
  const sin = colas.analizar({ modelo: 'mm1', lambda: 10, mu: 12, costos: { costoServidor: '', costoEspera: null } });
  assert.equal(sin.costos, null);
});

test('Costos: valores inválidos lanzan error', () => {
  const base = { modelo: 'mm1', lambda: 10, mu: 12 };
  assert.throws(() => colas.analizar({ ...base, costos: { costoServidor: -1, costoEspera: 1 } }), /Cs/);
  assert.throws(() => colas.analizar({ ...base, costos: { costoServidor: 1 } }), /Cw/);
  assert.throws(() => colas.analizar({ ...base, costos: { costoServidor: 1, costoEspera: 1, tiempoOperacion: 0 } }), /tiempo de operación/);
});

test('Comparación: arranca en el menor s estable y marca el costo mínimo y el actual', () => {
  const r = colas.analizar({
    modelo: 'mms', lambda: 1.84, mu: 0.62, servidores: 4,
    costos: { costoServidor: 10, costoEspera: 20, tiempoOperacion: 8 },
  });
  assert.equal(r.comparacion[0].servidores, 3);          // λ/μ = 2.97 → s mínimo = 3
  assert.equal(r.comparacion.filter((f) => f.actual).length, 1);
  assert.equal(r.comparacion.find((f) => f.actual).servidores, 4);
  const optimo = r.comparacion.filter((f) => f.optimo);
  assert.equal(optimo.length, 1);
  assert.equal(optimo[0].servidores, 5);
  assert.ok(r.comparacion.every((f) => f.costoTotal >= optimo[0].costoTotal));
  // el costo de la fila actual coincide con el costo calculado arriba
  casi(r.comparacion.find((f) => f.actual).costoTotal, r.costos.costoTotal, 1e-9);
});

test('Comparación: sin costos solo muestra medidas; M/G/1 y M/M/1/N no la tienen', () => {
  const r = colas.analizar({ modelo: 'mms', lambda: 5, mu: 3, servidores: 2 });
  assert.ok(r.comparacion.length >= 2);
  assert.ok(r.comparacion.every((f) => f.costoTotal === null && f.optimo === false));
  assert.equal(colas.analizar({ modelo: 'mg1', lambda: 1, mu: 2, sigma: 0.1 }).comparacion, null);
  assert.equal(colas.analizar({ modelo: 'mm1n', lambda: 1, mu: 2, poblacion: 3 }).comparacion, null);
});

// ---------- Validación general ----------

test('validación: modelo, unidad, λ y μ', () => {
  assert.throws(() => colas.analizar({ modelo: 'xx', lambda: 1, mu: 2 }), /modelo/);
  assert.throws(() => colas.analizar({ modelo: 'mm1', unidad: 'siglo', lambda: 1, mu: 2 }), /unidad/);
  assert.throws(() => colas.analizar({ modelo: 'mm1', lambda: 0, mu: 2 }), /λ/);
  assert.throws(() => colas.analizar({ modelo: 'mm1', lambda: 1, mu: -2 }), /μ/);
  assert.throws(() => colas.analizar({ modelo: 'mm1', lambda: '1', mu: 2 }), /λ/);
  assert.throws(() => colas.analizar({ modelo: 'mm1', lambda: NaN, mu: 2 }), /λ/);
  assert.throws(() => colas.analizar(null), /vacíos/);
});

test('ejemplos: los cuatro casos de práctica son válidos y cubren los 4 modelos', () => {
  const lista = colas.ejemplos();
  assert.deepEqual(lista.map((e) => e.modelo).sort(), ['mg1', 'mm1', 'mm1n', 'mms']);
  for (const e of lista) {
    assert.doesNotThrow(() => colas.analizar(e), e.nombre);
    assert.ok(e.nombre.length <= 150 && e.descripcion.length <= 500);
  }
});
