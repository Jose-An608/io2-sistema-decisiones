// =====================================================
// colas.js (frontend) - módulo Teoría de colas
// Formulario del sistema de colas, cálculo automático (API),
// resultados, comparación de servidores y escenarios guardados.
// =====================================================
const Colas = (() => {
  const $ = (id) => document.getElementById(id);

  // Texto de ayuda y campos propios de cada modelo (según las diapositivas del curso)
  const MODELOS = {
    mm1: {
      ayuda: '<strong>Modelo básico (M/M/1):</strong> una cola y un servidor; población y cola infinitas. Las llegadas siguen una distribución de Poisson y el tiempo de servicio es exponencial; se atiende por orden de llegada. Condición de equilibrio: <strong>λ &lt; μ</strong>.',
      campos: [],
    },
    mg1: {
      ayuda: '<strong>Modelo generalizado (M/G/1):</strong> igual que el básico, pero el tiempo de servicio no es exponencial: se conoce su media (1/μ) y su desviación estándar <strong>σ</strong>. Condición de equilibrio: <strong>λ &lt; μ</strong>.',
      campos: ['sigma'],
    },
    mms: {
      ayuda: '<strong>S servidores idénticos (M/M/s):</strong> una sola cola atendida por <strong>s</strong> servidores iguales, cada uno con tasa μ. Población y cola infinitas. Condición de equilibrio: <strong>λ &lt; s·μ</strong>.',
      campos: ['servidores'],
    },
    mm1n: {
      ayuda: '<strong>Población finita (M/M/1/N):</strong> un servidor y solo <strong>N</strong> clientes posibles (por ejemplo, N máquinas que se averían). Aquí <strong>λ es la tasa de llegadas de cada cliente</strong> que está fuera del sistema. No exige λ &lt; μ.',
      campos: ['poblacion'],
    },
  };

  const UNIDADES = {
    segundo: { plural: 'segundos', por: 'por segundo', sub: null },
    minuto: { plural: 'minutos', por: 'por minuto', sub: { factor: 60, nombre: 's' } },
    hora: { plural: 'horas', por: 'por hora', sub: { factor: 60, nombre: 'min' } },
    dia: { plural: 'días', por: 'por día', sub: { factor: 24, nombre: 'h' } },
  };

  let estado = nuevoEstado();
  let ejemplos = [];
  let temporizador = null;
  let secuencia = 0; // descarta respuestas viejas si el usuario sigue escribiendo

  function nuevoEstado() {
    return {
      id: null, nombre: '', descripcion: '', modelo: 'mm1', unidad: 'hora',
      lambda: '', mu: '', servidores: '', sigma: '', poblacion: '',
      costoServidor: '', costoEspera: '', tiempoOperacion: '',
    };
  }

  const texto = (v) => (v === null || v === undefined ? '' : String(v));

  // Convierte el escenario recibido de la API (o un ejemplo) al estado de la pantalla
  function desdeApi(d) {
    const c = d.costos || {};
    return {
      id: d.id ?? null,
      nombre: d.nombre || '',
      descripcion: d.descripcion || '',
      modelo: d.modelo,
      unidad: d.unidad || 'hora',
      lambda: texto(d.lambda), mu: texto(d.mu),
      servidores: texto(d.servidores), sigma: texto(d.sigma), poblacion: texto(d.poblacion),
      costoServidor: texto(c.costoServidor), costoEspera: texto(c.costoEspera), tiempoOperacion: texto(c.tiempoOperacion),
    };
  }

  // ---------- Formateo ----------

  const fmt = (v, d = 2) => UI.num(v, d);
  const pct = (v) => `${UI.num(v * 100, 1)} %`;

  // "0.775 horas" con su equivalencia en una unidad menor ("≈ 46.50 min")
  function tiempo(v, unidad) {
    const u = UNIDADES[unidad];
    return `${fmt(v, 3)} ${u.plural}`;
  }
  function equivalencia(v, unidad) {
    const s = UNIDADES[unidad].sub;
    return s ? `≈ ${fmt(v * s.factor, 2)} ${s.nombre}` : '';
  }

  // ---------- Formulario ----------

  // Muestra solo los campos del modelo elegido y ajusta las etiquetas a la unidad de tiempo
  function ajustarFormulario() {
    const m = MODELOS[estado.modelo];
    const u = UNIDADES[estado.unidad];
    $('ayudaModelo').innerHTML = m.ayuda;
    document.querySelectorAll('[data-campo]').forEach((el) => {
      el.hidden = !m.campos.includes(el.dataset.campo);
    });
    $('etqLambda').textContent = estado.modelo === 'mm1n'
      ? `λ · Tasa de llegadas de cada cliente (veces ${u.por})`
      : `λ · Tasa de llegadas (clientes ${u.por})`;
    $('etqMu').textContent = estado.modelo === 'mms'
      ? `μ · Tasa de servicio de cada servidor (clientes ${u.por})`
      : `μ · Tasa de servicio (clientes ${u.por})`;
    $('etqSigma').textContent = `σ · Desviación estándar del tiempo de servicio (${u.plural})`;
  }

  function pintarFormulario() {
    document.querySelectorAll('[data-k]').forEach((el) => { el.value = estado[el.dataset.k]; });
    ajustarFormulario();
  }

  function alEscribir(ev) {
    const k = ev.target && ev.target.dataset && ev.target.dataset.k;
    if (!k) return;
    estado[k] = ev.target.value;
    if (k === 'modelo' || k === 'unidad') ajustarFormulario();
    programarCalculo();
  }

  // ---------- Datos enviados al servidor ----------

  const numero = (v) => (v === '' || v === null ? null : Number(v));

  function aPayload(paraCalculo) {
    const e = estado;
    const lambda = numero(e.lambda);
    const mu = numero(e.mu);
    if (!(lambda > 0) || !(mu > 0)) {
      throw new Error('Ingresa la tasa de llegadas (λ) y la tasa de servicio (μ) como números mayores que 0.');
    }
    const p = {
      nombre: e.nombre.trim() || (paraCalculo ? 'Sin título' : ''),
      descripcion: e.descripcion.trim() || null,
      modelo: e.modelo,
      unidad: e.unidad,
      lambda,
      mu,
    };
    if (e.modelo === 'mms') {
      p.servidores = numero(e.servidores);
      if (!Number.isInteger(p.servidores) || p.servidores < 1) throw new Error('Ingresa el número de servidores (s) como un entero mayor o igual a 1.');
    } else if (e.modelo === 'mg1') {
      p.sigma = numero(e.sigma);
      if (p.sigma === null || !(p.sigma >= 0)) throw new Error('Ingresa la desviación estándar del servicio (σ), con 0 o más.');
    } else if (e.modelo === 'mm1n') {
      p.poblacion = numero(e.poblacion);
      if (!Number.isInteger(p.poblacion) || p.poblacion < 1) throw new Error('Ingresa el tamaño de la población (N) como un entero mayor o igual a 1.');
    }
    if (e.costoServidor !== '' || e.costoEspera !== '' || e.tiempoOperacion !== '') {
      p.costos = {
        costoServidor: numero(e.costoServidor),
        costoEspera: numero(e.costoEspera),
        tiempoOperacion: numero(e.tiempoOperacion),
      };
      if (p.costos.costoServidor === null || p.costos.costoEspera === null) {
        throw new Error('Para calcular costos ingresa Cs y Cw (o deja los tres campos de costos vacíos).');
      }
    }
    return p;
  }

  function programarCalculo() {
    clearTimeout(temporizador);
    temporizador = setTimeout(calcular, 350);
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
      const a = await Api.post('/api/colas/calcular', payload);
      if (mia !== secuencia) return;
      render(a);
    } catch (err) {
      if (mia !== secuencia) return;
      limpiar(err.message);
    }
  }

  // ---------- Resultados ----------

  function limpiar(mensaje) {
    $('resultadosColas').hidden = true;
    $('mensajeColas').innerHTML = `<div class="alert alert-warn">${UI.esc(mensaje)}</div>`;
    Graficos.limpiar('grafPn');
  }

  function kpi(etiqueta, valor, detalle = '', clase = '') {
    return `<div class="kpi ${clase}"><div class="etq">${etiqueta}</div><div class="val">${valor}</div><div class="det">${detalle || '&nbsp;'}</div></div>`;
  }

  function render(a) {
    $('mensajeColas').innerHTML = '';
    $('resultadosColas').hidden = false;
    const u = a.unidad;
    const e = a.entradas;

    // ---- Resumen ----
    const ocupado = e.servidores > 1 ? `Cada uno de los ${e.servidores} servidores` : 'El servidor';
    $('resumenColas').innerHTML =
      `<div class="titulo">${UI.esc(a.nombreModelo)}</div>
       <div class="principal">Utilización: ${pct(a.utilizacion)}</div>
       <p>${ocupado} está ocupado el ${pct(a.utilizacion)} del tiempo; el sistema está vacío el ${pct(a.p0)} del tiempo.</p>`;

    // ---- Medidas de desempeño ----
    let k = kpi('L · Clientes en el sistema', fmt(a.l), 'en promedio', 'principal')
      + kpi('Lq · Clientes en la cola', fmt(a.lq), 'en promedio', 'principal')
      + kpi('W · Tiempo en el sistema', tiempo(a.w, u), equivalencia(a.w, u))
      + kpi('Wq · Tiempo en la cola', tiempo(a.wq, u), equivalencia(a.wq, u))
      + kpi('P₀ · Sistema vacío', pct(a.p0), 'probabilidad de 0 clientes');
    if (a.modelo === 'mms') k += kpi('Probabilidad de esperar', pct(a.probEspera), 'todos los servidores ocupados');
    if (a.modelo === 'mm1n') k += kpi('λ efectiva', fmt(a.lambdaEfectiva, 4), `clientes ${UNIDADES[u].por} que entran`);
    $('kpisColas').innerHTML = k;

    // ---- Interpretación (en palabras, como en las conclusiones de clase) ----
    const li = [];
    li.push(`El promedio de uso ${e.servidores > 1 ? `de las ${e.servidores} cajas o servidores` : 'del servidor'} es del <strong>${pct(a.utilizacion)}</strong>.`);
    li.push(`En promedio hay <strong>${fmt(a.l)}</strong> clientes en el sistema, de los cuales <strong>${fmt(a.lq)}</strong> están esperando en la cola.`);
    li.push(`Un cliente espera en la cola <strong>${tiempo(a.wq, u)}</strong> ${equivalencia(a.wq, u) ? `(${equivalencia(a.wq, u)})` : ''} y permanece <strong>${tiempo(a.w, u)}</strong> en el sistema; la atención dura en promedio ${tiempo(1 / e.mu, u)}.`);
    if (a.modelo === 'mms') {
      li.push(`La probabilidad de que un cliente que llega tenga que esperar (todos los servidores ocupados) es del <strong>${pct(a.probEspera)}</strong>.`);
    } else if (a.modelo === 'mm1n') {
      li.push(`Entran al sistema en promedio <strong>${fmt(a.lambdaEfectiva, 3)}</strong> clientes ${UNIDADES[u].por}: los clientes que ya están dentro no generan nuevas llegadas.`);
    } else {
      li.push(`Un cliente que llega encuentra el servidor ocupado (y debe esperar) con probabilidad <strong>${pct(a.utilizacion)}</strong>.`);
    }
    if (a.utilizacion > 0.9) {
      li.push(`<strong>Atención:</strong> con una utilización mayor al 90 % las colas crecen muy rápido; conviene aumentar la capacidad de servicio.`);
    }
    $('listaInterpretacion').innerHTML = li.map((t) => `<li>${t}</li>`).join('');

    // ---- Distribución Pn ----
    renderDistribucion(a);

    // ---- Costos y comparación ----
    renderCostos(a);
    renderComparacion(a);
  }

  function renderDistribucion(a) {
    const bloque = $('bloqueDistribucion');
    const graf = $('bloqueGrafico');
    if (!a.distribucion) {
      $('tablaDistribucion').innerHTML = '';
      $('notaDistribucion').textContent = 'En el modelo M/G/1 no existe una fórmula sencilla para Pn; solo se conoce P₀ = 1 − ρ.';
      graf.hidden = true;
      Graficos.limpiar('grafPn');
      return;
    }
    bloque.hidden = false;
    const MAX_FILAS = 15;
    const filas = a.distribucion.slice(0, MAX_FILAS);
    $('tablaDistribucion').innerHTML = UI.tabla([
      { campo: 'n', titulo: 'n', num: true },
      { campo: 'pn', titulo: 'P(n)', num: true, formato: (v) => fmt(v, 4) },
      { campo: 'acumulada', titulo: 'Acumulada', num: true, formato: (v) => fmt(v, 4) },
    ], filas);
    $('notaDistribucion').textContent = a.distribucion.length > MAX_FILAS
      ? `Se muestran los primeros ${MAX_FILAS} valores de n.` : '';

    // Gráfico de barras (se omite si no hay Chart.js, por ejemplo sin Internet)
    if (!Graficos.disponible()) { graf.hidden = true; return; }
    graf.hidden = false;
    const grafica = a.distribucion.slice(0, 20);
    const color = getComputedStyle(document.documentElement).getPropertyValue('--col').trim() || '#0e7490';
    Graficos.dibujar('grafPn', {
      type: 'bar',
      data: {
        labels: grafica.map((f) => f.n),
        datasets: [{ label: 'P(n)', data: grafica.map((f) => f.pn), backgroundColor: color, borderRadius: 4 }],
      },
      options: {
        plugins: { legend: { display: false }, title: { display: true, text: 'Probabilidad de n clientes en el sistema' } },
        scales: { y: { beginAtZero: true }, x: { title: { display: true, text: 'n (clientes en el sistema)' } } },
      },
    });
  }

  function renderCostos(a) {
    const bloque = $('bloqueCostos');
    if (!a.costos) { bloque.hidden = true; return; }
    bloque.hidden = false;
    $('kpisCostos').innerHTML =
      kpi('Costo de los servidores', fmt(a.costos.costoServidores), 'Cs · s · h')
      + kpi('Costo de la espera', fmt(a.costos.costoEspera), 'Cw · L · h')
      + kpi('Costo total', fmt(a.costos.costoTotal), 'servidores + espera', 'total');
  }

  function renderComparacion(a) {
    const bloque = $('bloqueComparacion');
    if (!a.comparacion) { bloque.hidden = true; return; }
    bloque.hidden = false;
    const conCostos = a.comparacion.some((f) => f.costoTotal !== null);

    let h = '<div class="table-wrap"><table><thead><tr>'
      + '<th class="num">Servidores</th><th class="num">Utilización</th><th class="num">L</th><th class="num">Lq</th><th class="num">W</th><th class="num">Wq</th>'
      + (conCostos ? '<th class="num">Costo servidores</th><th class="num">Costo espera</th><th class="num">Costo total</th>' : '')
      + '<th></th></tr></thead><tbody>';
    a.comparacion.forEach((f) => {
      const marcas = [f.actual ? '<span class="badge badge-warn">Actual</span>' : '', f.optimo ? '<span class="badge badge-ok">Menor costo</span>' : '']
        .filter(Boolean).join(' ');
      h += `<tr class="${f.optimo ? 'optimo' : ''} ${f.actual ? 'actual' : ''}">`
        + `<td class="num">${f.servidores}</td><td class="num">${pct(f.utilizacion)}</td>`
        + `<td class="num">${fmt(f.l)}</td><td class="num">${fmt(f.lq)}</td>`
        + `<td class="num">${fmt(f.w, 3)}</td><td class="num">${fmt(f.wq, 3)}</td>`
        + (conCostos ? `<td class="num">${fmt(f.costoServidores)}</td><td class="num">${fmt(f.costoEspera)}</td><td class="num">${fmt(f.costoTotal)}</td>` : '')
        + `<td>${marcas}</td></tr>`;
    });
    h += '</tbody></table></div>';
    $('tablaComparacion').innerHTML = h;

    const opt = a.comparacion.find((f) => f.optimo);
    const actual = a.comparacion.find((f) => f.actual);
    let nota = 'Ingresa los costos (Cs y Cw) para ver cuál es el número de servidores más económico.';
    if (opt) {
      nota = `El menor costo total (${fmt(opt.costoTotal)}) se obtiene con ${opt.servidores} servidor${opt.servidores > 1 ? 'es' : ''}.`;
      if (actual && actual.servidores !== opt.servidores) {
        nota += ` Con los ${actual.servidores} actuales el costo es ${fmt(actual.costoTotal)}: la diferencia es ${fmt(actual.costoTotal - opt.costoTotal)}.`;
      } else if (actual) {
        nota += ' Es el número de servidores del escenario actual.';
      }
      nota += ' Más servidores bajan el costo de la espera, pero suben el costo de los servidores: el óptimo está en el equilibrio.';
    }
    $('notaComparacion').textContent = nota;
  }

  // ---------- Escenarios guardados ----------

  async function cargarLista(seleccionarId) {
    const lista = await Api.get('/api/colas');
    const sel = $('selEscenarios');
    sel.innerHTML = '<option value="">— Nuevo escenario (sin guardar) —</option>'
      + lista.map((d) => `<option value="${d.id}">${UI.esc(d.nombre)}</option>`).join('');
    sel.value = seleccionarId ? String(seleccionarId) : '';
    return lista;
  }

  async function cargar(id) {
    estado = desdeApi(await Api.get(`/api/colas/${id}`));
    pintarFormulario();
    calcular();
  }

  function nuevo() {
    estado = nuevoEstado();
    $('selEscenarios').value = '';
    pintarFormulario();
    limpiar('Ingresa λ y μ para ver los resultados, o carga un caso de práctica.');
  }

  async function guardar() {
    if (!estado.nombre.trim()) {
      UI.toast('Escribe un nombre para el escenario.', 'error');
      $('qNombre').focus();
      return;
    }
    try {
      const payload = aPayload(false);
      if (estado.id) {
        await Api.put(`/api/colas/${estado.id}`, payload);
        UI.toast('Escenario actualizado.', 'ok');
      } else {
        const r = await Api.post('/api/colas', payload);
        estado.id = r.id;
        UI.toast('Escenario guardado.', 'ok');
      }
      await cargarLista(estado.id);
    } catch (err) {
      UI.toast(err.message, 'error', 6000);
    }
  }

  async function eliminar() {
    if (!estado.id) {
      UI.toast('Este escenario todavía no está guardado.', 'error');
      return;
    }
    if (!window.confirm(`¿Eliminar el escenario "${estado.nombre}"? Esta acción no se puede deshacer.`)) return;
    try {
      await Api.delete(`/api/colas/${estado.id}`);
      UI.toast('Escenario eliminado.', 'ok');
      const lista = await cargarLista();
      if (lista.length) { $('selEscenarios').value = String(lista[0].id); await cargar(lista[0].id); } else nuevo();
    } catch (err) {
      UI.toast(err.message, 'error', 6000);
    }
  }

  function imprimir() {
    $('infoImpresion').textContent =
      `Informe: ${estado.nombre || 'Sin título'} · ${$('qModelo').selectedOptions[0].textContent} · ${new Date().toLocaleDateString('es-PE')}`;
    window.print();
  }

  // Casos de práctica: no necesitan la base de datos
  async function cargarEjemplos() {
    try {
      ejemplos = await Api.get('/api/colas/ejemplos');
      $('selEjemplos').innerHTML = '<option value="">— Cargar un ejemplo —</option>'
        + ejemplos.map((e, i) => `<option value="${i}">${UI.esc(e.nombre)}</option>`).join('');
    } catch (_) { /* sin ejemplos: el resto funciona igual */ }
  }

  function usarEjemplo(valor) {
    if (valor === '') return;
    const e = ejemplos[Number(valor)];
    if (!e) return;
    estado = desdeApi(e);
    $('selEscenarios').value = '';
    $('selEjemplos').value = '';
    pintarFormulario();
    calcular();
    UI.toast('Ejemplo cargado. Pulsa Guardar si quieres conservarlo.', 'ok');
  }

  // ---------- Arranque ----------

  async function iniciar() {
    document.addEventListener('input', alEscribir);
    $('btnNuevo').addEventListener('click', nuevo);
    $('btnGuardar').addEventListener('click', guardar);
    $('btnEliminar').addEventListener('click', eliminar);
    $('btnImprimir').addEventListener('click', imprimir);
    $('selEjemplos').addEventListener('change', (e) => usarEjemplo(e.target.value));
    $('selEscenarios').addEventListener('change', async (e) => {
      if (!e.target.value) { nuevo(); return; }
      try { await cargar(e.target.value); } catch (err) { UI.toast(err.message, 'error', 6000); }
    });

    pintarFormulario();
    cargarEjemplos();
    try {
      const lista = await cargarLista();
      if (lista.length) { $('selEscenarios').value = String(lista[0].id); await cargar(lista[0].id); return; }
    } catch (err) {
      UI.toast(`No se pudo leer la base de datos: ${err.message}`, 'error', 6000);
    }
    nuevo();
  }

  return { iniciar };
})();
