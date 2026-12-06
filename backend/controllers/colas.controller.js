// =====================================================
// Controlador de Teoría de colas
// Recibe peticiones, valida, guarda escenarios en SQL Server y llama a services/colas.js
// =====================================================
const { sql, getPool } = require('../config/db');
const colas = require('../services/colas');

class ErrorValidacion extends Error {}
class ErrorNoEncontrado extends Error {}

// ---------- Utilidades ----------

// Envuelve cada handler para responder errores con el código HTTP correcto
const ruta = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    const codigo = err instanceof ErrorValidacion ? 400 : err instanceof ErrorNoEncontrado ? 404 : 500;
    if (codigo === 500) console.error(err);
    res.status(codigo).json({ ok: false, error: err.message });
  }
};

function leerId(req) {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(id) || id <= 0) throw new ErrorValidacion('Id de escenario inválido.');
  return id;
}

// Valida y normaliza el cuerpo de la petición.
// Formato: { nombre, descripcion?, modelo, unidad?, lambda, mu, servidores?, sigma?, poblacion?,
//            costos?: { costoServidor, costoEspera, tiempoOperacion? } }
function validarPayload(body) {
  try {
    if (!body || typeof body !== 'object') throw new Error('Cuerpo de la petición vacío.');

    const nombre = String(body.nombre ?? '').trim();
    if (!nombre || nombre.length > 150) throw new Error('El nombre es obligatorio (máximo 150 caracteres).');

    const descripcion = body.descripcion ? String(body.descripcion).trim() : null;
    if (descripcion && descripcion.length > 500) throw new Error('La descripción admite máximo 500 caracteres.');

    colas.validarModelo(body.modelo);
    const unidad = body.unidad ?? 'hora';
    colas.validarUnidad(unidad);

    // Estos tres valores se validan (estabilidad, enteros, etc.) en el servicio
    const entradas = colas.validarEntradas(body.modelo, body);
    const costos = colas.validarCostos(body.costos);

    return { nombre, descripcion, modelo: body.modelo, unidad, ...entradas, costos };
  } catch (err) {
    if (err instanceof ErrorValidacion) throw err;
    throw new ErrorValidacion(err.message);
  }
}

// Formato de los datos hacia el servicio de cálculo
function aEntradaServicio(d) {
  return {
    modelo: d.modelo,
    unidad: d.unidad,
    lambda: d.lambda,
    mu: d.mu,
    servidores: d.servidores,
    sigma: d.sigma,
    poblacion: d.poblacion,
    costos: d.costos,
  };
}

// Convierte una fila de la base de datos al formato de la API
function filaAPayload(f) {
  const num = (v) => (v === null || v === undefined ? null : Number(v));
  const hayCostos = f.CostoServidor !== null && f.CostoEspera !== null;
  return {
    id: f.IdEscenario,
    nombre: f.Nombre,
    descripcion: f.Descripcion,
    modelo: f.Modelo,
    unidad: f.UnidadTiempo,
    lambda: Number(f.Lambda),
    mu: Number(f.Mu),
    servidores: f.Modelo === 'mms' ? Number(f.Servidores) : null,
    sigma: num(f.Sigma),
    poblacion: num(f.Poblacion),
    costos: hayCostos
      ? { costoServidor: Number(f.CostoServidor), costoEspera: Number(f.CostoEspera), tiempoOperacion: num(f.TiempoOperacion) ?? 1 }
      : null,
    fechaCreacion: f.FechaCreacion,
  };
}

// Parámetros comunes de INSERT / UPDATE
function conParametros(request, d) {
  return request
    .input('nombre', sql.NVarChar(150), d.nombre)
    .input('desc', sql.NVarChar(500), d.descripcion)
    .input('modelo', sql.VarChar(10), d.modelo)
    .input('lambda', sql.Decimal(18, 6), d.lambda)
    .input('mu', sql.Decimal(18, 6), d.mu)
    .input('servidores', sql.Int, d.servidores)
    .input('sigma', sql.Decimal(18, 6), d.sigma)
    .input('poblacion', sql.Int, d.poblacion)
    .input('unidad', sql.VarChar(10), d.unidad)
    .input('cs', sql.Decimal(18, 4), d.costos ? d.costos.costoServidor : null)
    .input('cw', sql.Decimal(18, 4), d.costos ? d.costos.costoEspera : null)
    .input('h', sql.Decimal(18, 4), d.costos ? d.costos.tiempoOperacion : null);
}

