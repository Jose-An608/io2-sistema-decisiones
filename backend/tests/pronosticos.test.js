// =====================================================
// Pruebas del servicio de pronósticos (services/pronosticos.js)
// Los valores de referencia son los ejemplos resueltos en las diapositivas.
// =====================================================
const test = require('node:test');
const assert = require('node:assert/strict');
const p = require('../services/pronosticos');

const casi = (real, esperado, tol = 1e-4) =>
  assert.ok(Math.abs(real - esperado) <= tol, `esperado ${esperado}, obtenido ${real}`);

// Series de los ejemplos del curso
const NAFTA = [17, 21, 19, 23, 18, 16, 20, 18, 22, 20, 15, 22];
const BICIS = [21.6, 22.9, 25.5, 21.9, 23.9, 27.5, 31.5, 29.7, 28.6, 31.4];
const COMEX = [220000, 330000, 350000, 410000, 440000, 450000];
const TV = [4.8, 4.1, 6.0, 6.5, 5.8, 5.2, 6.8, 7.4, 6.0, 5.6, 7.5, 7.8, 6.3, 5.9, 8.0, 8.4];

// ---------- Promedios móviles ----------

test('promedios móviles de orden 3: ejemplo de la nafta (F4 = 19, F13 = 19)', () => {
  const r = p.analizar({ metodo: 'promedio_movil', observaciones: NAFTA, k: 3 });
  casi(r.filas[3].pronostico, 19);
  casi(r.filas[4].pronostico, 21);
  casi(r.pronosticos[0].valor, 19);
  assert.equal(r.filas[0].pronostico, null);
  assert.equal(r.filas[2].pronostico, null);
});

test('promedios móviles: la suma de errores al cuadrado del ejemplo es 92', () => {
  const r = p.analizar({ metodo: 'promedio_movil', observaciones: NAFTA, k: 3 });
  casi(r.medidas.n, 9);
  casi(r.medidas.mse * r.medidas.n, 92);
  casi(r.medidas.me, 0);
  casi(r.medidas.mse, 92 / 9);
  casi(r.medidas.rmse, Math.sqrt(92 / 9));
});

test('promedios móviles: con k = 1 el pronóstico es el valor anterior', () => {
  const r = p.analizar({ metodo: 'promedio_movil', observaciones: [5, 8, 3], k: 1 });
  casi(r.filas[1].pronostico, 5);
  casi(r.filas[2].pronostico, 8);
  casi(r.pronosticos[0].valor, 3);
});

test('promedios móviles ponderados: semana 4 del ejemplo = 19.33', () => {
  const r = p.analizar({ metodo: 'promedio_movil_ponderado', observaciones: NAFTA, pesos: [1, 2, 3] });
  casi(r.filas[3].pronostico, (3 * 19 + 2 * 21 + 1 * 17) / 6);
  casi(r.filas[3].pronostico, 19.3333, 1e-4);
});

test('promedios móviles ponderados: con pesos iguales coincide con el simple', () => {
  const a = p.analizar({ metodo: 'promedio_movil_ponderado', observaciones: NAFTA, pesos: [1, 1, 1] });
  const b = p.analizar({ metodo: 'promedio_movil', observaciones: NAFTA, k: 3 });
  casi(a.pronosticos[0].valor, b.pronosticos[0].valor, 1e-9);
  casi(a.medidas.mad, b.medidas.mad, 1e-9);
});

// ---------- Suavización exponencial ----------

test('suavización exponencial α = 0.2: reproduce la tabla del ejemplo', () => {
  const r = p.analizar({ metodo: 'suavizacion_exponencial', observaciones: NAFTA, alfa: 0.2 });
  casi(r.filas[1].pronostico, 17);
  casi(r.filas[2].pronostico, 17.8);
  casi(r.filas[3].pronostico, 18.04, 0.005);
  casi(r.filas[4].pronostico, 19.03, 0.005);
  casi(r.filas[11].pronostico, 18.48, 0.005);
  casi(r.pronosticos[0].valor, 19.18, 0.005);
});

