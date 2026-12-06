// =====================================================
// Pruebas del servicio de regresión (services/regresion.js)
// Se comprueban los ejemplos de clase, las identidades del modelo
// y los valores p contra la tabla t y la tabla F.
// =====================================================
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../services/regresion');

const casi = (real, esperado, tol = 1e-4) =>
  assert.ok(Math.abs(real - esperado) <= tol, `esperado ${esperado}, obtenido ${real}`);

const filasDe = (matriz, iY) => matriz.map((f) => ({
  y: f[iY],
  x: f.filter((_, j) => j !== iY),
}));

// Ejemplo de Novak: ventas según ingreso personal y tasa de desempleo (2000-2016)
const NOVAK = [
  [336.1, 5.5, 8], [349.4, 5.5, 8.2], [362.9, 6.7, 8.5], [383.9, 5.5, 9.2], [402.8, 5.7, 10.2],
  [437, 5.2, 11.4], [472.2, 4.5, 12.8], [510.4, 3.8, 13.6], [544.5, 3.8, 14.6], [588.1, 3.6, 16.4],
  [630.4, 3.5, 17.8], [685.9, 4.9, 18.6], [742.8, 5.9, 20], [801.3, 5.6, 21.9], [903.1, 4.9, 24.9],
  [983.6, 5.6, 27.3], [1076.7, 8.5, 29.1],
];

// Ejemplo del grado de estrés (15 trabajadores, 4 variables)
const ESTRES = [
  [812, 15, 30, 38, 101], [334, 8, 20, 52, 60], [377, 5, 20, 27, 10], [303, 10, 54, 36, 27],
  [505, 13, 52, 34, 89], [401, 4, 27, 45, 60], [177, 6, 26, 50, 16], [598, 9, 52, 60, 184],
  [412, 16, 34, 44, 34], [127, 2, 28, 39, 17], [601, 8, 42, 41, 78], [297, 11, 84, 58, 141],
  [205, 4, 31, 51, 11], [603, 5, 38, 63, 104], [484, 8, 41, 30, 76],
];

// ---------- Regresión simple ----------

test('regresión simple: coincide con los mínimos cuadrados del ejemplo (a = 251, b = 10)', () => {
  const r = R.analizar({
    dependiente: 'Ventas', variables: ['t'],
    filas: [260, 275, 280, 285, 305].map((y, i) => ({ y, x: [i + 1] })),
  });
  casi(r.coeficientes[0].valor, 251, 1e-9);
  casi(r.coeficientes[1].valor, 10, 1e-9);
  assert.equal(r.k, 1);
  assert.equal(r.n, 5);
  assert.equal(r.gradosLibertad, 3);
});

test('regresión simple: R² es el cuadrado de la correlación y r toma el signo de la pendiente', () => {
  const sube = R.estimar({ variables: ['x'], filas: [[1, 3], [2, 5], [3, 4], [4, 8], [5, 9]].map((f) => ({ y: f[1], x: [f[0]] })) });
  casi(sube.r2, sube.correlacion ** 2, 1e-12);
  assert.ok(sube.correlacion > 0);
  const baja = R.estimar({ variables: ['x'], filas: [[1, 9], [2, 8], [3, 4], [4, 5], [5, 3]].map((f) => ({ y: f[1], x: [f[0]] })) });
  assert.ok(baja.correlacion < 0);
  casi(baja.r2, baja.correlacion ** 2, 1e-12);
});

test('regresión simple: ajuste perfecto da R² = 1, error estándar 0 y residuos nulos', () => {
  const r = R.estimar({ variables: ['x'], filas: [[1, 5], [2, 7], [3, 9], [4, 11]].map((f) => ({ y: f[1], x: [f[0]] })) });
  casi(r.r2, 1, 1e-12);
  casi(r.errorEstandar, 0, 1e-9);
  r.observaciones.forEach((o) => casi(o.residuo, 0, 1e-9));
  casi(r.coeficientes[1].valor, 2, 1e-9);
});