// ---------- Handlers ----------

const listar = ruta(async (req, res) => {
  const pool = await getPool();
  const r = await pool.request().query(
    `SELECT IdEscenario, Nombre, Modelo, UnidadTiempo, FechaCreacion
     FROM dbo.EscenarioCola ORDER BY FechaCreacion DESC, IdEscenario DESC`);
  res.json(r.recordset.map((x) => ({
    id: x.IdEscenario, nombre: x.Nombre, modelo: x.Modelo, unidad: x.UnidadTiempo, fechaCreacion: x.FechaCreacion,
  })));
});

const obtener = ruta(async (req, res) => {
  const id = leerId(req);
  const pool = await getPool();
  const r = await pool.request().input('id', sql.Int, id).query('SELECT * FROM dbo.EscenarioCola WHERE IdEscenario = @id');
  if (r.recordset.length === 0) throw new ErrorNoEncontrado('No existe el escenario solicitado.');
  res.json(filaAPayload(r.recordset[0]));
});

const crear = ruta(async (req, res) => {
  const d = validarPayload(req.body);
  const pool = await getPool();
  const r = await conParametros(pool.request(), d).query(
    `INSERT INTO dbo.EscenarioCola
       (Nombre, Descripcion, Modelo, Lambda, Mu, Servidores, Sigma, Poblacion, UnidadTiempo, CostoServidor, CostoEspera, TiempoOperacion)
     OUTPUT INSERTED.IdEscenario
     VALUES (@nombre, @desc, @modelo, @lambda, @mu, @servidores, @sigma, @poblacion, @unidad, @cs, @cw, @h)`);
  res.status(201).json({ ok: true, id: r.recordset[0].IdEscenario });
});

// Reemplaza por completo un escenario existente
const actualizar = ruta(async (req, res) => {
  const id = leerId(req);
  const d = validarPayload(req.body);
  const pool = await getPool();
  const r = await conParametros(pool.request().input('id', sql.Int, id), d).query(
    `UPDATE dbo.EscenarioCola
     SET Nombre = @nombre, Descripcion = @desc, Modelo = @modelo, Lambda = @lambda, Mu = @mu,
         Servidores = @servidores, Sigma = @sigma, Poblacion = @poblacion, UnidadTiempo = @unidad,
         CostoServidor = @cs, CostoEspera = @cw, TiempoOperacion = @h
     WHERE IdEscenario = @id`);
  if (r.rowsAffected[0] === 0) throw new ErrorNoEncontrado('No existe el escenario solicitado.');
  res.json({ ok: true, id });
});

const eliminar = ruta(async (req, res) => {
  const id = leerId(req);
  const pool = await getPool();
  const r = await pool.request().input('id', sql.Int, id).query('DELETE FROM dbo.EscenarioCola WHERE IdEscenario = @id');
  if (r.rowsAffected[0] === 0) throw new ErrorNoEncontrado('No existe el escenario solicitado.');
  res.json({ ok: true });
});

// Calcula sin guardar (para ver resultados mientras se editan los datos); no exige nombre
const calcular = ruta(async (req, res) => {
  const body = req.body && typeof req.body === 'object' ? { ...req.body, nombre: req.body.nombre || 'Sin título' } : req.body;
  res.json(colas.analizar(aEntradaServicio(validarPayload(body))));
});

// Casos de práctica (no necesitan la base de datos)
const ejemplos = ruta(async (req, res) => {
  res.json(colas.ejemplos());
});

module.exports = { listar, obtener, crear, actualizar, eliminar, calcular, ejemplos };
