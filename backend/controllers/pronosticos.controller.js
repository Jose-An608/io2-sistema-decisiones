// =====================================================
// Controlador de Pronósticos
// Recibe peticiones, valida, guarda series y regresiones en SQL Server
// y llama a services/pronosticos.js y services/regresion.js
// =====================================================
const { sql, getPool } = require('../config/db');
const pronosticos = require('../services/pronosticos');
const regresion = require('../services/regresion');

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
  if (!Number.isInteger(id) || id <= 0) throw new ErrorValidacion('Id de conjunto inválido.');
  return id;
}

const esVacio = (v) => v === undefined || v === null || v === '';

// Convierte a número o devuelve null
function numeroOpcional(valor, etiqueta) {
  if (esVacio(valor)) return null;
  const n = typeof valor === 'number' ? valor : Number(valor);
  if (!Number.isFinite(n)) throw new Error(`${etiqueta} no es un número válido.`);
  return n;
}

// Cabecera común de una serie o una regresión
function validarCabecera(body) {
  if (!body || typeof body !== 'object') throw new Error('Cuerpo de la petición vacío.');
  const nombre = String(body.nombre ?? '').trim();
  if (!nombre || nombre.length > 150) throw new Error('El nombre es obligatorio (máximo 150 caracteres).');
  const descripcion = body.descripcion ? String(body.descripcion).trim() : null;
  if (descripcion && descripcion.length > 500) throw new Error('La descripción admite máximo 500 caracteres.');
  return { nombre, descripcion };
}

// Cuerpo de una serie de tiempo:
// { nombre, descripcion?, variable?, metodo, k?, pesos?, alfa?, longitudEstacion?,
//   periodosFuturos?, observaciones: [{ etiqueta?, valor }] }
function validarSerie(body, exigirNombre = true) {
  try {
    const cab = exigirNombre
      ? validarCabecera(body)
      : { nombre: String((body && body.nombre) || 'Sin título').trim(), descripcion: null };
    if (!body || typeof body !== 'object') throw new Error('Cuerpo de la petición vacío.');

    pronosticos.validarMetodo(body.metodo);
    const observaciones = pronosticos.validarObservaciones(body.observaciones);

    const variable = String(body.variable ?? 'Valor').trim() || 'Valor';
    if (variable.length > 50) throw new Error('El nombre de la variable admite máximo 50 caracteres.');

    const pesos = Array.isArray(body.pesos) && body.pesos.length
      ? body.pesos.map((p, i) => {
        const n = numeroOpcional(p, `El peso ${i + 1}`);
        if (n === null) throw new Error(`El peso ${i + 1} no es un número válido.`);
        return n;
      })
      : null;

    const datos = {
      ...cab,
      tipo: 'serie',
      variable,
      metodo: body.metodo,
      k: esVacio(body.k) ? null : body.k,
      alfa: numeroOpcional(body.alfa, 'La constante de suavización (α)'),
      pesos,
      longitudEstacion: esVacio(body.longitudEstacion) ? null : body.longitudEstacion,
      periodosFuturos: esVacio(body.periodosFuturos) ? 1 : body.periodosFuturos,
      observaciones,
    };
    // El servicio valida k, α, pesos, longitud de la estación y periodos futuros
    pronosticos.analizar(datos);
    return datos;
  } catch (err) {
    if (err instanceof ErrorValidacion) throw err;
    throw new ErrorValidacion(err.message);
  }
}

// Cuerpo de una regresión:
// { nombre, descripcion?, dependiente?, variables: [nombres], filas: [{ y, x: [...] }], predicciones? }
function validarRegresion(body, exigirNombre = true) {
  try {
    const cab = exigirNombre
      ? validarCabecera(body)
      : { nombre: String((body && body.nombre) || 'Sin título').trim(), descripcion: null };
    const d = regresion.validarDatos(body);
    return { ...cab, tipo: 'regresion', ...d, predicciones: body.predicciones || [] };
  } catch (err) {
    if (err instanceof ErrorValidacion) throw err;
    throw new ErrorValidacion(err.message);
  }
}

// ---------- Acceso a la base de datos ----------

