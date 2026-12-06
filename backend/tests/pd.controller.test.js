// =====================================================
// Pruebas del controlador de programación dinámica (sin SQL Server)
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
const c = require('../controllers/pd.controller');
const ejemplos = require('../services/ejemplosPD');

async function llamar(handler, req) {
  const res = {
    codigo: 200, cuerpo: null,
    status(n) { this.codigo = n; return this; },
    json(b) { this.cuerpo = b; return this; },
  };
  await handler(req, res);
  return res;
}
const sinRuido = async (fn) => {
  const antes = console.error;
  console.error = () => {};
  try { return await fn(); } finally { console.error = antes; }
};

const rutaValida = () => ({
  nombre: 'Red', tipo: 'ruta', origen: 'A', destino: 'C', sentido: 'atras', objetivo: 'min',
  arcos: [{ desde: 'A', hasta: 'B', distancia: 2 }, { desde: 'B', hasta: 'C', distancia: 3 }, { desde: 'A', hasta: 'C', distancia: 8 }],
});

const asignacionValida = () => ({
  nombre: 'Reparto', tipo: 'asignacion', recurso: 2, combinar: 'suma', objetivo: 'max', fuente: 'tabla',
  etapas: [{ nombre: 'A', maximo: 2, rendimientos: [0, 5, 8] }, { nombre: 'B', maximo: 2, rendimientos: [0, 4, 9] }],
});

const mochilaValida = () => ({
  nombre: 'Carga', tipo: 'mochila', capacidad: 4,
  articulos: [{ nombre: 'X', peso: 2, ingreso: 31 }, { nombre: 'Y', peso: 1, ingreso: 14 }],
});

// ---------- Cálculo ----------

test('calcular: resuelve los tres tipos de problema', async () => {
  const r1 = await llamar(c.calcular, { body: rutaValida() });
  assert.equal(r1.codigo, 200);
  assert.equal(r1.cuerpo.valorOptimo, 5);
  assert.deepEqual(r1.cuerpo.ruta, ['A', 'B', 'C']);

  const r2 = await llamar(c.calcular, { body: asignacionValida() });
  assert.equal(r2.codigo, 200);
  assert.equal(r2.cuerpo.valorOptimo, 9);

  const r3 = await llamar(c.calcular, { body: mochilaValida() });
  assert.equal(r3.codigo, 200);
  assert.equal(r3.cuerpo.valorOptimo, 62);
});

test('calcular: no exige nombre (se usa mientras se editan los datos)', async () => {
  const b = rutaValida();
  delete b.nombre;
  assert.equal((await llamar(c.calcular, { body: b })).codigo, 200);
});

test('calcular: devuelve las tablas por etapa', async () => {
  const r = await llamar(c.calcular, { body: asignacionValida() });
  assert.equal(r.cuerpo.tablas.length, 2);
  assert.equal(r.cuerpo.tablas[0].etapa, 1);
  assert.equal(r.cuerpo.tablas[0].filas.length, 3);     // estados 0, 1 y 2
  assert.ok(r.cuerpo.politica.length === 2);
});

// ---------- Validaciones ----------

test('las validaciones devuelven HTTP 400 con mensaje', async () => {
  const casos = [
    [rutaValida, (b) => { b.tipo = 'otro'; }, /ruta, asignacion o mochila/],
    [rutaValida, (b) => { b.arcos = []; }, /al menos un tramo/],
    [rutaValida, (b) => { b.arcos.push({ desde: 'C', hasta: 'A', distancia: 1 }); }, /ciclo/],
    [rutaValida, (b) => { b.destino = 'Z'; }, /destino/],
    [rutaValida, (b) => { b.arcos[0].distancia = 'x'; }, /no es un número/],
    [rutaValida, (b) => { b.descripcion = 'x'.repeat(501); }, /descripción/],
    [asignacionValida, (b) => { b.etapas = [b.etapas[0]]; }, /al menos 2 etapas/],
    [asignacionValida, (b) => { b.recurso = 0; }, /mayor que 0/],
    [asignacionValida, (b) => { b.combinar = 'producto'; b.etapas[0].rendimientos = [-1, 1, 1]; }, /negativos/],
    [asignacionValida, (b) => { b.fuente = 'demanda'; b.etapas.forEach((e) => { e.distribucion = [{ demanda: 1, probabilidad: 0.5 }]; }); b.precio = 2; }, /sumar 1/],
    [mochilaValida, (b) => { b.articulos = []; }, /al menos un artículo/],
    [mochilaValida, (b) => { b.articulos[0].peso = 0; }, /peso/],
    [mochilaValida, (b) => { b.capacidad = ''; }, /capacidad/i],
  ];
  for (const [hacer, rompe, patron] of casos) {
    const b = hacer();
    rompe(b);
    const r = await llamar(c.calcular, { body: b });
    assert.equal(r.codigo, 400, `debía ser 400 para ${patron}`);
    assert.match(r.cuerpo.error, patron);
    assert.equal(r.cuerpo.ok, false);
  }
});

