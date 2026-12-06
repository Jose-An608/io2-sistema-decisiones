// =====================================================
// Pruebas del controlador de pronósticos (sin SQL Server)
// Se simula la conexión a la base para probar validaciones,
// cálculo y códigos de error HTTP.
// =====================================================
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

// Simula config/db.js: la "base de datos" siempre falla
const rutaDb = path.resolve(__dirname, '../config/db.js');
const tipo = () => 'tipo';
require.cache[rutaDb] = {
  id: rutaDb, filename: rutaDb, loaded: true,
  exports: {
    sql: { Int: tipo, NVarChar: tipo, VarChar: tipo, Decimal: tipo, Bit: tipo, Transaction: class {}, Request: class {} },
    getPool: async () => { throw new Error('sin conexión a la base de datos'); },
  },
};
const c = require('../controllers/pronosticos.controller');
const ejemplos = require('../services/ejemplosPronosticos');

function nuevaRespuesta() {
  return {
    codigo: 200, cuerpo: null,
    status(n) { this.codigo = n; return this; },
    json(b) { this.cuerpo = b; return this; },
  };
}
async function llamar(handler, req) {
  const res = nuevaRespuesta();
  await handler(req, res);
  return res;
}
const sinRuido = async (fn) => {
  const antes = console.error;
  console.error = () => {};
  try { return await fn(); } finally { console.error = antes; }
};

const serieValida = () => ({
  nombre: 'Ventas', tipo: 'serie', variable: 'Ventas', metodo: 'tendencia',
  periodosFuturos: 2,
  observaciones: [
    { etiqueta: '2021', valor: 100 }, { etiqueta: '2022', valor: 120 },
    { etiqueta: '2023', valor: 135 }, { etiqueta: '2024', valor: 155 },
  ],
});

const regresionValida = () => ({
  nombre: 'Ventas vs publicidad', tipo: 'regresion', dependiente: 'Ventas', variables: ['Publicidad'],
  filas: [{ y: 10, x: [1] }, { y: 12, x: [2] }, { y: 15, x: [3] }, { y: 18, x: [4] }],
  predicciones: [[5]],
});

// ---------- Cálculo ----------

test('calcular: una serie devuelve filas, pronósticos y medidas', async () => {
  const r = await llamar(c.calcular, { body: serieValida() });
  assert.equal(r.codigo, 200);
  assert.equal(r.cuerpo.filas.length, 4);
  assert.equal(r.cuerpo.pronosticos.length, 2);
  assert.ok(r.cuerpo.medidas.mad >= 0);
  assert.equal(r.cuerpo.nombreMetodo, 'Proyección de la tendencia (mínimos cuadrados)');
});

test('calcular: no exige nombre (se usa mientras se editan los datos)', async () => {
  const b = serieValida();
  delete b.nombre;
  const r = await llamar(c.calcular, { body: b });
  assert.equal(r.codigo, 200);
});

test('calcular: cada método acepta sus propios parámetros', async () => {
  const casos = [
    { metodo: 'promedio_movil', k: 2 },
    { metodo: 'promedio_movil_ponderado', pesos: [1, 2] },
    { metodo: 'suavizacion_exponencial', alfa: 0.3 },
    { metodo: 'tendencia' },
    { metodo: 'semipromedios' },
  ];
  for (const caso of casos) {
    const r = await llamar(c.calcular, { body: { ...serieValida(), ...caso } });
    assert.equal(r.codigo, 200, `${caso.metodo}: ${r.cuerpo && r.cuerpo.error}`);
    assert.equal(r.cuerpo.metodo, caso.metodo);
  }
});

test('comparar: devuelve los métodos y el mejor α', async () => {
  const r = await llamar(c.comparar, { body: { observaciones: serieValida().observaciones } });
  assert.equal(r.codigo, 200);
  assert.ok(r.cuerpo.metodos.length >= 4);
  assert.ok(r.cuerpo.mejorAlfa.alfa > 0);
  const malo = await llamar(c.comparar, { body: { observaciones: [1, 2] } });
  assert.equal(malo.codigo, 400);
});

test('regresion: devuelve coeficientes, R², prueba F y predicciones', async () => {
  const r = await llamar(c.regresion, { body: regresionValida() });
  assert.equal(r.codigo, 200);
  assert.equal(r.cuerpo.coeficientes.length, 2);
  assert.ok(r.cuerpo.r2 > 0.9);
  assert.ok(r.cuerpo.prueba.f > 0);
  assert.equal(r.cuerpo.predicciones.length, 1);
});

// ---------- Validaciones ----------

test('serie: las validaciones devuelven HTTP 400 con mensaje', async () => {
  const casos = [
    [(b) => { b.metodo = 'otro'; }, /método/],
    [(b) => { b.observaciones = []; }, /datos históricos/],
    [(b) => { b.observaciones[1].valor = 'abc'; }, /periodo 2/],
    [(b) => { b.periodosFuturos = 0; }, /periodos a pronosticar/],
    [(b) => { b.metodo = 'promedio_movil'; b.k = 99; }, /orden del promedio móvil/],
    [(b) => { b.metodo = 'suavizacion_exponencial'; b.alfa = 3; }, /α/],
    [(b) => { b.metodo = 'estacional'; b.longitudEstacion = 9; }, /longitud de la estación/],
    [(b) => { b.variable = 'x'.repeat(51); }, /variable/],
  ];
  for (const [rompe, patron] of casos) {
    const b = serieValida();
    rompe(b);
    const r = await llamar(c.calcular, { body: b });
    assert.equal(r.codigo, 400, `debía ser 400 para ${patron}`);
    assert.match(r.cuerpo.error, patron);
    assert.equal(r.cuerpo.ok, false);
  }
});

