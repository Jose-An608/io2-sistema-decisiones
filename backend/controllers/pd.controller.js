// =====================================================
// Controlador de Programación dinámica
// Recibe peticiones, valida, guarda los problemas en SQL Server
// y llama a services/programacionDinamica.js
// =====================================================
const { sql, getPool } = require('../config/db');
const pd = require('../services/programacionDinamica');

class ErrorValidacion extends Error {}
class ErrorNoEncontrado extends Error {}

// ---------- Utilidades ----------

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
  if (!Number.isInteger(id) || id <= 0) throw new ErrorValidacion('Id de problema inválido.');
  return id;
}

const esVacio = (v) => v === undefined || v === null || v === '';
const oNulo = (v) => (esVacio(v) ? null : Number(v));

// Valida el cuerpo completo. El servicio comprueba los datos del problema;
// aquí solo se añaden el nombre y la descripción.
function validarPayload(body, exigirNombre = true) {
  try {
    if (!body || typeof body !== 'object') throw new Error('Cuerpo de la petición vacío.');
    const nombre = String(body.nombre ?? '').trim();
    if (exigirNombre && (!nombre || nombre.length > 150)) throw new Error('El nombre es obligatorio (máximo 150 caracteres).');
    if (!exigirNombre && nombre.length > 150) throw new Error('El nombre admite máximo 150 caracteres.');
    const descripcion = body.descripcion ? String(body.descripcion).trim() : null;
    if (descripcion && descripcion.length > 500) throw new Error('La descripción admite máximo 500 caracteres.');

    pd.analizar(body);      // valida y comprueba que el problema se puede resolver
    return { ...body, nombre: nombre || 'Sin título', descripcion };
  } catch (err) {
    if (err instanceof ErrorValidacion) throw err;
    throw new ErrorValidacion(err.message);
  }
}

// ---------- Acceso a la base de datos ----------

function conParametros(request, d) {
  const esRuta = d.tipo === 'ruta';
  const esAsig = d.tipo === 'asignacion';
  return request
    .input('nombre', sql.NVarChar(150), d.nombre)
    .input('desc', sql.NVarChar(500), d.descripcion)
    .input('tipo', sql.VarChar(12), d.tipo)
    .input('objetivo', sql.VarChar(3), d.tipo === 'mochila' ? 'max' : (d.objetivo === 'max' ? 'max' : 'min'))
    .input('sentido', sql.VarChar(10), esRuta ? (d.sentido === 'adelante' ? 'adelante' : 'atras') : null)
    .input('origen', sql.NVarChar(50), esRuta ? String(d.origen ?? '').trim() || null : null)
    .input('destino', sql.NVarChar(50), esRuta ? String(d.destino ?? '').trim() || null : null)
    .input('recurso', sql.Int, esAsig ? Number(d.recurso) : null)
    .input('combinar', sql.VarChar(10), esAsig ? (d.combinar === 'producto' ? 'producto' : 'suma') : null)
    .input('fuente', sql.VarChar(10), esAsig ? (d.fuente === 'demanda' ? 'demanda' : 'tabla') : null)
    .input('precio', sql.Decimal(18, 4), esAsig && d.fuente === 'demanda' ? oNulo(d.precio) : null)
    .input('sobrante', sql.Decimal(18, 4), esAsig && d.fuente === 'demanda' ? (esVacio(d.sobrante) ? 0 : Number(d.sobrante)) : null)
    .input('capacidad', sql.Int, d.tipo === 'mochila' ? Number(d.capacidad) : null);
}