test('suavización exponencial: con α = 1 el pronóstico es el último valor', () => {
  const r = p.analizar({ metodo: 'suavizacion_exponencial', observaciones: [4, 9, 2], alfa: 1 });
  casi(r.filas[1].pronostico, 4);
  casi(r.filas[2].pronostico, 9);
  casi(r.pronosticos[0].valor, 2);
});

test('mejorAlfa: para la serie de la nafta el α que minimiza el MSE es 0.20', () => {
  const m = p.mejorAlfa(NAFTA);
  casi(m.alfa, 0.2);
  assert.ok(m.mse > 0);
});

// ---------- Tendencia ----------

test('tendencia: ejemplo de las bicicletas (T = 20.4 + 1.1·t, T11 = 32.5)', () => {
  const r = p.analizar({ metodo: 'tendencia', observaciones: BICIS, periodosFuturos: 1 });
  casi(r.detalle.a, 20.4, 1e-9);
  casi(r.detalle.b, 1.1, 1e-9);
  casi(r.pronosticos[0].valor, 32.5, 1e-9);
  assert.equal(r.pronosticos[0].t, 11);
});

test('tendencia: ejemplo de mínimos cuadrados (a = 251, b = 10) y tres proyecciones', () => {
  const r = p.analizar({ metodo: 'tendencia', observaciones: [260, 275, 280, 285, 305], periodosFuturos: 3 });
  casi(r.detalle.a, 251, 1e-9);
  casi(r.detalle.b, 10, 1e-9);
  assert.deepEqual(r.detalle.sumas, { n: 5, sumaX: 15, sumaY: 1405, sumaXY: 4315, sumaX2: 55 });
  assert.deepEqual(r.pronosticos.map((f) => Math.round(f.valor)), [311, 321, 331]);
});

test('tendencia: con datos perfectamente lineales el R² es 1 y el error 0', () => {
  const r = p.analizar({ metodo: 'tendencia', observaciones: [10, 20, 30, 40] });
  casi(r.detalle.r2, 1, 1e-9);
  casi(r.medidas.mse, 0, 1e-9);
  casi(r.pronosticos[0].valor, 50, 1e-9);
});

// ---------- Semipromedios ----------

test('semipromedios con datos pares: Comex S.A. pronostica 566,666.67', () => {
  const r = p.analizar({ metodo: 'semipromedios', observaciones: COMEX, periodosFuturos: 1 });
  assert.equal(r.detalle.datos, 'pares');
  casi(r.detalle.semi1, 300000, 1e-6);
  casi(r.detalle.semi2, 433333.3333, 1e-3);
  casi(r.detalle.b, 44444.4444, 1e-3);
  assert.equal(r.pronosticos[0].x, 3);
  casi(r.pronosticos[0].valor, 566666.6667, 1e-3);
});

test('semipromedios con datos impares: reparte el dato central y pronostica 538,800', () => {
  const r = p.analizar({ metodo: 'semipromedios', observaciones: COMEX.slice(1), periodosFuturos: 1 });
  assert.equal(r.detalle.datos, 'impares');
  casi(r.detalle.tamanoGrupo, 2.5);
  casi(r.detalle.mitadCentral, 205000);
  casi(r.detalle.semi1, 354000, 1e-6);
  casi(r.detalle.semi2, 438000, 1e-6);
  casi(r.detalle.b, 33600, 1e-6);
  assert.equal(r.pronosticos[0].x, 3);
  casi(r.pronosticos[0].valor, 538800, 1e-6);
});

test('semipromedios: a es el segundo semipromedio y x = 0 está en el periodo de origen', () => {
  const r = p.analizar({ metodo: 'semipromedios', observaciones: COMEX });
  casi(r.detalle.a, r.detalle.semi2, 1e-9);
  assert.equal(r.detalle.origen, '4');            // cuarta observación (primera del segundo grupo)
  casi(r.filas[3].pronostico, r.detalle.a, 1e-9); // en el origen el pronóstico es a
});

// ---------- Estacional ----------