test('cuerpo vacío devuelve 400', async () => {
  assert.equal((await llamar(c.calcular, { body: undefined })).codigo, 400);
  assert.equal((await llamar(c.calcular, { body: {} })).codigo, 400);
});

test('id inválido devuelve 400 sin tocar la base', async () => {
  for (const id of ['abc', '0', '-3']) {
    assert.equal((await llamar(c.obtener, { params: { id } })).codigo, 400);
    assert.equal((await llamar(c.eliminar, { params: { id } })).codigo, 400);
    assert.equal((await llamar(c.actualizar, { params: { id }, body: rutaValida() })).codigo, 400);
  }
});

test('crear exige nombre y valida antes de abrir la base de datos', async () => {
  for (const b of [{ ...rutaValida(), nombre: '' }, { ...rutaValida(), nombre: 'x'.repeat(151) }, { ...mochilaValida(), nombre: '' }]) {
    const r = await llamar(c.crear, { body: b });
    assert.equal(r.codigo, 400);
    assert.match(r.cuerpo.error, /nombre/);
  }
  // Un cuerpo correcto llega hasta la base de datos (error 500, no 400)
  await sinRuido(async () => {
    assert.equal((await llamar(c.crear, { body: rutaValida() })).codigo, 500);
  });
});

test('error de base de datos devuelve 500 con JSON (el servidor no se cae)', async () => {
  await sinRuido(async () => {
    const r = await llamar(c.listar, {});
    assert.equal(r.codigo, 500);
    assert.match(r.cuerpo.error, /sin conexión/);
    assert.equal((await llamar(c.obtener, { params: { id: '1' } })).codigo, 500);
    assert.equal((await llamar(c.eliminar, { params: { id: '1' } })).codigo, 500);
  });
});

// ---------- Casos de práctica ----------

test('ejemplos: funciona sin base de datos y cubre los tres tipos', async () => {
  const r = await llamar(c.ejemplos, {});
  assert.equal(r.codigo, 200);
  assert.equal(r.cuerpo.length, ejemplos.length);
  const tipos = new Set(r.cuerpo.map((e) => e.tipo));
  ['ruta', 'asignacion', 'mochila'].forEach((t) => assert.ok(tipos.has(t), t));
  // Hay un ejemplo determinista y otro probabilístico de asignación
  assert.ok(r.cuerpo.some((e) => e.combinar === 'producto'));
  assert.ok(r.cuerpo.some((e) => e.fuente === 'demanda'));
});

test('cada ejemplo se resuelve y pasa la validación de guardado', async () => {
  const lista = (await llamar(c.ejemplos, {})).cuerpo;
  const esperados = { 'ruta': 11, 'mochila': 62 };
  for (const e of lista) {
    const calc = await llamar(c.calcular, { body: e });
    assert.equal(calc.codigo, 200, `${e.nombre}: ${calc.cuerpo && calc.cuerpo.error}`);
    if (esperados[e.tipo] !== undefined) assert.equal(calc.cuerpo.valorOptimo, esperados[e.tipo], e.nombre);
    // Al guardar, el único fallo posible es la base de datos (500), nunca la validación (400)
    await sinRuido(async () => {
      const g = await llamar(c.crear, { body: e });
      assert.equal(g.codigo, 500, `${e.nombre} no pasó la validación: ${g.cuerpo && g.cuerpo.error}`);
    });
  }
});