// Inserta las variables y sus observaciones (dentro de una transacción)
async function insertarDetalle(tx, idSerie, d) {
  // Cada variable: la dependiente primero
  const columnas = d.tipo === 'serie'
    ? [{ nombre: d.variable, dependiente: true, valores: d.observaciones.map((o) => o.valor) }]
    : [
      { nombre: d.dependiente, dependiente: true, valores: d.Y },
      ...d.variables.map((n, j) => ({ nombre: n, dependiente: false, valores: d.X.map((f) => f[j]) })),
    ];
  const etiquetas = d.tipo === 'serie' ? d.observaciones.map((o) => o.etiqueta) : d.Y.map((_, i) => String(i + 1));

  for (let j = 0; j < columnas.length; j++) {
    const col = columnas[j];
    const r = await new sql.Request(tx)
      .input('serie', sql.Int, idSerie)
      .input('nombre', sql.NVarChar(50), col.nombre)
      .input('dep', sql.Bit, col.dependiente ? 1 : 0)
      .input('orden', sql.Int, j)
      .query(`INSERT INTO dbo.VariablePronostico (IdSerie, Nombre, EsDependiente, Orden)
              OUTPUT INSERTED.IdVariable VALUES (@serie, @nombre, @dep, @orden)`);
    const idVariable = r.recordset[0].IdVariable;
    for (let i = 0; i < col.valores.length; i++) {
      await new sql.Request(tx)
        .input('v', sql.Int, idVariable)
        .input('p', sql.Int, i + 1)
        .input('e', sql.NVarChar(50), etiquetas[i])
        .input('valor', sql.Decimal(18, 6), col.valores[i])
        .query('INSERT INTO dbo.ObservacionPronostico (IdVariable, Periodo, Etiqueta, Valor) VALUES (@v, @p, @e, @valor)');
    }
  }
}

async function borrarDetalle(tx, idSerie) {
  const q = (texto) => new sql.Request(tx).input('id', sql.Int, idSerie).query(texto);
  await q(`DELETE o FROM dbo.ObservacionPronostico o
           JOIN dbo.VariablePronostico v ON v.IdVariable = o.IdVariable WHERE v.IdSerie = @id`);
  await q('DELETE FROM dbo.VariablePronostico WHERE IdSerie = @id');
}

// Parámetros comunes de INSERT / UPDATE
function conParametros(request, d) {
  return request
    .input('nombre', sql.NVarChar(150), d.nombre)
    .input('desc', sql.NVarChar(500), d.descripcion)
    .input('tipo', sql.VarChar(10), d.tipo)
    .input('metodo', sql.VarChar(30), d.tipo === 'serie' ? d.metodo : null)
    .input('k', sql.Int, d.tipo === 'serie' && !esVacio(d.k) ? Number(d.k) : null)
    .input('alfa', sql.Decimal(5, 4), d.tipo === 'serie' ? d.alfa : null)
    .input('pesos', sql.NVarChar(200), d.tipo === 'serie' && d.pesos ? d.pesos.join(',') : null)
    .input('est', sql.Int, d.tipo === 'serie' && !esVacio(d.longitudEstacion) ? Number(d.longitudEstacion) : null)
    .input('fut', sql.Int, d.tipo === 'serie' ? Number(d.periodosFuturos) || 1 : 1);
}

// Lee un conjunto completo y lo devuelve en el formato de la API
async function cargarSerie(id) {
  const pool = await getPool();
  const pedir = (texto) => pool.request().input('id', sql.Int, id).query(texto);

  const cab = await pedir('SELECT * FROM dbo.SeriePronostico WHERE IdSerie = @id');
  if (cab.recordset.length === 0) throw new ErrorNoEncontrado('No existe el conjunto de datos solicitado.');
  const vars = await pedir('SELECT IdVariable, Nombre, EsDependiente, Orden FROM dbo.VariablePronostico WHERE IdSerie = @id ORDER BY Orden');
  const obs = await pedir(
    `SELECT o.IdVariable, o.Periodo, o.Etiqueta, o.Valor
     FROM dbo.ObservacionPronostico o
     JOIN dbo.VariablePronostico v ON v.IdVariable = o.IdVariable
     WHERE v.IdSerie = @id ORDER BY o.Periodo`);

  const porVariable = new Map(vars.recordset.map((v) => [v.IdVariable, []]));
  const etiquetas = new Map();
  obs.recordset.forEach((o) => {
    porVariable.get(o.IdVariable).push({ periodo: o.Periodo, valor: Number(o.Valor) });
    if (!etiquetas.has(o.Periodo)) etiquetas.set(o.Periodo, o.Etiqueta);
  });

  const c = cab.recordset[0];
  const dependiente = vars.recordset.find((v) => v.EsDependiente) || vars.recordset[0];
  const valoresDe = (v) => (porVariable.get(v.IdVariable) || []).sort((a, b) => a.periodo - b.periodo);

  const base = {
    id: c.IdSerie,
    nombre: c.Nombre,
    descripcion: c.Descripcion,
    tipo: c.Tipo,
    fechaCreacion: c.FechaCreacion,
  };

  if (c.Tipo === 'serie') {
    return {
      ...base,
      variable: dependiente ? dependiente.Nombre : 'Valor',
      metodo: c.Metodo || 'tendencia',
      k: c.K === null ? null : Number(c.K),
      alfa: c.Alfa === null ? null : Number(c.Alfa),
      pesos: c.Pesos ? c.Pesos.split(',').map(Number) : null,
      longitudEstacion: c.LongitudEstacion === null ? null : Number(c.LongitudEstacion),
      periodosFuturos: Number(c.PeriodosFuturos),
      observaciones: valoresDe(dependiente).map((o) => ({
        etiqueta: etiquetas.get(o.periodo) || String(o.periodo),
        valor: o.valor,
      })),
    };
  }

  const explicativas = vars.recordset.filter((v) => !v.EsDependiente);
  const ys = valoresDe(dependiente);
  return {
    ...base,
    dependiente: dependiente ? dependiente.Nombre : 'Y',
    variables: explicativas.map((v) => v.Nombre),
    filas: ys.map((o, i) => ({
      y: o.valor,
      x: explicativas.map((v) => {
        const lista = valoresDe(v);
        return lista[i] ? lista[i].valor : 0;
      }),
    })),
  };
}