test('estacional: índices del ejemplo de televisores (0.93, 0.84, 1.09, 1.14)', () => {
  const r = p.analizar({ metodo: 'estacional', observaciones: TV, longitudEstacion: 4, periodosFuturos: 4 });
  const i = r.detalle.indices.map((v) => Math.round(v * 100) / 100);
  assert.deepEqual(i, [0.93, 0.84, 1.09, 1.14]);
  casi(r.detalle.indices.reduce((a, v) => a + v, 0), 4, 1e-9);   // su promedio debe ser 1.00
});

test('estacional: promedio móvil centrado y razón del tercer trimestre del año 1', () => {
  const r = p.analizar({ metodo: 'estacional', observaciones: TV, longitudEstacion: 4 });
  casi(r.detalle.tabla[2].promedioMovilCentrado, 5.475, 1e-9);
  casi(r.detalle.tabla[2].estacionalIrregular, 6.0 / 5.475, 1e-9);
  assert.equal(r.detalle.tabla[0].promedioMovilCentrado, null);  // sin datos suficientes al inicio
  assert.equal(r.detalle.tabla[15].promedioMovilCentrado, null); // ni al final
});

test('estacional: tendencia desestacionalizada ≈ 5.10 + 0.148·t y 4 pronósticos del año 5', () => {
  const r = p.analizar({ metodo: 'estacional', observaciones: TV, longitudEstacion: 4, periodosFuturos: 4 });
  casi(r.detalle.a, 5.10, 0.02);
  casi(r.detalle.b, 0.148, 0.002);
  assert.equal(r.pronosticos.length, 4);
  // Cada pronóstico es la tendencia multiplicada por el índice de su estación
  r.pronosticos.forEach((f, j) => {
    casi(f.valor, f.tendencia * f.indice, 1e-9);
    casi(f.indice, r.detalle.indices[j], 1e-9);
  });
  // En miles: 7.08, 6.52, 8.63, 9.19 según las diapositivas (±2 %)
  const esperados = [7.084, 6.523, 8.625, 9.190];
  r.pronosticos.forEach((f, j) => casi(f.valor, esperados[j], esperados[j] * 0.02));
});

test('estacional: con estación impar usa el promedio móvil centrado simple', () => {
  const datos = [10, 20, 30, 11, 21, 31, 12, 22, 32, 13, 23, 33];
  const r = p.analizar({ metodo: 'estacional', observaciones: datos, longitudEstacion: 3 });
  assert.equal(r.detalle.indices.length, 3);
  casi(r.detalle.indices.reduce((a, v) => a + v, 0), 3, 1e-9);
  casi(r.detalle.tabla[1].promedioMovilCentrado, 20, 1e-9);
});

// ---------- Medidas de error ----------

test('medidas de error: ME, MAD, MSE y MAPE sobre un caso a mano', () => {
  const m = p.medidasError([
    { real: 10, pronostico: 8 },    // error  2
    { real: 10, pronostico: 14 },   // error -4
    { real: 20, pronostico: 20 },   // error  0
    { real: 5, pronostico: null },  // se ignora
  ]);
  assert.equal(m.n, 3);
  casi(m.me, (2 - 4 + 0) / 3);
  casi(m.mad, (2 + 4 + 0) / 3);
  casi(m.mse, (4 + 16 + 0) / 3);
  casi(m.mape, ((0.2 + 0.4 + 0) / 3) * 100);
  assert.equal(p.medidasError([{ real: 1, pronostico: null }]), null);
});

test('comparar: devuelve los métodos ordenados por MAD y marca el mejor', () => {
  const filas = p.comparar(NAFTA);
  assert.ok(filas.length >= 4);
  assert.equal(filas.filter((f) => f.mejor).length, 1);
  assert.equal(filas[0].mejor, true);
  for (let i = 1; i < filas.length; i++) assert.ok(filas[i].mad >= filas[i - 1].mad);
  // Con una serie estacional, el método estacional también entra en la comparación
  const conEstacion = p.comparar(TV, { longitudEstacion: 4 });
  assert.ok(conEstacion.some((f) => f.metodo === 'estacional'));
  assert.equal(conEstacion[0].metodo, 'estacional');   // es el que menos se equivoca
});