test('regresión: las validaciones devuelven HTTP 400 con mensaje', async () => {
  const casos = [
    [(b) => { b.filas = []; }, /observaciones/],
    [(b) => { b.filas[0].y = 'x'; }, /Y en la observación 1/],
    [(b) => { b.variables = ['a', 'a']; b.filas.forEach((f) => { f.x = [1, 2]; }); }, /mismo nombre/],
    [(b) => { b.filas = b.filas.slice(0, 2); }, /al menos 3/],
    [(b) => { b.dependiente = 'x'.repeat(51); }, /dependiente/],
    [(b) => { b.filas.forEach((f) => { f.x = [1, 1]; }); }, /1 valor/],
  ];
  for (const [rompe, patron] of casos) {
    const b = regresionValida();
    rompe(b);
    const r = await llamar(c.regresion, { body: b });
    assert.equal(r.codigo, 400, `debía ser 400 para ${patron}`);
    assert.match(r.cuerpo.error, patron);
  }
});

test('cuerpo vacío devuelve 400', async () => {
  assert.equal((await llamar(c.calcular, { body: undefined })).codigo, 400);
  assert.equal((await llamar(c.regresion, { body: undefined })).codigo, 400);
  assert.equal((await llamar(c.comparar, { body: undefined })).codigo, 400);
});

test('id inválido devuelve 400 sin tocar la base', async () => {
  for (const id of ['abc', '0', '-3']) {
    assert.equal((await llamar(c.obtener, { params: { id } })).codigo, 400);
    assert.equal((await llamar(c.eliminar, { params: { id } })).codigo, 400);
    assert.equal((await llamar(c.actualizar, { params: { id }, body: serieValida() })).codigo, 400);
  }
});

test('crear exige nombre y descripción válidos antes de abrir la base de datos', async () => {
  // Al calcular el nombre es opcional; al guardar es obligatorio
  const casos = [
    { ...serieValida(), nombre: '' },
    { ...serieValida(), nombre: 'x'.repeat(151) },
    { ...serieValida(), descripcion: 'x'.repeat(501) },
    { ...regresionValida(), nombre: '' },
    { ...regresionValida(), descripcion: 'x'.repeat(501) },
  ];
  for (const b of casos) {
    const r = await llamar(c.crear, { body: b });
    assert.equal(r.codigo, 400, `${b.tipo}: ${r.cuerpo && r.cuerpo.error}`);
    assert.match(r.cuerpo.error, /nombre|descripción/);
  }
  // Un cuerpo correcto llega hasta la base de datos (error 500, no 400)
  await sinRuido(async () => {
    assert.equal((await llamar(c.crear, { body: serieValida() })).codigo, 500);
  });
});

test('error de base de datos devuelve 500 con JSON (el servidor no se cae)', async () => {
  await sinRuido(async () => {
    const r = await llamar(c.listar, {});
    assert.equal(r.codigo, 500);
    assert.match(r.cuerpo.error, /sin conexión/);
    assert.equal((await llamar(c.obtener, { params: { id: '1' } })).codigo, 500);
  });
});

// ---------- Casos de práctica ----------

test('ejemplos: funciona sin base de datos y cubre series y regresiones', async () => {
  const r = await llamar(c.ejemplos, {});
  assert.equal(r.codigo, 200);
  assert.equal(r.cuerpo.length, ejemplos.length);
  assert.ok(r.cuerpo.some((e) => e.tipo === 'serie'));
  assert.ok(r.cuerpo.some((e) => e.tipo === 'regresion'));
  // Los cuatro métodos de serie del temario están representados
  const metodos = new Set(r.cuerpo.filter((e) => e.tipo === 'serie').map((e) => e.metodo));
  ['suavizacion_exponencial', 'tendencia', 'semipromedios', 'estacional'].forEach((m) => assert.ok(metodos.has(m), m));
});

test('cada ejemplo se calcula sin error y pasa la validación de guardado', async () => {
  const lista = (await llamar(c.ejemplos, {})).cuerpo;
  for (const e of lista) {
    const calc = await llamar(e.tipo === 'serie' ? c.calcular : c.regresion, { body: e });
    assert.equal(calc.codigo, 200, `${e.nombre}: ${calc.cuerpo && calc.cuerpo.error}`);
    // Al guardar, el único fallo posible es la base de datos (500), nunca la validación (400)
    await sinRuido(async () => {
      const g = await llamar(c.crear, { body: e });
      assert.equal(g.codigo, 500, `${e.nombre} no pasó la validación: ${g.cuerpo && g.cuerpo.error}`);
    });
  }
});