// ---------- Handlers ----------

const listar = ruta(async (req, res) => {
  const pool = await getPool();
  const r = await pool.request().query(
    `SELECT s.IdSerie, s.Nombre, s.Tipo, s.Metodo, s.FechaCreacion,
            (SELECT COUNT(*) FROM dbo.VariablePronostico WHERE IdSerie = s.IdSerie) AS NumVariables
     FROM dbo.SeriePronostico s ORDER BY s.FechaCreacion DESC, s.IdSerie DESC`);
  res.json(r.recordset.map((x) => ({
    id: x.IdSerie, nombre: x.Nombre, tipo: x.Tipo, metodo: x.Metodo,
    numVariables: x.NumVariables, fechaCreacion: x.FechaCreacion,
  })));
});

const obtener = ruta(async (req, res) => {
  res.json(await cargarSerie(leerId(req)));
});

// Valida el cuerpo según su tipo ('serie' por defecto)
function validarPayload(body, exigirNombre = true) {
  const tipo = body && body.tipo === 'regresion' ? 'regresion' : 'serie';
  return tipo === 'regresion' ? validarRegresion(body, exigirNombre) : validarSerie(body, exigirNombre);
}

const crear = ruta(async (req, res) => {
  const d = validarPayload(req.body);
  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const r = await conParametros(new sql.Request(tx), d).query(
      `INSERT INTO dbo.SeriePronostico (Nombre, Descripcion, Tipo, Metodo, K, Alfa, Pesos, LongitudEstacion, PeriodosFuturos)
       OUTPUT INSERTED.IdSerie
       VALUES (@nombre, @desc, @tipo, @metodo, @k, @alfa, @pesos, @est, @fut)`);
    const id = r.recordset[0].IdSerie;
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
      `UPDATE dbo.SeriePronostico
       SET Nombre = @nombre, Descripcion = @desc, Tipo = @tipo, Metodo = @metodo, K = @k,
           Alfa = @alfa, Pesos = @pesos, LongitudEstacion = @est, PeriodosFuturos = @fut
       WHERE IdSerie = @id`);
    if (r.rowsAffected[0] === 0) throw new ErrorNoEncontrado('No existe el conjunto de datos solicitado.');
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
    const r = await new sql.Request(tx).input('id', sql.Int, id).query('DELETE FROM dbo.SeriePronostico WHERE IdSerie = @id');
    if (r.rowsAffected[0] === 0) throw new ErrorNoEncontrado('No existe el conjunto de datos solicitado.');
    await tx.commit();
    res.json({ ok: true });
  } catch (err) {
    await tx.rollback();
    throw err;
  }
});

// Calcula sin guardar (mientras se editan los datos); no exige nombre
const calcular = ruta(async (req, res) => {
  const d = validarSerie(req.body, false);
  res.json(pronosticos.analizar(d));
});

// Compara los métodos aplicables a la misma serie
const comparar = ruta(async (req, res) => {
  try {
    if (!req.body || typeof req.body !== 'object') throw new Error('Cuerpo de la petición vacío.');
    const observaciones = pronosticos.validarObservaciones(req.body.observaciones, 3);
    const opciones = {
      alfa: esVacio(req.body.alfa) ? undefined : Number(req.body.alfa),
      longitudEstacion: esVacio(req.body.longitudEstacion) ? undefined : Number(req.body.longitudEstacion),
    };
    res.json({
      metodos: pronosticos.comparar(observaciones, opciones),
      mejorAlfa: pronosticos.mejorAlfa(observaciones),
    });
  } catch (err) {
    throw new ErrorValidacion(err.message);
  }
});

// Estima una regresión sin guardar
const regresionHandler = ruta(async (req, res) => {
  const d = validarRegresion(req.body, false);
  res.json(regresion.analizar({
    dependiente: d.dependiente,
    variables: d.variables,
    y: d.Y,
    x: d.X,
    predicciones: d.predicciones,
  }));
});

// Casos de práctica (no necesitan la base de datos)
const ejemplos = ruta(async (req, res) => {
  res.json(require('../services/ejemplosPronosticos'));
});

module.exports = {
  listar, obtener, crear, actualizar, eliminar,
  calcular, comparar, regresion: regresionHandler, ejemplos,
};