// Inserta arcos, etapas y valores (dentro de una transacción)
async function insertarDetalle(tx, id, d) {
  if (d.tipo === 'ruta') {
    for (const a of d.arcos) {
      await new sql.Request(tx)
        .input('p', sql.Int, id)
        .input('desde', sql.NVarChar(50), String(a.desde).trim())
        .input('hasta', sql.NVarChar(50), String(a.hasta).trim())
        .input('dist', sql.Decimal(18, 4), Number(a.distancia))
        .query('INSERT INTO dbo.ArcoPD (IdProblema, Desde, Hasta, Distancia) VALUES (@p, @desde, @hasta, @dist)');
    }
    return;
  }

  const lista = d.tipo === 'mochila' ? d.articulos : d.etapas;
  for (let i = 0; i < lista.length; i++) {
    const e = lista[i];
    const r = await new sql.Request(tx)
      .input('p', sql.Int, id)
      .input('nombre', sql.NVarChar(50), String(e.nombre || `Etapa ${i + 1}`).trim())
      .input('orden', sql.Int, i)
      .input('max', sql.Int, esVacio(e.maximo) ? null : Number(e.maximo))
      .input('peso', sql.Int, d.tipo === 'mochila' ? Number(e.peso) : null)
      .input('ingreso', sql.Decimal(18, 4), d.tipo === 'mochila' ? Number(e.ingreso) : null)
      .query(`INSERT INTO dbo.EtapaPD (IdProblema, Nombre, Orden, Maximo, Peso, Ingreso)
              OUTPUT INSERTED.IdEtapa VALUES (@p, @nombre, @orden, @max, @peso, @ingreso)`);
    const idEtapa = r.recordset[0].IdEtapa;

    if (d.tipo !== 'asignacion') continue;
    const filas = d.fuente === 'demanda'
      ? (e.distribucion || []).map((x) => ({ cantidad: Number(x.demanda), valor: null, probabilidad: Number(x.probabilidad) }))
      : (e.rendimientos || []).map((v, x) => ({ cantidad: x, valor: Number(v), probabilidad: null }));
    for (const f of filas) {
      await new sql.Request(tx)
        .input('e', sql.Int, idEtapa)
        .input('c', sql.Int, f.cantidad)
        .input('v', sql.Decimal(18, 6), f.valor)
        .input('pr', sql.Decimal(9, 6), f.probabilidad)
        .query('INSERT INTO dbo.ValorPD (IdEtapa, Cantidad, Valor, Probabilidad) VALUES (@e, @c, @v, @pr)');
    }
  }
}

async function borrarDetalle(tx, id) {
  const q = (texto) => new sql.Request(tx).input('id', sql.Int, id).query(texto);
  await q(`DELETE v FROM dbo.ValorPD v JOIN dbo.EtapaPD e ON e.IdEtapa = v.IdEtapa WHERE e.IdProblema = @id`);
  await q('DELETE FROM dbo.EtapaPD WHERE IdProblema = @id');
  await q('DELETE FROM dbo.ArcoPD WHERE IdProblema = @id');
}

// Lee un problema completo en el formato de la API
async function cargarProblema(id) {
  const pool = await getPool();
  const pedir = (texto) => pool.request().input('id', sql.Int, id).query(texto);

  const cab = await pedir('SELECT * FROM dbo.ProblemaPD WHERE IdProblema = @id');
  if (cab.recordset.length === 0) throw new ErrorNoEncontrado('No existe el problema solicitado.');
  const c = cab.recordset[0];
  const base = {
    id: c.IdProblema,
    nombre: c.Nombre,
    descripcion: c.Descripcion,
    tipo: c.Tipo,
    objetivo: c.Objetivo,
    fechaCreacion: c.FechaCreacion,
  };

  if (c.Tipo === 'ruta') {
    const arcos = await pedir('SELECT Desde, Hasta, Distancia FROM dbo.ArcoPD WHERE IdProblema = @id ORDER BY IdArco');
    return {
      ...base,
      sentido: c.Sentido || 'atras',
      origen: c.Origen,
      destino: c.Destino,
      arcos: arcos.recordset.map((a) => ({ desde: a.Desde, hasta: a.Hasta, distancia: Number(a.Distancia) })),
    };
  }

  const etapas = await pedir('SELECT IdEtapa, Nombre, Orden, Maximo, Peso, Ingreso FROM dbo.EtapaPD WHERE IdProblema = @id ORDER BY Orden');
  const valores = await pedir(
    `SELECT v.IdEtapa, v.Cantidad, v.Valor, v.Probabilidad
     FROM dbo.ValorPD v JOIN dbo.EtapaPD e ON e.IdEtapa = v.IdEtapa
     WHERE e.IdProblema = @id ORDER BY v.Cantidad`);
  const porEtapa = new Map(etapas.recordset.map((e) => [e.IdEtapa, []]));
  valores.recordset.forEach((v) => porEtapa.get(v.IdEtapa).push(v));

  if (c.Tipo === 'mochila') {
    return {
      ...base,
      capacidad: Number(c.Capacidad),
      articulos: etapas.recordset.map((e) => ({
        nombre: e.Nombre,
        peso: Number(e.Peso),
        ingreso: Number(e.Ingreso),
        maximo: e.Maximo === null ? null : Number(e.Maximo),
      })),
    };
  }

  const fuente = c.Fuente === 'demanda' ? 'demanda' : 'tabla';
  return {
    ...base,
    recurso: Number(c.Recurso),
    combinar: c.Combinar || 'suma',
    fuente,
    precio: c.Precio === null ? null : Number(c.Precio),
    sobrante: c.Sobrante === null ? null : Number(c.Sobrante),
    etapas: etapas.recordset.map((e) => {
      const filas = porEtapa.get(e.IdEtapa) || [];
      const comun = { nombre: e.Nombre, maximo: e.Maximo === null ? null : Number(e.Maximo) };
      if (fuente === 'demanda') {
        return { ...comun, distribucion: filas.map((f) => ({ demanda: f.Cantidad, probabilidad: Number(f.Probabilidad) })) };
      }
      return { ...comun, rendimientos: filas.map((f) => Number(f.Valor)) };
    }),
  };
}

