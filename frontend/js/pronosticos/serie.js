// =====================================================
// serie.js (frontend) - pestaña "Serie de tiempo" del módulo Pronósticos
// Editor de los datos históricos, cálculo automático y resultados.
// =====================================================
const Serie = (() => {
  const $ = (id) => document.getElementById(id);

  // Ayuda y campos propios de cada método
  const METODOS = {
    promedio_movil: {
      campos: ['k'],
      ayuda: '<strong>Promedios móviles simples:</strong> el pronóstico del siguiente periodo es el promedio de las últimas <strong>k</strong> observaciones. Un k grande suaviza más; un k pequeño sigue de cerca los cambios recientes. Sirve para series estables, sin tendencia ni estacionalidad.',
    },
    promedio_movil_ponderado: {
      campos: ['pesos'],
      ayuda: '<strong>Promedios móviles ponderados:</strong> igual que el anterior, pero cada observación recibe un peso. Normalmente el dato más reciente lleva el mayor peso. El primer peso corresponde al dato más antiguo del grupo.',
    },
    suavizacion_exponencial: {
      campos: ['alfa'],
      ayuda: '<strong>Suavización exponencial:</strong> F(t+1) = α·Y(t) + (1 − α)·F(t). Un α pequeño reacciona poco a las variaciones aleatorias; un α grande se ajusta más rápido a los cambios. Se elige el α que minimiza el error.',
    },
    tendencia: {
      campos: [],
      ayuda: '<strong>Proyección de la tendencia:</strong> ajusta la recta Y = a + b·t por mínimos cuadrados y la prolonga hacia el futuro. Es el método adecuado cuando la serie crece o decrece de forma sostenida.',
    },
    semipromedios: {
      campos: [],
      ayuda: '<strong>Semipromedios:</strong> divide la serie en dos mitades y calcula el promedio de cada una. Yc = a + b·x, con <strong>a</strong> = segundo semipromedio y <strong>b</strong> = diferencia de los semipromedios dividida entre el número de observaciones de cada grupo. Con un número impar de datos, el del centro se reparte entre las dos mitades.',
    },
    estacional: {
      campos: ['estacion'],
      ayuda: '<strong>Estacional:</strong> calcula un índice para cada estación con el método de razón al promedio móvil centrado, desestacionaliza la serie, ajusta la tendencia sobre los datos desestacionalizados y vuelve a aplicar el índice. Indica cuántos periodos tiene una estación (4 trimestres, 12 meses...).',
    },
  };

  let estado = nuevoEstado();
  let temporizador = null;
  let secuencia = 0;

  function nuevoEstado() {
    return {
      id: null, nombre: '', descripcion: '', variable: 'Valor',
      metodo: 'tendencia', k: '3', pesos: '1, 2, 3', alfa: 0.2, longitudEstacion: '4',
      periodosFuturos: 1,
      observaciones: [
        { etiqueta: '1', valor: '' }, { etiqueta: '2', valor: '' },
        { etiqueta: '3', valor: '' }, { etiqueta: '4', valor: '' },
      ],
    };
  }

  const texto = (v) => (v === null || v === undefined ? '' : String(v));
  const fmt = (v, d = 2) => (v === null || v === undefined ? '—' : UI.num(v, d));

  // ---------- Editor de datos ----------

  function dibujar() {
    let h = '<div class="tabla-datos table-wrap"><table class="editor"><thead><tr>'
      + '<th>t</th><th>Periodo</th><th class="num">Valor</th><th class="no-print"></th></tr></thead><tbody>';
    estado.observaciones.forEach((o, i) => {
      h += `<tr>
        <td class="per">${i + 1}</td>
        <td><input type="text" maxlength="50" data-k="etiqueta" data-i="${i}" value="${UI.esc(o.etiqueta)}" aria-label="Etiqueta del periodo ${i + 1}"></td>
        <td><input type="number" step="any" data-k="valor" data-i="${i}" value="${UI.esc(o.valor)}" aria-label="Valor del periodo ${i + 1}"></td>
        <td class="no-print"><button type="button" class="btn-x" data-accion="del-obs" data-i="${i}" title="Quitar periodo" ${estado.observaciones.length <= 2 ? 'disabled' : ''}>×</button></td>
      </tr>`;
    });
    h += '</tbody></table></div>';
    $('tablaDatos').innerHTML = h;
  }

  function pintarFormulario() {
    document.querySelectorAll('[data-s]').forEach((el) => {
      const k = el.dataset.s;
      el.value = k === 'pesos' ? texto(estado.pesos) : texto(estado[k]);
    });
    $('sAlfaTexto').textContent = Number(estado.alfa).toFixed(2);
    ajustarCampos();
    dibujar();
  }

  function ajustarCampos() {
    const m = METODOS[estado.metodo] || METODOS.tendencia;
    $('ayudaMetodo').innerHTML = m.ayuda;
    document.querySelectorAll('#vistaSerie [data-campo]').forEach((el) => {
      el.hidden = !m.campos.includes(el.dataset.campo);
    });
  }

  function alEscribir(ev) {
    const t = ev.target;
    if (t.dataset.s !== undefined) {
      estado[t.dataset.s] = t.dataset.s === 'alfa' ? Number(t.value) : t.value;
      if (t.dataset.s === 'alfa') $('sAlfaTexto').textContent = Number(t.value).toFixed(2);
      if (t.dataset.s === 'metodo') ajustarCampos();
      programarCalculo();
      return;
    }
    if (t.dataset.k && t.closest('#tablaDatos')) {
      estado.observaciones[Number(t.dataset.i)][t.dataset.k] = t.value;
      programarCalculo();
    }
  }

  function alPulsar(accion, boton) {
    if (accion === 'add-obs') {
      estado.observaciones.push({ etiqueta: String(estado.observaciones.length + 1), valor: '' });
    } else if (accion === 'del-obs') {
      if (estado.observaciones.length > 2) estado.observaciones.splice(Number(boton.dataset.i), 1);
    } else if (accion === 'limpiar-obs') {
      estado.observaciones = estado.observaciones.map((o) => ({ ...o, valor: '' }));
    } else if (accion === 'pegar') {
      pegarDatos();
      return;
    } else {
      return;
    }
    dibujar();
    programarCalculo();
  }

  // Admite "valor" por línea o "etiqueta, valor" (también separado por tabulador o punto y coma)
  function pegarDatos() {
    const bruto = $('sPegar').value.trim();
    if (!bruto) { UI.toast('Pega primero los datos en el recuadro.', 'error'); return; }
    const filas = bruto.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const nuevas = [];
    filas.forEach((linea, i) => {
      const partes = linea.split(/[\t;,]/).map((p) => p.trim()).filter((p) => p !== '');
      if (partes.length === 0) return;
      const ultima = partes[partes.length - 1].replace(/\s/g, '');
      const valor = Number(ultima);
      if (!Number.isFinite(valor)) return;
      const etiqueta = partes.length > 1 ? partes.slice(0, -1).join(' ') : String(nuevas.length + 1);
      nuevas.push({ etiqueta: etiqueta.slice(0, 50), valor: String(valor) });
    });
    if (nuevas.length < 2) { UI.toast('No se reconocieron al menos dos valores numéricos.', 'error', 5000); return; }
    estado.observaciones = nuevas;
    $('sPegar').value = '';
    dibujar();
    programarCalculo();
    UI.toast(`${nuevas.length} periodos cargados.`, 'ok');
  }

  // ---------- Datos enviados al servidor ----------

  function listaPesos() {
    return String(estado.pesos || '').split(/[,;\s]+/).map((p) => p.trim()).filter(Boolean).map(Number);
  }

  function aPayload(paraCalculo) {
    const observaciones = estado.observaciones.map((o, i) => {
      if (o.valor === '' || o.valor === null) throw new Error(`Falta el valor del periodo ${i + 1}.`);
      const v = Number(o.valor);
      if (!Number.isFinite(v)) throw new Error(`El valor del periodo ${i + 1} no es un número válido.`);
      return { etiqueta: String(o.etiqueta || i + 1).trim() || String(i + 1), valor: v };
    });
    const p = {
      tipo: 'serie',
      nombre: estado.nombre.trim() || (paraCalculo ? 'Sin título' : ''),
      descripcion: estado.descripcion.trim() || null,
      variable: estado.variable.trim() || 'Valor',
      metodo: estado.metodo,
      periodosFuturos: Number(estado.periodosFuturos) || 1,
      observaciones,
    };
    const campos = (METODOS[estado.metodo] || {}).campos || [];
    if (campos.includes('k')) p.k = Number(estado.k);
    if (campos.includes('pesos')) {
      const pesos = listaPesos();
      if (!pesos.length || pesos.some((x) => !Number.isFinite(x))) throw new Error('Escribe los pesos separados por comas, por ejemplo: 1, 2, 3.');
      p.pesos = pesos;
    }
    if (campos.includes('alfa')) p.alfa = Number(estado.alfa);
    if (campos.includes('estacion')) p.longitudEstacion = Number(estado.longitudEstacion);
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
      const r = await Api.post('/api/pronosticos/calcular', payload);
      if (mia !== secuencia) return;
      render(r, payload);
      compararMetodos(payload, mia);
    } catch (err) {
      if (mia !== secuencia) return;
      limpiar(err.message);
    }
  }

  async function compararMetodos(payload, mia) {
    try {
      const c = await Api.post('/api/pronosticos/comparar', {
        observaciones: payload.observaciones,
        alfa: payload.alfa,
        longitudEstacion: payload.longitudEstacion,
      });
      if (mia !== secuencia) return;
      renderComparacion(c, payload.metodo);
    } catch (_) {
      $('bloqueComparacion').hidden = true;
    }
  }

  function limpiar(mensaje) {
    $('resultadosSerie').hidden = true;
    $('mensajeSerie').innerHTML = `<div class="alert alert-warn">${UI.esc(mensaje)}</div>`;
    Graficos.limpiar('grafSerie');
  }

  function kpi(etiqueta, valor, detalle = '', clase = '') {
    return `<div class="kpi ${clase}"><div class="etq">${etiqueta}</div><div class="val">${valor}</div><div class="det">${detalle || '&nbsp;'}</div></div>`;
  }

  // ---------- Resultados ----------

  function render(r, payload) {
    $('mensajeSerie').innerHTML = '';
    $('resultadosSerie').hidden = false;
    const variable = payload.variable;

    // Resumen: el pronóstico del siguiente periodo
    const p0 = r.pronosticos[0];
    const extra = r.pronosticos.length > 1
      ? ` Se muestran ${r.pronosticos.length} periodos pronosticados en la tabla y el gráfico.`
      : '';
    $('resumenSerie').innerHTML =
      `<div class="titulo">${UI.esc(r.nombreMetodo)}</div>
       <div class="principal">${UI.esc(variable)} del siguiente periodo: ${fmt(p0.valor, 2)}</div>
       <p>${r.detalle && r.detalle.ecuacion ? `<span class="ecuacion">${UI.esc(r.detalle.ecuacion)}</span>.` : ''}${extra}</p>`;

    // Medidas de error
    const m = r.medidas;
    $('kpisSerie').innerHTML = m
      ? kpi('MAD · Error medio absoluto', fmt(m.mad), `sobre ${m.n} pronósticos`, 'principal')
        + kpi('MSE · Error medio cuadrático', fmt(m.mse), 'penaliza los errores grandes')
        + kpi('RMSE · Raíz del MSE', fmt(m.rmse), 'en las unidades de la serie')
        + kpi('MAPE · Error porcentual', m.mape === null ? '—' : `${fmt(m.mape)} %`, 'error relativo medio')
        + kpi('ME · Error medio', fmt(m.me), m.me > 0 ? 'el método se queda corto' : m.me < 0 ? 'el método se pasa' : 'sin sesgo')
      : '<div class="alert alert-warn">Todavía no hay pronósticos sobre datos históricos para medir el error.</div>';

    renderTabla(r, variable);
    renderDetalle(r);
    renderGrafico(r, variable);
  }

  function renderTabla(r, variable) {
    let h = '<div class="table-wrap"><table><thead><tr>'
      + '<th>t</th><th>Periodo</th><th class="num">' + UI.esc(variable) + '</th><th class="num">Pronóstico</th>'
      + '<th class="num">Error</th><th class="num">|Error|</th><th class="num">Error²</th><th class="num">% Error</th>'
      + '</tr></thead><tbody>';
    r.filas.forEach((f) => {
      h += `<tr><td>${f.t}</td><td>${UI.esc(f.etiqueta)}</td><td class="num">${fmt(f.real)}</td>`
        + `<td class="num">${fmt(f.pronostico)}</td><td class="num">${fmt(f.error)}</td>`
        + `<td class="num">${fmt(f.errorAbs)}</td><td class="num">${fmt(f.errorCuad)}</td>`
        + `<td class="num">${f.errorPct === null ? '—' : fmt(f.errorPct) + ' %'}</td></tr>`;
    });
    r.pronosticos.forEach((p) => {
      h += `<tr class="futuro"><td>${p.t}</td><td>${UI.esc(p.etiqueta)}</td><td class="num">—</td>`
        + `<td class="num">${fmt(p.valor)}</td><td class="num">—</td><td class="num">—</td><td class="num">—</td><td class="num">—</td></tr>`;
    });
    h += '</tbody></table></div>';
    $('tablaResultados').innerHTML = h;
  }

  // Explicación del cálculo, distinta en cada método
  function renderDetalle(r) {
    const d = r.detalle;
    const bloque = $('bloqueDetalle');
    if (!d || (d.tipo !== 'semipromedios' && d.tipo !== 'estacional' && d.tipo !== 'tendencia')) {
      bloque.hidden = true;
      return;
    }
    bloque.hidden = false;

    if (d.tipo === 'tendencia') {
      $('tituloDetalle').textContent = 'Cálculo de la recta de tendencia';
      const s = d.sumas;
      $('detalleMetodo').innerHTML =
        `<ul class="pasos">
          <li>n = <strong>${s.n}</strong> · Σx = <strong>${fmt(s.sumaX, 0)}</strong> · Σy = <strong>${fmt(s.sumaY)}</strong> · Σxy = <strong>${fmt(s.sumaXY)}</strong> · Σx² = <strong>${fmt(s.sumaX2, 0)}</strong></li>
          <li>b = (n·Σxy − Σx·Σy) / (n·Σx² − (Σx)²) = <strong>${fmt(d.b, 4)}</strong></li>
          <li>a = (Σy − b·Σx) / n = <strong>${fmt(d.a, 4)}</strong></li>
          <li>Recta ajustada: <strong>${UI.esc(d.ecuacion)}</strong> · R² = <strong>${fmt(d.r2, 4)}</strong></li>
        </ul>`;
      return;
    }

    if (d.tipo === 'semipromedios') {
      $('tituloDetalle').textContent = `Cálculo por semipromedios (datos ${d.datos})`;
      $('detalleMetodo').innerHTML =
        `<ul class="pasos">
          <li>Cada mitad tiene <strong>${fmt(d.tamanoGrupo, 1)}</strong> observaciones${d.mitadCentral !== null ? `; la observación central se reparte entre ambas (<strong>${fmt(d.mitadCentral)}</strong> a cada lado)` : ''}.</li>
          <li>Primer semipromedio = <strong>${fmt(d.semi1)}</strong> · Segundo semipromedio = <strong>${fmt(d.semi2)}</strong></li>
          <li>a = segundo semipromedio = <strong>${fmt(d.a)}</strong></li>
          <li>b = (${fmt(d.semi2)} − ${fmt(d.semi1)}) / ${fmt(d.tamanoGrupo, 1)} = <strong>${fmt(d.b)}</strong></li>
          <li>Ecuación: <strong>${UI.esc(d.ecuacion)}</strong>, con x = 0 en el periodo <strong>${UI.esc(d.origen)}</strong>.</li>
        </ul>`;
      return;
    }

    // Estacional
    $('tituloDetalle').textContent = 'Índices estacionales y desestacionalización';
    const indices = d.indices.map((v, i) =>
      `<tr><td>Estación ${i + 1}</td><td class="num">${fmt(v, 4)}</td><td>${v > 1 ? 'por encima del promedio' : v < 1 ? 'por debajo del promedio' : 'igual al promedio'}</td></tr>`).join('');
    let tabla = '<div class="table-wrap"><table><thead><tr><th>t</th><th>Periodo</th><th>Estación</th>'
      + '<th class="num">Real</th><th class="num">Promedio móvil centrado</th><th class="num">Estacional-irregular</th>'
      + '<th class="num">Índice</th><th class="num">Desestacionalizado</th></tr></thead><tbody>';
    d.tabla.forEach((f) => {
      tabla += `<tr><td>${f.t}</td><td>${UI.esc(f.etiqueta)}</td><td>${f.estacion}</td>`
        + `<td class="num">${fmt(f.real)}</td><td class="num">${fmt(f.promedioMovilCentrado, 4)}</td>`
        + `<td class="num">${fmt(f.estacionalIrregular, 4)}</td><td class="num">${fmt(f.indice, 4)}</td>`
        + `<td class="num">${fmt(f.desestacionalizado, 4)}</td></tr>`;
    });
    tabla += '</tbody></table></div>';
    $('detalleMetodo').innerHTML =
      `<p class="ayuda">Los índices se obtienen promediando los valores estacional-irregulares de cada estación; después se ajustan para que su promedio sea 1.00.</p>
       <div class="table-wrap"><table><thead><tr><th>Estación</th><th class="num">Índice</th><th>Interpretación</th></tr></thead><tbody>${indices}</tbody></table></div>
       <p class="ayuda" style="margin-top:14px">Tendencia sobre los datos desestacionalizados: <strong>${UI.esc(d.ecuacion)}</strong> · R² = ${fmt(d.r2, 4)}. El pronóstico final es la tendencia multiplicada por el índice de su estación.</p>
       ${tabla}`;
  }

  function renderGrafico(r, variable) {
    const tarjeta = $('grafSerie').closest('.card');
    if (!Graficos.disponible()) { tarjeta.hidden = true; return; }
    tarjeta.hidden = false;
    const etiquetas = r.filas.map((f) => f.etiqueta).concat(r.pronosticos.map((p) => p.etiqueta));
    const reales = r.filas.map((f) => f.real).concat(r.pronosticos.map(() => null));
    const pron = r.filas.map((f) => f.pronostico).concat(r.pronosticos.map((p) => p.valor));
    const color = getComputedStyle(document.documentElement).getPropertyValue('--pro').trim() || '#be185d';
    Graficos.dibujar('grafSerie', {
      type: 'line',
      data: {
        labels: etiquetas,
        datasets: [
          { label: variable, data: reales, borderColor: '#1b2433', backgroundColor: '#1b2433', tension: 0.15, spanGaps: false },
          { label: 'Pronóstico', data: pron, borderColor: color, backgroundColor: color, borderDash: [6, 4], tension: 0.15, spanGaps: true },
        ],
      },
      options: { plugins: { legend: { position: 'bottom' } }, scales: { y: { beginAtZero: false } } },
    });
  }

  function renderComparacion(c, metodoActual) {
    const bloque = $('bloqueComparacion');
    if (!c.metodos || !c.metodos.length) { bloque.hidden = true; return; }
    bloque.hidden = false;
    let h = '<div class="table-wrap"><table><thead><tr><th>Método</th><th class="num">MAD</th><th class="num">MSE</th>'
      + '<th class="num">MAPE</th><th class="num">ME</th><th class="num">Siguiente periodo</th><th></th></tr></thead><tbody>';
    c.metodos.forEach((m) => {
      const marcas = [m.mejor ? '<span class="badge badge-ok">Menor error</span>' : '',
        m.metodo === metodoActual ? '<span class="badge badge-warn">Actual</span>' : ''].filter(Boolean).join(' ');
      h += `<tr class="${m.mejor ? 'mejor' : ''}"><td>${UI.esc(m.nombreMetodo)}</td>`
        + `<td class="num">${fmt(m.mad)}</td><td class="num">${fmt(m.mse)}</td>`
        + `<td class="num">${m.mape === null ? '—' : fmt(m.mape) + ' %'}</td><td class="num">${fmt(m.me)}</td>`
        + `<td class="num">${fmt(m.siguiente)}</td><td>${marcas}</td></tr>`;
    });
    h += '</tbody></table></div>';
    $('tablaComparacion').innerHTML = h;
    const mejor = c.metodos.find((m) => m.mejor);
    let nota = mejor ? `Sobre estos datos, el menor error medio absoluto lo da: ${mejor.nombreMetodo}.` : '';
    if (c.mejorAlfa) nota += ` Para la suavización exponencial, el α que minimiza el MSE es ${c.mejorAlfa.alfa.toFixed(2)}.`;
    nota += ' La comparación usa los parámetros por defecto de cada método; ajusta los tuyos arriba.';
    $('notaComparacion').textContent = nota;
  }

  // ---------- Interfaz con el resto del módulo ----------

  function cargar(d) {
    estado = {
      id: d.id ?? null,
      nombre: d.nombre || '',
      descripcion: d.descripcion || '',
      variable: d.variable || 'Valor',
      metodo: d.metodo || 'tendencia',
      k: texto(d.k) || '3',
      pesos: Array.isArray(d.pesos) && d.pesos.length ? d.pesos.join(', ') : '1, 2, 3',
      alfa: d.alfa === null || d.alfa === undefined ? 0.2 : Number(d.alfa),
      longitudEstacion: texto(d.longitudEstacion) || '4',
      periodosFuturos: d.periodosFuturos || 1,
      observaciones: (d.observaciones || []).map((o, i) => ({
        etiqueta: texto(o.etiqueta) || String(i + 1),
        valor: texto(o.valor),
      })),
    };
    if (estado.observaciones.length < 2) estado.observaciones = nuevoEstado().observaciones;
    pintarFormulario();
    calcular();
  }

  function nuevo() {
    estado = nuevoEstado();
    pintarFormulario();
    limpiar('Completa los datos históricos para ver el pronóstico.');
    $('bloqueComparacion').hidden = true;
  }

  function iniciar() {
    $('vistaSerie').addEventListener('input', alEscribir);
    $('vistaSerie').addEventListener('change', alEscribir);
    $('vistaSerie').addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-accion]');
      if (b) alPulsar(b.dataset.accion, b);
    });
    pintarFormulario();
  }

  return {
    iniciar, cargar, nuevo, calcular,
    payload: () => aPayload(false),
    estado: () => estado,
    fijarId: (id) => { estado.id = id; },
    titulo: () => estado.nombre,
  };
})();