// ---------- Validación ----------

test('validación: método, observaciones y parámetros', () => {
  assert.throws(() => p.analizar({ metodo: 'xx', observaciones: [1, 2] }), /método/);
  assert.throws(() => p.analizar({ metodo: 'tendencia', observaciones: [] }), /datos históricos/);
  assert.throws(() => p.analizar({ metodo: 'tendencia', observaciones: [5] }), /al menos 2/);
  assert.throws(() => p.analizar({ metodo: 'tendencia', observaciones: [1, 'x'] }), /periodo 2 no es un número/);
  assert.throws(() => p.analizar({ metodo: 'promedio_movil', observaciones: [1, 2, 3] }), /orden del promedio móvil/);
  assert.throws(() => p.analizar({ metodo: 'promedio_movil', observaciones: [1, 2, 3], k: 9 }), /entre 1 y 3/);
  assert.throws(() => p.analizar({ metodo: 'suavizacion_exponencial', observaciones: [1, 2], alfa: 0 }), /α/);
  assert.throws(() => p.analizar({ metodo: 'suavizacion_exponencial', observaciones: [1, 2], alfa: 1.5 }), /α/);
  assert.throws(() => p.analizar({ metodo: 'promedio_movil_ponderado', observaciones: [1, 2], pesos: [] }), /pesos/);
  assert.throws(() => p.analizar({ metodo: 'promedio_movil_ponderado', observaciones: [1, 2], pesos: [-1] }), /peso 1/);
  assert.throws(() => p.analizar({ metodo: 'semipromedios', observaciones: [1, 2] }), /al menos 3/);
  assert.throws(() => p.analizar({ metodo: 'estacional', observaciones: [1, 2, 3, 4], longitudEstacion: 4 }), /entre 2 y 2/);
  assert.throws(() => p.analizar({ metodo: 'tendencia', observaciones: [1, 2], periodosFuturos: 0 }), /periodos a pronosticar/);
  assert.throws(() => p.analizar(null), /vacíos/);
});

test('observaciones: admite números sueltos o pares etiqueta-valor', () => {
  const a = p.validarObservaciones([3, 4, 5]);
  assert.deepEqual(a.map((o) => o.etiqueta), ['1', '2', '3']);
  const b = p.validarObservaciones([{ etiqueta: '2024', valor: '7' }, { etiqueta: '2025', valor: 9 }]);
  assert.deepEqual(b.map((o) => o.valor), [7, 9]);
  assert.deepEqual(b.map((o) => o.etiqueta), ['2024', '2025']);
});

test('todos los métodos devuelven filas, pronósticos y medidas coherentes', () => {
  const casos = [
    { metodo: 'promedio_movil', observaciones: NAFTA, k: 3 },
    { metodo: 'promedio_movil_ponderado', observaciones: NAFTA, pesos: [1, 2, 3] },
    { metodo: 'suavizacion_exponencial', observaciones: NAFTA, alfa: 0.3 },
    { metodo: 'tendencia', observaciones: BICIS, periodosFuturos: 2 },
    { metodo: 'semipromedios', observaciones: COMEX, periodosFuturos: 2 },
    { metodo: 'estacional', observaciones: TV, longitudEstacion: 4, periodosFuturos: 4 },
  ];
  casos.forEach((c) => {
    const r = p.analizar(c);
    assert.equal(r.filas.length, c.observaciones.length, c.metodo);
    assert.ok(r.pronosticos.length >= 1, c.metodo);
    assert.ok(r.medidas.mad >= 0, c.metodo);
    assert.ok(r.nombreMetodo.length > 0, c.metodo);
    r.filas.forEach((f) => {
      if (f.pronostico === null) { assert.equal(f.error, null); return; }
      assert.ok(Math.abs(f.real - f.pronostico - f.error) < 1e-9, c.metodo);
      assert.equal(f.errorAbs, Math.abs(f.error));
    });
    // Los periodos futuros continúan la numeración de la serie
    r.pronosticos.forEach((f, i) => assert.equal(f.t, c.observaciones.length + i + 1));
  });
});