// ---------- Identidades del modelo ----------

test('los residuos suman cero y SCT = SCR + SCE', () => {
  const r = R.estimar({ variables: ['a', 'b'], filas: ESTRES.map((f) => ({ y: f[4], x: [f[0], f[2]] })) });
  casi(r.observaciones.reduce((a, o) => a + o.residuo, 0), 0, 1e-8);
  casi(r.sumaCuadrados.total, r.sumaCuadrados.regresion + r.sumaCuadrados.error, 1e-6);
  casi(r.r2, r.sumaCuadrados.regresion / r.sumaCuadrados.total, 1e-12);
});

test('el R² ajustado es menor que el R² y el error estándar sale de SCE / (n − k − 1)', () => {
  const r = R.estimar({ variables: ['x1', 'x2', 'x3', 'x4'], filas: ESTRES.map((f) => ({ y: f[4], x: f.slice(0, 4) })) });
  assert.ok(r.r2Ajustado < r.r2);
  casi(r.errorEstandar, Math.sqrt(r.sumaCuadrados.error / r.gradosLibertad), 1e-9);
  assert.equal(r.gradosLibertad, 15 - 4 - 1);
});

test('F y t coinciden en la regresión simple (F = t²)', () => {
  const r = R.estimar({ variables: ['x'], filas: [[1, 3], [2, 5], [3, 4], [4, 8], [5, 9]].map((f) => ({ y: f[1], x: [f[0]] })) });
  casi(r.prueba.f, r.coeficientes[1].t ** 2, 1e-6);
  casi(r.prueba.pValor, r.coeficientes[1].pValor, 1e-9);
});

// ---------- Ejemplos de clase ----------

test('Novak: el modelo explica casi toda la variación y pronostica unos 32.5 millones para 2017', () => {
  const r = R.analizar({
    dependiente: 'Ventas', variables: ['Ingreso', 'Desempleo'],
    filas: NOVAK.map((f) => ({ y: f[2], x: [f[0], f[1]] })),
    predicciones: [[1185, 7.8]],
  });
  assert.ok(r.r2 > 0.99);
  casi(r.coeficientes[1].valor, 0.03, 0.005);     // ingreso personal
  casi(r.coeficientes[2].valor, -0.35, 0.05);     // tasa de desempleo
  casi(r.predicciones[0].y, 32.5, 0.5);
  assert.equal(r.prueba.significativa, true);
});

test('grado de estrés: 4 variables, R² ≈ 0.84 y la antigüedad no resulta significativa', () => {
  const r = R.analizar({
    dependiente: 'Estrés', variables: ['Tamaño', 'Años', 'Salario', 'Edad'],
    filas: ESTRES.map((f) => ({ y: f[4], x: f.slice(0, 4) })),
    predicciones: [[302, 9, 44, 42], [351, 8, 65, 62], [381, 9, 52, 53]],
  });
  casi(r.r2, 0.8424, 0.001);
  assert.equal(r.prueba.significativa, true);
  const anios = r.coeficientes.find((c) => c.variable === 'Años');
  assert.equal(anios.significativo, false);
  assert.ok(anios.pValor > 0.05);
  const tamano = r.coeficientes.find((c) => c.variable === 'Tamaño');
  assert.equal(tamano.significativo, true);
  assert.equal(r.predicciones.length, 3);
  r.predicciones.forEach((p) => assert.ok(Number.isFinite(p.y)));
});

// ---------- Valores p ----------

test('valores p: coinciden con las tablas t y F', () => {
  casi(R.pValorT(2.228, 10), 0.05, 0.001);      // t crítico al 5 % con 10 gl
  casi(R.pValorT(2.086, 20), 0.05, 0.001);
  casi(R.pValorT(0, 10), 1, 1e-9);
  casi(R.pValorF(4.964, 1, 10), 0.05, 0.001);   // F crítico al 5 % con 1 y 10 gl
  casi(R.pValorF(3.708, 3, 10), 0.05, 0.001);
  assert.equal(R.pValorT(1, 0), null);
  assert.equal(R.pValorF(-1, 1, 10), null);
});