// ---------- Handlers ----------

const listar = ruta(async (req, res) => {
  const pool = await getPool();
  const r = await pool.request().query(
    `SELECT IdProblema, Nombre, Tipo, FechaCreacion FROM dbo.ProblemaPD
     ORDER BY FechaCreacion DESC, IdProblema DESC`);
  res.json(r.recordset.map((x) => ({
    id: x.IdProblema, nombre: x.Nombre, tipo: x.Tipo, fechaCreacion: x.FechaCreacion,
  })));
});

const obtener = ruta(async (req, res) => {
  res.json(await cargarProblema(leerId(req)));
});

const crear = ruta(async (req, res) => {
  const d = validarPayload(req.body);
  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const r = await conParametros(new sql.Request(tx), d).query(
      `INSERT INTO dbo.ProblemaPD
         (Nombre, Descripcion, Tipo, Objetivo, Sentido, Origen, Destino, Recurso, Combinar, Fuente, Precio, Sobrante, Capacidad)
       OUTPUT INSERTED.IdProblema
       VALUES (@nombre, @desc, @tipo, @objetivo, @sentido, @origen, @destino, @recurso, @combinar, @fuente, @precio, @sobrante, @capacidad)`);
    const id = r.recordset[0].IdProblema;
    await insertarDetalle(tx, id, d);
    await tx.commit();
    res.status(201).json({ ok: true, id });
  } catch (err) {
    await tx.rollback();
    throw err;
  }
});

const actualizar = ruta(async (req, res) => {
  const id = leerId(req);
  const d = validarPayload(req.body);
  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const r = await conParametros(new sql.Request(tx).input('id', sql.Int, id), d).query(
      `UPDATE dbo.ProblemaPD
       SET Nombre = @nombre, Descripcion = @desc, Tipo = @tipo, Objetivo = @objetivo, Sentido = @sentido,
           Origen = @origen, Destino = @destino, Recurso = @recurso, Combinar = @combinar,
           Fuente = @fuente, Precio = @precio, Sobrante = @sobrante, Capacidad = @capacidad
       WHERE IdProblema = @id`);
    if (r.rowsAffected[0] === 0) throw new ErrorNoEncontrado('No existe el problema solicitado.');
    await borrarDetalle(tx, id);
    await insertarDetalle(tx, id, d);
    await tx.commit();
    res.json({ ok: true, id });
  } catch (err) {
    await tx.rollback();
    throw err;
  }
});

const eliminar = ruta(async (req, res) => {
  const id = leerId(req);
  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    await borrarDetalle(tx, id);
    const r = await new sql.Request(tx).input('id', sql.Int, id).query('DELETE FROM dbo.ProblemaPD WHERE IdProblema = @id');
    if (r.rowsAffected[0] === 0) throw new ErrorNoEncontrado('No existe el problema solicitado.');
    await tx.commit();
    res.json({ ok: true });
  } catch (err) {
    await tx.rollback();
    throw err;
  }
});

// Resuelve sin guardar (mientras se editan los datos); no exige nombre
const calcular = ruta(async (req, res) => {
  const d = validarPayload(req.body, false);
  res.json(pd.analizar(d));
});

// Casos de práctica (no necesitan la base de datos)
const ejemplos = ruta(async (req, res) => {
  res.json(require('../services/ejemplosPD'));
});

module.exports = { listar, obtener, crear, actualizar, eliminar, calcular, ejemplos };
