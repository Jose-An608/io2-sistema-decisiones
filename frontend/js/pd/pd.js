// =====================================================
// pd.js (frontend) - módulo Programación dinámica
// Editores de los tres tipos de problema, cálculo automático,
// tablas por etapa y solución óptima.
// =====================================================
const PD = (() => {
  const $ = (id) => document.getElementById(id);

  const AYUDAS = {
    ruta: '<strong>Ruta más corta por etapas:</strong> la red se divide en etapas y se calcula la distancia acumulada óptima a cada nodo. Con la <em>recursión hacia atrás</em> se empieza en el destino: f(n) = mínimo de [distancia + f(siguiente)]. Con la <em>recursión hacia adelante</em> se empieza en el origen. Las dos llegan al mismo resultado.',
    asignacion: '<strong>Asignación de recursos:</strong> cada etapa recibe una parte del recurso. El estado es lo que queda por repartir y la decisión es cuánto asignar en esa etapa: f(n, s) = mejor de [rendimiento(x) ∘ f(n+1, s − x)]. Cuando las contribuciones son probabilidades se multiplican en lugar de sumarse (programación dinámica probabilística).',
    mochila: '<strong>Problema de la mochila:</strong> cada artículo es una etapa y el estado es la capacidad que queda. La decisión es cuántas unidades cargar: f(i, s) = máximo de [m·ingreso + f(i+1, s − m·peso)]. También se le conoce como problema de carga de un contenedor.',
  };

  let tipo = 'ruta';
  let estado = nuevoEstado('ruta');
  let ejemplos = [];
  let temporizador = null;
  let secuencia = 0;

  function nuevoEstado(cual) {
    const base = { id: null, nombre: '', descripcion: '', tipo: cual };
    if (cual === 'ruta') {
      return {
        ...base, origen: 'A', destino: 'D', sentido: 'atras', objetivo: 'min',
        arcos: [
          { desde: 'A', hasta: 'B', distancia: '' },
          { desde: 'A', hasta: 'C', distancia: '' },
          { desde: 'B', hasta: 'D', distancia: '' },
          { desde: 'C', hasta: 'D', distancia: '' },
        ],
      };
    }
    if (cual === 'mochila') {
      return {
        ...base, objetivo: 'max', capacidad: '',
        articulos: [
          { nombre: 'Artículo 1', peso: '', ingreso: '', maximo: '' },
          { nombre: 'Artículo 2', peso: '', ingreso: '', maximo: '' },
        ],
      };
    }
    return {
      ...base, objetivo: 'max', combinar: 'suma', fuente: 'tabla', recurso: '3', precio: '', sobrante: '',
      etapas: [
        { nombre: 'Etapa 1', maximo: '', rendimientos: ['', '', ''], distribucion: [{ demanda: '1', probabilidad: '' }] },
        { nombre: 'Etapa 2', maximo: '', rendimientos: ['', '', ''], distribucion: [{ demanda: '1', probabilidad: '' }] },
      ],
    };
  }

  const texto = (v) => (v === null || v === undefined ? '' : String(v));
  const fmt = (v, d = 2) => (v === null || v === undefined ? '—' : UI.num(v, d));
  // Las probabilidades necesitan más decimales que las utilidades
  const fmtValor = (v) => (v === null || v === undefined ? '—'
    : (Math.abs(v) < 1 && v !== 0 ? UI.num(v, 4) : UI.num(v, 2)));

  // ---------- Dibujo de los editores ----------

  function dibujar() {
    document.querySelectorAll('[data-solo]').forEach((el) => {
      const quien = el.dataset.solo;
      el.hidden = quien === 'demanda'
        ? !(tipo === 'asignacion' && estado.fuente === 'demanda')
        : quien !== tipo;
    });
    $('ayudaTipo').innerHTML = AYUDAS[tipo];
    if (tipo === 'ruta') dibujarArcos();
    else if (tipo === 'mochila') dibujarArticulos();
    else dibujarEtapas();
  }

  function dibujarArcos() {
    let h = '<div class="tabla-datos table-wrap"><table class="editor"><thead><tr>'
      + '<th>#</th><th>Desde</th><th>Hasta</th><th class="num">Distancia</th><th class="no-print"></th>'
      + '</tr></thead><tbody>';
    estado.arcos.forEach((a, i) => {
      h += `<tr>
        <td class="per">${i + 1}</td>
        <td><input type="text" maxlength="50" data-k="desde" data-i="${i}" value="${UI.esc(a.desde)}" aria-label="Nodo de origen del tramo ${i + 1}"></td>
        <td><input type="text" maxlength="50" data-k="hasta" data-i="${i}" value="${UI.esc(a.hasta)}" aria-label="Nodo de destino del tramo ${i + 1}"></td>
        <td><input type="number" step="any" min="0" data-k="distancia" data-i="${i}" value="${UI.esc(a.distancia)}" aria-label="Distancia del tramo ${i + 1}"></td>
        <td class="no-print"><button type="button" class="btn-x" data-accion="del-arco" data-i="${i}" title="Quitar tramo" ${estado.arcos.length <= 1 ? 'disabled' : ''}>×</button></td>
      </tr>`;
    });
    h += '</tbody></table></div>';
    $('tablaArcos').innerHTML = h;
  }

  function dibujarArticulos() {
    let h = '<div class="tabla-datos table-wrap"><table class="editor"><thead><tr>'
      + '<th>#</th><th>Artículo</th><th class="num">Peso unitario</th><th class="num">Ingreso unitario</th>'
      + '<th class="num">Máx. unidades</th><th class="no-print"></th></tr></thead><tbody>';
    estado.articulos.forEach((a, i) => {
      h += `<tr>
        <td class="per">${i + 1}</td>
        <td><input type="text" maxlength="50" data-k="nombre" data-i="${i}" value="${UI.esc(a.nombre)}" aria-label="Nombre del artículo ${i + 1}"></td>
        <td><input type="number" step="1" min="1" data-k="peso" data-i="${i}" value="${UI.esc(a.peso)}" aria-label="Peso del artículo ${i + 1}"></td>
        <td><input type="number" step="any" min="0" data-k="ingreso" data-i="${i}" value="${UI.esc(a.ingreso)}" aria-label="Ingreso del artículo ${i + 1}"></td>
        <td><input type="number" step="1" min="0" data-k="maximo" data-i="${i}" value="${UI.esc(a.maximo)}" placeholder="sin límite" aria-label="Máximo de unidades del artículo ${i + 1}"></td>
        <td class="no-print"><button type="button" class="btn-x" data-accion="del-articulo" data-i="${i}" title="Quitar artículo" ${estado.articulos.length <= 1 ? 'disabled' : ''}>×</button></td>
      </tr>`;
    });
    h += '</tbody></table></div>';
    $('tablaArticulos').innerHTML = h;
  }

  // Número de columnas de cantidad en la tabla de rendimientos
  function columnasCantidad() {
    const recurso = Number(estado.recurso);
    const tope = Number.isFinite(recurso) && recurso > 0 ? Math.min(recurso, 12) : 3;
    const mayor = Math.max(...estado.etapas.map((e) => (e.rendimientos || []).length), 1);
    return Math.max(tope + 1, mayor);
  }

  function dibujarEtapas() {
    const porDemanda = estado.fuente === 'demanda';
    $('ayudaEtapas').textContent = porDemanda
      ? 'Para cada etapa, indica la demanda posible y su probabilidad. Las probabilidades de cada etapa deben sumar 1. El sistema calcula el rendimiento esperado de asignar 0, 1, 2… unidades.'
      : 'Escribe el rendimiento que deja cada etapa según la cantidad que se le asigne. La columna 0 es lo que se obtiene si no se le asigna nada.';

    if (porDemanda) {
      let h = '';
      estado.etapas.forEach((e, i) => {
        h += `<div class="etapa-bloque"><div class="form-row">
            <div><label>Nombre de la etapa ${i + 1}</label>
              <input type="text" maxlength="50" data-k="nombre" data-i="${i}" value="${UI.esc(e.nombre)}"></div>
            <div><label>Máximo asignable</label>
              <input type="number" step="1" min="0" data-k="maximo" data-i="${i}" value="${UI.esc(e.maximo)}" placeholder="todo el recurso"></div>
            <div class="no-print" style="align-self:end">
              <button type="button" class="btn btn-ghost btn-sm" data-accion="del-etapa" data-i="${i}" ${estado.etapas.length <= 2 ? 'disabled' : ''}>Quitar etapa</button>
            </div>
          </div>
          <div class="table-wrap"><table class="editor"><thead><tr>
            <th class="num">Demanda</th><th class="num">Probabilidad</th><th class="no-print"></th>
          </tr></thead><tbody>`;
        (e.distribucion || []).forEach((d, j) => {
          h += `<tr>
            <td><input type="number" step="1" min="0" data-k="demanda" data-i="${i}" data-j="${j}" value="${UI.esc(d.demanda)}" aria-label="Demanda ${j + 1} de la etapa ${i + 1}"></td>
            <td><input type="number" step="any" min="0" max="1" data-k="probabilidad" data-i="${i}" data-j="${j}" value="${UI.esc(d.probabilidad)}" aria-label="Probabilidad ${j + 1} de la etapa ${i + 1}"></td>
            <td class="no-print"><button type="button" class="btn-x" data-accion="del-demanda" data-i="${i}" data-j="${j}" title="Quitar fila" ${(e.distribucion || []).length <= 1 ? 'disabled' : ''}>×</button></td>
          </tr>`;
        });
        h += `</tbody></table></div>
          <div class="acciones no-print"><button type="button" class="btn btn-ghost btn-sm" data-accion="add-demanda" data-i="${i}">+ Demanda</button></div>
        </div>`;
      });
      $('tablaEtapas').innerHTML = h;
      return;
    }

    const cols = columnasCantidad();
    let h = '<div class="tabla-datos table-wrap"><table class="editor"><thead><tr>'
      + '<th>#</th><th>Etapa</th><th class="num">Máximo</th>';
    for (let x = 0; x < cols; x++) h += `<th class="num">${x}</th>`;
    h += '<th class="no-print"></th></tr></thead><tbody>';
    estado.etapas.forEach((e, i) => {
      h += `<tr><td class="per">${i + 1}</td>
        <td><input type="text" maxlength="50" data-k="nombre" data-i="${i}" value="${UI.esc(e.nombre)}" aria-label="Nombre de la etapa ${i + 1}"></td>
        <td><input type="number" step="1" min="0" data-k="maximo" data-i="${i}" value="${UI.esc(e.maximo)}" placeholder="todo" aria-label="Máximo de la etapa ${i + 1}"></td>`;
      for (let x = 0; x < cols; x++) {
        const v = (e.rendimientos || [])[x];
        h += `<td><input type="number" step="any" data-k="rendimiento" data-i="${i}" data-j="${x}" value="${UI.esc(v === undefined ? '' : v)}" aria-label="Rendimiento de la etapa ${i + 1} con ${x} unidades"></td>`;
      }
      h += `<td class="no-print"><button type="button" class="btn-x" data-accion="del-etapa" data-i="${i}" title="Quitar etapa" ${estado.etapas.length <= 2 ? 'disabled' : ''}>×</button></td></tr>`;
    });
    h += '</tbody></table></div>';
    $('tablaEtapas').innerHTML = h;
  }

  function pintarFormulario() {
    document.querySelectorAll('[data-c]').forEach((el) => {
      const k = el.dataset.c;
      if (estado[k] !== undefined) el.value = texto(estado[k]);
    });
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('activa', t.dataset.tab === tipo));
    dibujar();
  }

  // ---------- Eventos ----------

  function alEscribir(ev) {
    const t = ev.target;
    if (t.dataset.c !== undefined) {
      estado[t.dataset.c] = t.value;
      if (t.dataset.c === 'fuente' || t.dataset.c === 'recurso') dibujar();
      programarCalculo();
      return;
    }
    const k = t.dataset.k;
    if (!k) return;
    const i = Number(t.dataset.i);
    const j = Number(t.dataset.j);
    if (tipo === 'ruta') estado.arcos[i][k] = t.value;
    else if (tipo === 'mochila') estado.articulos[i][k] = t.value;
    else if (k === 'rendimiento') {
      if (!estado.etapas[i].rendimientos) estado.etapas[i].rendimientos = [];
      estado.etapas[i].rendimientos[j] = t.value;
    } else if (k === 'demanda' || k === 'probabilidad') {
      estado.etapas[i].distribucion[j][k] = t.value;
    } else {
      estado.etapas[i][k] = t.value;
    }
    programarCalculo();
  }

  function alPulsar(accion, boton) {
    const i = Number(boton.dataset.i);
    const j = Number(boton.dataset.j);
    if (accion === 'add-arco') estado.arcos.push({ desde: '', hasta: '', distancia: '' });
    else if (accion === 'del-arco') { if (estado.arcos.length > 1) estado.arcos.splice(i, 1); }
    else if (accion === 'add-articulo') estado.articulos.push({ nombre: `Artículo ${estado.articulos.length + 1}`, peso: '', ingreso: '', maximo: '' });
    else if (accion === 'del-articulo') { if (estado.articulos.length > 1) estado.articulos.splice(i, 1); }
    else if (accion === 'add-etapa') {
      estado.etapas.push({
        nombre: `Etapa ${estado.etapas.length + 1}`, maximo: '',
        rendimientos: new Array(columnasCantidad()).fill(''),
        distribucion: [{ demanda: '1', probabilidad: '' }],
      });
    } else if (accion === 'del-etapa') { if (estado.etapas.length > 2) estado.etapas.splice(i, 1); }
    else if (accion === 'add-demanda') estado.etapas[i].distribucion.push({ demanda: '', probabilidad: '' });
    else if (accion === 'del-demanda') { if (estado.etapas[i].distribucion.length > 1) estado.etapas[i].distribucion.splice(j, 1); }
    else return;
    dibujar();
    programarCalculo();
  }

  function cambiarPestana(cual) {
    if (cual === tipo) return;
    tipo = cual;
    estado = nuevoEstado(cual);
    $('selGuardados').value = '';
    pintarFormulario();
    limpiar('Completa los datos del problema para ver la solución.');
  }

  // ---------- Datos enviados al servidor ----------

  const numeroONulo = (v) => (v === '' || v === null || v === undefined ? null : Number(v));

  function aPayload(paraCalculo) {
    const p = {
      tipo,
      nombre: String(estado.nombre || '').trim() || (paraCalculo ? 'Sin título' : ''),
      descripcion: String(estado.descripcion || '').trim() || null,
      objetivo: estado.objetivo,
    };
    if (tipo === 'ruta') {
      p.origen = String(estado.origen || '').trim();
      p.destino = String(estado.destino || '').trim();
      p.sentido = estado.sentido;
      p.arcos = estado.arcos.map((a, i) => {
        if (a.distancia === '' || a.distancia === null) throw new Error(`Falta la distancia del tramo ${i + 1}.`);
        return { desde: String(a.desde || '').trim(), hasta: String(a.hasta || '').trim(), distancia: Number(a.distancia) };
      });
    } else if (tipo === 'mochila') {
      p.capacidad = numeroONulo(estado.capacidad);
      if (p.capacidad === null) throw new Error('Ingresa la capacidad total.');
      p.articulos = estado.articulos.map((a, i) => {
        if (a.peso === '' || a.ingreso === '') throw new Error(`Faltan el peso o el ingreso del artículo ${i + 1}.`);
        return {
          nombre: String(a.nombre || `Artículo ${i + 1}`).trim(),
          peso: Number(a.peso), ingreso: Number(a.ingreso), maximo: numeroONulo(a.maximo),
        };
      });
    } else {
      p.recurso = numeroONulo(estado.recurso);
      if (p.recurso === null) throw new Error('Ingresa el recurso total disponible.');
      p.combinar = estado.combinar;
      p.fuente = estado.fuente;
      if (estado.fuente === 'demanda') {
        p.precio = numeroONulo(estado.precio);
        if (p.precio === null) throw new Error('Ingresa el ingreso por unidad vendida.');
        p.sobrante = numeroONulo(estado.sobrante) ?? 0;
      }
      p.etapas = estado.etapas.map((e, i) => {
        const base = { nombre: String(e.nombre || `Etapa ${i + 1}`).trim(), maximo: numeroONulo(e.maximo) };
        if (estado.fuente === 'demanda') {
          base.distribucion = (e.distribucion || []).map((d, j) => {
            if (d.demanda === '' || d.probabilidad === '') throw new Error(`Faltan datos en la demanda ${j + 1} de ${base.nombre}.`);
            return { demanda: Number(d.demanda), probabilidad: Number(d.probabilidad) };
          });
        } else {
          const tope = base.maximo === null ? p.recurso : Math.min(base.maximo, p.recurso);
          const lista = (e.rendimientos || []).slice(0, tope + 1);
          if (!lista.length) throw new Error(`Faltan los rendimientos de ${base.nombre}.`);
          base.rendimientos = lista.map((v, x) => {
            if (v === '' || v === null) throw new Error(`Falta el rendimiento de ${base.nombre} con ${x} unidades.`);
            return Number(v);
          });
        }
        return base;
      });
    }
    return p;
  }

  function programarCalculo() {
    clearTimeout(temporizador);
    temporizador = setTimeout(calcular, 400);
  }

  async function calcular() {
    const mia = ++secuencia;
    let payload;
    try {
      payload = aPayload(true);
    } catch (err) {
      limpiar(err.message);
      return;
    }
    try {
      const r = await Api.post('/api/pd/calcular', payload);
      if (mia !== secuencia) return;
      render(r);
    } catch (err) {
      if (mia !== secuencia) return;
      limpiar(err.message);
    }
  }

  function limpiar(mensaje) {
    $('resultados').hidden = true;
    $('mensaje').innerHTML = `<div class="alert alert-warn">${UI.esc(mensaje)}</div>`;
  }

  // ---------- Resultados ----------

  function render(r) {
    $('mensaje').innerHTML = '';
    $('resultados').hidden = false;
    if (r.tipo === 'ruta') renderRuta(r);
    else if (r.tipo === 'mochila') renderMochila(r);
    else renderAsignacion(r);
  }

  function renderRuta(r) {
    const palabra = r.objetivo === 'min' ? 'más corta' : 'más larga';
    $('resumen').innerHTML =
      `<div class="titulo">${UI.esc(r.nombreTipo)} · recursión hacia ${r.sentido === 'atras' ? 'atrás' : 'adelante'}</div>
       <div class="principal">Distancia ${palabra}: ${fmt(r.valorOptimo)}</div>
       <p>De ${UI.esc(r.origen)} a ${UI.esc(r.destino)}, en ${r.etapas} etapas.${r.coincideAdelante ? ' Las dos recursiones (hacia atrás y hacia adelante) dan el mismo valor.' : ''}</p>`;

    $('tituloSolucion').textContent = `Ruta ${palabra}`;
    let h = '<div class="ruta">';
    r.ruta.forEach((n, i) => {
      if (i > 0) h += `<span class="flecha">→</span><span class="dist">${fmt(r.tramos[i - 1].distancia)}</span><span class="flecha">→</span>`;
      h += `<span class="nodo">${UI.esc(n)}</span>`;
    });
    h += '</div>';
    h += '<div class="table-wrap"><table><thead><tr><th>#</th><th>Tramo</th><th class="num">Distancia</th><th class="num">Acumulado</th></tr></thead><tbody>';
    let acumulado = 0;
    r.tramos.forEach((t, i) => {
      acumulado += t.distancia;
      h += `<tr><td>${i + 1}</td><td>${UI.esc(t.desde)} → ${UI.esc(t.hasta)}</td><td class="num">${fmt(t.distancia)}</td><td class="num">${fmt(acumulado)}</td></tr>`;
    });
    h += `<tr class="en-ruta"><td></td><td><strong>Total</strong></td><td class="num"></td><td class="num"><strong>${fmt(r.valorOptimo)}</strong></td></tr>`;
    h += '</tbody></table></div>';
    $('solucion').innerHTML = h;
    $('bloqueValores').hidden = true;

    $('notaTablas').textContent = r.sentido === 'atras'
      ? 'Se empieza en la última etapa. Para cada nodo se evalúan los tramos que salen de él y se suma la distancia óptima que ya se calculó para el nodo siguiente.'
      : 'Se empieza en la primera etapa. Para cada nodo se evalúan los tramos que llegan a él y se suma la distancia óptima acumulada del nodo anterior.';

    let t = '';
    r.tablas.forEach((tabla) => {
      t += `<div class="etapa-bloque"><p class="etapa-titulo">Etapa ${tabla.etapa}</p>`
        + '<div class="table-wrap"><table><thead><tr><th>Nodo</th><th>Opciones</th>'
        + `<th class="num">${r.sentido === 'atras' ? 'f*(nodo)' : 'g*(nodo)'}</th><th>Decisión</th></tr></thead><tbody>`;
      tabla.filas.forEach((f) => {
        const opciones = f.opciones.length
          ? f.opciones.map((o) => {
            const elegida = o.hacia === f.decision;
            return `<span class="${elegida ? 'badge badge-ok' : ''}">${UI.esc(o.hacia)}: ${fmt(o.distancia)} + ${fmt(o.futuro)} = <strong>${fmt(o.total)}</strong></span>`;
          }).join(' &nbsp; ')
          : '<span class="formula">— (nodo final)</span>';
        t += `<tr class="${f.enRuta ? 'en-ruta' : ''}"><td><strong>${UI.esc(f.nodo)}</strong></td><td>${opciones}</td>`
          + `<td class="num"><strong>${fmt(f.optimo)}</strong></td><td>${f.decision ? UI.esc(f.decision) : '—'}</td></tr>`;
      });
      t += '</tbody></table></div></div>';
    });
    $('tablasEtapas').innerHTML = t;
  }

  function renderAsignacion(r) {
    const verbo = r.objetivo === 'max' ? 'máximo' : 'mínimo';
    const operacion = r.combinar === 'producto' ? 'se multiplican' : 'se suman';
    $('resumen').innerHTML =
      `<div class="titulo">${UI.esc(r.nombreTipo)} · ${r.combinar === 'producto' ? 'contribuciones que se multiplican' : 'contribuciones que se suman'}</div>
       <div class="principal">Valor ${verbo}: ${fmtValor(r.valorOptimo)}</div>
       <p>Repartiendo ${r.recurso} unidades entre ${r.etapas.length} etapas; las contribuciones de cada etapa ${operacion}.${r.sobranteRecurso > 0 ? ` Quedan ${r.sobranteRecurso} unidades sin asignar.` : ''}</p>`;

    $('tituloSolucion').textContent = 'Cuánto asignar en cada etapa';
    let h = '<div class="table-wrap"><table><thead><tr><th>Etapa</th><th></th><th class="num">Disponible</th>'
      + '<th class="num">Se asigna</th><th class="num">Contribución</th><th class="num">Queda</th></tr></thead><tbody>';
    r.politica.forEach((p) => {
      h += `<tr class="en-ruta"><td>${p.etapa}</td><td><strong>${UI.esc(p.nombre)}</strong></td>`
        + `<td class="num">${p.disponibleAntes}</td><td class="num"><strong>${p.decision}</strong></td>`
        + `<td class="num">${fmtValor(p.valor)}</td><td class="num">${p.disponibleDespues}</td></tr>`;
    });
    h += `<tr><td></td><td><strong>Total</strong></td><td class="num"></td>`
      + `<td class="num"><strong>${r.recurso - r.sobranteRecurso}</strong></td>`
      + `<td class="num"><strong>${fmtValor(r.valorOptimo)}</strong></td><td class="num">${r.sobranteRecurso}</td></tr>`;
    h += '</tbody></table></div>';
    $('solucion').innerHTML = h;

    // Rendimientos esperados, solo cuando se calcularon desde una demanda aleatoria
    const bloque = $('bloqueValores');
    if (r.fuente === 'demanda') {
      bloque.hidden = false;
      const cols = Math.max(...r.etapas.map((e) => e.valores.length));
      let v = '<div class="table-wrap"><table><thead><tr><th>Etapa</th>';
      for (let x = 0; x < cols; x++) v += `<th class="num">x = ${x}</th>`;
      v += '</tr></thead><tbody>';
      r.etapas.forEach((e) => {
        v += `<tr><td><strong>${UI.esc(e.nombre)}</strong></td>`;
        for (let x = 0; x < cols; x++) v += `<td class="num">${e.valores[x] === undefined ? '<span class="vacia">—</span>' : fmtValor(e.valores[x])}</td>`;
        v += '</tr>';
      });
      v += '</tbody></table></div>';
      $('tablaValores').innerHTML = v;
      $('notaValores').textContent =
        `i(x) = Σ p(d) · [${fmt(r.precio)} · unidades vendidas + ${fmt(r.sobrante)} · unidades sobrantes]. `
        + 'Si se envían más unidades que la demanda, las que sobran solo valen el precio de rescate.';
    } else {
      bloque.hidden = true;
    }

    $('notaTablas').textContent = r.combinar === 'producto'
      ? 'Se empieza por la última etapa. En cada celda: rendimiento de la etapa × valor óptimo de las etapas siguientes con el recurso que queda.'
      : 'Se empieza por la última etapa. En cada celda: rendimiento de la etapa + valor óptimo de las etapas siguientes con el recurso que queda.';
    $('tablasEtapas').innerHTML = tablasAsignacion(r, r.combinar === 'producto' ? '×' : '+');
  }

  function renderMochila(r) {
    $('resumen').innerHTML =
      `<div class="titulo">${UI.esc(r.nombreTipo)}</div>
       <div class="principal">Ingreso máximo: ${fmt(r.valorOptimo)}</div>
       <p>Con una capacidad de ${r.capacidad} se usan ${r.pesoUsado}${r.capacidadSobrante > 0 ? ` y sobran ${r.capacidadSobrante}` : ' (capacidad completa)'}.</p>`;

    $('tituloSolucion').textContent = 'Qué cargar';
    let h = '<div class="table-wrap"><table><thead><tr><th>Artículo</th><th class="num">Peso unitario</th>'
      + '<th class="num">Ingreso unitario</th><th class="num">Unidades</th><th class="num">Peso total</th><th class="num">Ingreso total</th>'
      + '</tr></thead><tbody>';
    r.articulos.forEach((a, i) => {
      const p = r.politica[i];
      const unidades = p ? p.decision : 0;
      h += `<tr class="${unidades > 0 ? 'en-ruta' : ''}"><td><strong>${UI.esc(a.nombre)}</strong></td>`
        + `<td class="num">${fmt(a.peso, 0)}</td><td class="num">${fmt(a.ingreso)}</td>`
        + `<td class="num"><strong>${unidades}</strong></td><td class="num">${fmt(unidades * a.peso, 0)}</td>`
        + `<td class="num">${fmt(unidades * a.ingreso)}</td></tr>`;
    });
    h += `<tr><td><strong>Total</strong></td><td class="num"></td><td class="num"></td><td class="num"></td>`
      + `<td class="num"><strong>${fmt(r.pesoUsado, 0)}</strong></td><td class="num"><strong>${fmt(r.valorOptimo)}</strong></td></tr>`;
    h += '</tbody></table></div>';
    $('solucion').innerHTML = h;
    $('bloqueValores').hidden = true;

    $('notaTablas').textContent = 'Se empieza por el último artículo. El estado es la capacidad que queda y la decisión es cuántas unidades cargar.';
    $('tablasEtapas').innerHTML = tablasAsignacion(r, '+');
  }

  // Tablas f(n, s) comunes a la asignación y la mochila
  function tablasAsignacion(r, signo) {
    let t = '';
    r.tablas.forEach((tabla, indice) => {
      // En la última etapa no hay etapas posteriores: se muestra solo la contribución
      const ultima = indice === r.tablas.length - 1;
      const decisiones = tabla.filas.length ? tabla.filas[0].celdas.map((c) => c.decision) : [];
      t += `<div class="etapa-bloque"><p class="etapa-titulo">Etapa ${tabla.etapa}: ${UI.esc(tabla.nombre)}</p>`
        + '<div class="table-wrap"><table><thead><tr><th class="num">Estado s</th>';
      decisiones.forEach((d) => { t += `<th class="num">x = ${d}</th>`; });
      t += '<th class="num">f*(s)</th><th class="num">x*</th></tr></thead><tbody>';
      tabla.filas.forEach((f) => {
        t += `<tr class="${f.enRuta ? 'en-ruta' : ''}"><td class="num"><strong>${f.estado}</strong></td>`;
        f.celdas.forEach((c) => {
          if (c.total === null) { t += '<td class="vacia">—</td>'; return; }
          const elegida = f.decision === c.decision;
          const detalle = ultima ? fmtValor(c.total) : `${fmtValor(c.valor)} ${signo} ${fmtValor(c.futuro)} = ${fmtValor(c.total)}`;
          t += `<td class="num ${elegida ? 'elegida' : ''}">${detalle}</td>`;
        });
        t += `<td class="num"><strong>${fmtValor(f.optimo)}</strong></td><td class="num">${f.decision === null ? '—' : f.decision}</td></tr>`;
      });
      t += '</tbody></table></div></div>';
    });
    return t;
  }

  // ---------- Problemas guardados ----------

  async function cargarLista(seleccionarId) {
    const lista = await Api.get('/api/pd');
    const sel = $('selGuardados');
    sel.innerHTML = '<option value="">— Nuevo problema (sin guardar) —</option>'
      + lista.map((d) => `<option value="${d.id}">${UI.esc(d.nombre)}</option>`).join('');
    sel.value = seleccionarId ? String(seleccionarId) : '';
    return lista;
  }

  // Carga un problema guardado o un ejemplo en la pestaña que le corresponde
  function usar(d) {
    tipo = d.tipo === 'mochila' ? 'mochila' : d.tipo === 'asignacion' ? 'asignacion' : 'ruta';
    const base = nuevoEstado(tipo);
    estado = {
      ...base,
      id: d.id ?? null,
      nombre: d.nombre || '',
      descripcion: d.descripcion || '',
      objetivo: d.objetivo || base.objetivo,
    };
    if (tipo === 'ruta') {
      estado.origen = d.origen || '';
      estado.destino = d.destino || '';
      estado.sentido = d.sentido || 'atras';
      estado.arcos = (d.arcos || []).map((a) => ({ desde: a.desde, hasta: a.hasta, distancia: texto(a.distancia) }));
    } else if (tipo === 'mochila') {
      estado.capacidad = texto(d.capacidad);
      estado.articulos = (d.articulos || []).map((a) => ({
        nombre: a.nombre, peso: texto(a.peso), ingreso: texto(a.ingreso), maximo: texto(a.maximo),
      }));
    } else {
      estado.recurso = texto(d.recurso);
      estado.combinar = d.combinar || 'suma';
      estado.fuente = d.fuente || 'tabla';
      estado.precio = texto(d.precio);
      estado.sobrante = texto(d.sobrante);
      estado.etapas = (d.etapas || []).map((e, i) => ({
        nombre: e.nombre || `Etapa ${i + 1}`,
        maximo: texto(e.maximo),
        rendimientos: (e.rendimientos || []).map(texto),
        distribucion: (e.distribucion || [{ demanda: '1', probabilidad: '' }])
          .map((x) => ({ demanda: texto(x.demanda), probabilidad: texto(x.probabilidad) })),
      }));
    }
    pintarFormulario();
    calcular();
  }

  function nuevo() {
    estado = nuevoEstado(tipo);
    $('selGuardados').value = '';
    pintarFormulario();
    limpiar('Completa los datos del problema para ver la solución.');
  }

  async function guardar() {
    if (!String(estado.nombre || '').trim()) {
      UI.toast('Escribe un nombre para el problema.', 'error');
      $('pNombre').focus();
      return;
    }
    try {
      const payload = aPayload(false);
      if (estado.id) {
        await Api.put(`/api/pd/${estado.id}`, payload);
        UI.toast('Problema actualizado.', 'ok');
      } else {
        const r = await Api.post('/api/pd', payload);
        estado.id = r.id;
        UI.toast('Problema guardado.', 'ok');
      }
      await cargarLista(estado.id);
    } catch (err) {
      UI.toast(err.message, 'error', 6000);
    }
  }

  async function eliminar() {
    if (!estado.id) {
      UI.toast('Este problema todavía no está guardado.', 'error');
      return;
    }
    if (!window.confirm(`¿Eliminar "${estado.nombre}"? Esta acción no se puede deshacer.`)) return;
    try {
      await Api.delete(`/api/pd/${estado.id}`);
      UI.toast('Problema eliminado.', 'ok');
      const lista = await cargarLista();
      if (lista.length) { $('selGuardados').value = String(lista[0].id); usar(await Api.get(`/api/pd/${lista[0].id}`)); } else nuevo();
    } catch (err) {
      UI.toast(err.message, 'error', 6000);
    }
  }

  function imprimir() {
    const nombres = { ruta: 'Ruta más corta', asignacion: 'Asignación de recursos', mochila: 'Mochila' };
    $('infoImpresion').textContent =
      `Informe: ${estado.nombre || 'Sin título'} · ${nombres[tipo]} · ${new Date().toLocaleDateString('es-PE')}`;
    window.print();
  }

  // ---------- Casos de práctica ----------

  async function cargarEjemplos() {
    try {
      ejemplos = await Api.get('/api/pd/ejemplos');
      $('selEjemplos').innerHTML = '<option value="">— Cargar un ejemplo —</option>'
        + ejemplos.map((e, i) => `<option value="${i}">${UI.esc(e.nombre)}</option>`).join('');
    } catch (_) { /* sin ejemplos: el resto funciona igual */ }
  }

  function usarEjemplo(valor) {
    if (valor === '') return;
    const e = ejemplos[Number(valor)];
    if (!e) return;
    usar({ ...e, id: null });
    $('selGuardados').value = '';
    $('selEjemplos').value = '';
    UI.toast('Ejemplo cargado. Pulsa Guardar si quieres conservarlo.', 'ok');
  }

  // ---------- Arranque ----------

  async function iniciar() {
    document.addEventListener('input', alEscribir);
    document.addEventListener('change', alEscribir);
    document.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-accion]');
      if (b) alPulsar(b.dataset.accion, b);
    });
    document.querySelectorAll('.tab').forEach((t) => {
      t.addEventListener('click', () => cambiarPestana(t.dataset.tab));
    });
    $('btnNuevo').addEventListener('click', nuevo);
    $('btnGuardar').addEventListener('click', guardar);
    $('btnEliminar').addEventListener('click', eliminar);
    $('btnImprimir').addEventListener('click', imprimir);
    $('selEjemplos').addEventListener('change', (e) => usarEjemplo(e.target.value));
    $('selGuardados').addEventListener('change', async (e) => {
      if (!e.target.value) { nuevo(); return; }
      try { usar(await Api.get(`/api/pd/${e.target.value}`)); } catch (err) { UI.toast(err.message, 'error', 6000); }
    });

    pintarFormulario();
    cargarEjemplos();
    try {
      const lista = await cargarLista();
      if (lista.length) {
        $('selGuardados').value = String(lista[0].id);
        usar(await Api.get(`/api/pd/${lista[0].id}`));
        return;
      }
    } catch (err) {
      UI.toast(`No se pudo leer la base de datos: ${err.message}`, 'error', 6000);
    }
    nuevo();
  }

  return { iniciar };
})();