test('un coeficiente evidente es significativo y uno de ruido no lo es', () => {
  const claro = R.estimar({ variables: ['x'], filas: [[1, 2], [2, 4.1], [3, 5.9], [4, 8.2], [5, 9.8], [6, 12.1]].map((f) => ({ y: f[1], x: [f[0]] })) });
  assert.equal(claro.coeficientes[1].significativo, true);
  assert.ok(claro.coeficientes[1].pValor < 0.001);
  const ruido = R.estimar({ variables: ['x'], filas: [[1, 5], [2, 4], [3, 6], [4, 5], [5, 5.5], [6, 4.5]].map((f) => ({ y: f[1], x: [f[0]] })) });
  assert.equal(ruido.coeficientes[1].significativo, false);
});

// ---------- Predicciones ----------

test('predicción: usa la ecuación estimada', () => {
  const r = R.analizar({
    variables: ['x'],
    filas: [[1, 10], [2, 12], [3, 14], [4, 16]].map((f) => ({ y: f[1], x: [f[0]] })),
    predicciones: [[10]],
  });
  casi(r.predicciones[0].y, 8 + 2 * 10, 1e-9);
  assert.deepEqual(r.predicciones[0].x, [10]);
});

test('predicción: exige el mismo número de valores que variables', () => {
  const modelo = R.estimar({ variables: ['a', 'b'], filas: ESTRES.map((f) => ({ y: f[4], x: [f[0], f[1]] })) });
  assert.throws(() => R.predecir(modelo, [[1]]), /2 valores/);
  assert.throws(() => R.predecir(modelo, [[1, 'x']]), /no es un número/);
  assert.deepEqual(R.predecir(modelo, []), []);
});

// ---------- Validación ----------

test('validación: datos, tamaños y colinealidad', () => {
  assert.throws(() => R.analizar(null), /vacíos/);
  assert.throws(() => R.analizar({ variables: ['x'] }), /observaciones/);
  assert.throws(() => R.analizar({ variables: ['x'], filas: [] }), /observaciones/);
  // Con 1 variable hacen falta al menos 3 observaciones
  assert.throws(() => R.analizar({ variables: ['x'], filas: [{ y: 1, x: [1] }, { y: 2, x: [2] }] }), /al menos 3/);
  assert.throws(() => R.analizar({ variables: ['x', 'x'], filas: filasDe([[1, 2, 3], [2, 3, 4], [3, 5, 6], [4, 6, 8]], 0) }), /mismo nombre/);
  assert.throws(() => R.analizar({ variables: ['x'], filas: [{ y: 'a', x: [1] }, { y: 2, x: [2] }, { y: 3, x: [3] }] }), /Y en la observación 1/);
  assert.throws(() => R.analizar({ variables: ['x'], filas: [{ y: 1, x: [1, 2] }, { y: 2, x: [2] }, { y: 3, x: [3] }] }), /1 valor/);
  // X2 = 2·X1: colinealidad exacta
  assert.throws(() => R.analizar({
    variables: ['x1', 'x2'],
    filas: [[1, 2, 5], [2, 4, 7], [3, 6, 9], [4, 8, 12]].map((f) => ({ y: f[2], x: [f[0], f[1]] })),
  }), /colinealidad/);
});

test('acepta el formato { y: [...], x: [[...]] } y nombra las variables por defecto', () => {
  const r = R.estimar({ y: [10, 12, 14, 16], x: [[1], [2], [3], [4]] });
  assert.deepEqual(r.variables, ['X1']);
  assert.equal(r.dependiente, 'Y');
  casi(r.coeficientes[1].valor, 2, 1e-9);
});
