// =====================================================
// Pruebas del controlador de teoría de colas (sin SQL Server)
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
    sql: { Int: tipo, NVarChar: tipo, VarChar: tipo, Decimal: tipo, Transaction: class {}, Request: class {} },
    getPool: async () => { throw new Error('sin conexión a la base de datos'); },
  },
};
const c = require('../controllers/colas.controller');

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

const valido = () => ({
  nombre: 'Cajero', modelo: 'mm1', unidad: 'hora', lambda: 10, mu: 12,
});

test('calcular: M/M/1 devuelve las medidas del ejercicio 1', async () => {
  const r = await llamar(c.calcular, { body: valido() });
  assert.equal(r.codigo, 200);
  assert.ok(Math.abs(r.cuerpo.lq - 4.1667) < 1e-3);
  assert.equal(r.cuerpo.nombreModelo, 'Modelo básico (M/M/1)');
  assert.ok(Array.isArray(r.cuerpo.comparacion));
});

test('calcular: no exige nombre (se usa mientras se editan los datos)', async () => {
  const b = valido();
  delete b.nombre;
  const r = await llamar(c.calcular, { body: b });
  assert.equal(r.codigo, 200);
});

test('calcular: M/M/s con costos devuelve costo total y comparación', async () => {
  const r = await llamar(c.calcular, { body: {
    nombre: 'Tienda', modelo: 'mms', lambda: 1.84, mu: 0.62, servidores: 4,
    costos: { costoServidor: 10, costoEspera: 20, tiempoOperacion: 8 },
  } });
  assert.equal(r.codigo, 200);
  assert.ok(r.cuerpo.costos.costoTotal > 0);
  assert.equal(r.cuerpo.comparacion.filter((f) => f.optimo).length, 1);
});

test('calcular: M/G/1 y M/M/1/N', async () => {
  const g = await llamar(c.calcular, { body: { nombre: 'x', modelo: 'mg1', lambda: 10, mu: 12, sigma: 0.04 } });
  assert.equal(g.codigo, 200);
  assert.equal(g.cuerpo.distribucion, null);
  const n = await llamar(c.calcular, { body: { nombre: 'x', modelo: 'mm1n', lambda: 0.1, mu: 0.5, poblacion: 5 } });
  assert.equal(n.codigo, 200);
  assert.equal(n.cuerpo.distribucion.length, 6);
});

test('validaciones devuelven HTTP 400 con mensaje', async () => {
  const casos = [
    [(b) => { b.nombre = 'x'.repeat(151); }, /nombre es obligatorio/],
    [(b) => { b.modelo = 'otro'; }, /modelo/],
    [(b) => { b.unidad = 'siglo'; }, /unidad/],
    [(b) => { b.lambda = 'abc'; }, /λ/],
    [(b) => { b.mu = 0; }, /μ/],
    [(b) => { b.lambda = 20; }, /no es estable/],
    [(b) => { b.descripcion = 'x'.repeat(501); }, /descripción/],
    [(b) => { b.costos = { costoServidor: -3, costoEspera: 1 }; }, /Cs/],
  ];
  for (const [rompe, patron] of casos) {
    const b = valido();
    rompe(b);
    const r = await llamar(c.calcular, { body: b });
    assert.equal(r.codigo, 400, `debía ser 400 para ${patron}`);
    assert.match(r.cuerpo.error, patron);
    assert.equal(r.cuerpo.ok, false);
  }
});

test('modelo M/M/s sin número de servidores devuelve 400', async () => {
  const r = await llamar(c.calcular, { body: { nombre: 'x', modelo: 'mms', lambda: 1, mu: 2 } });
  assert.equal(r.codigo, 400);
  assert.match(r.cuerpo.error, /servidores/);
});

test('cuerpo vacío devuelve 400', async () => {
  const r = await llamar(c.calcular, { body: undefined });
  assert.equal(r.codigo, 400);
});

test('id inválido devuelve 400 sin tocar la base', async () => {
  for (const id of ['abc', '0', '-3']) {
    const r = await llamar(c.obtener, { params: { id } });
    assert.equal(r.codigo, 400);
    assert.equal((await llamar(c.eliminar, { params: { id } })).codigo, 400);
  }
});

test('crear exige nombre y valida antes de abrir la base de datos', async () => {
  const b = valido();
  b.nombre = '';
  const r = await llamar(c.crear, { body: b });
  assert.equal(r.codigo, 400);
  const r2 = await llamar(c.actualizar, { params: { id: '1' }, body: { ...valido(), lambda: 99 } });
  assert.equal(r2.codigo, 400);
});

test('error de base de datos devuelve 500 con JSON (el servidor no se cae)', async () => {
  const antes = console.error;
  console.error = () => {};
  try {
    const r = await llamar(c.listar, {});
    assert.equal(r.codigo, 500);
    assert.match(r.cuerpo.error, /sin conexión/);
    const r2 = await llamar(c.crear, { body: valido() });
    assert.equal(r2.codigo, 500);
  } finally {
    console.error = antes;
  }
});

test('ejemplos funciona sin base de datos y cada ejemplo se puede guardar (pasa la validación)', async () => {
  const r = await llamar(c.ejemplos, {});
  assert.equal(r.codigo, 200);
  assert.equal(r.cuerpo.length, 4);
  // Al guardar, el único fallo posible es la base de datos (500), nunca la validación (400)
  const antes = console.error;
  console.error = () => {};
  try {
    for (const e of r.cuerpo) {
      const g = await llamar(c.crear, { body: e });
      assert.equal(g.codigo, 500, `${e.nombre} no pasó la validación: ${g.cuerpo && g.cuerpo.error}`);
    }
  } finally {
    console.error = antes;
  }
});
