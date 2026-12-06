// =====================================================
// regresion.js (frontend) - pestaña "Regresión" del módulo Pronósticos
// Editor de los datos, estimación por mínimos cuadrados y resultados.
// =====================================================
const Regresion = (() => {
  const $ = (id) => document.getElementById(id);

  let estado = nuevoEstado();
  let temporizador = null;
  let secuencia = 0;

  function nuevoEstado() {
    return {
      id: null, nombre: '', descripcion: '', dependiente: 'Y',
      variables: ['X1'],
      filas: [
        { y: '', x: [''] }, { y: '', x: [''] }, { y: '', x: [''] },
        { y: '', x: [''] }, { y: '', x: [''] },
      ],
      predicciones: [],
    };
  }

  const texto = (v) => (v === null || v === undefined ? '' : String(v));
  const fmt = (v, d = 4) => (v === null || v === undefined ? '—' : UI.num(v, d));

  // ---------- Editor ----------

  function dibujar() {
    const k = estado.variables.length;
    let h = '<div class="tabla-datos table-wrap"><table class="editor"><thead><tr><th>#</th>'
      + `<th class="num">${UI.esc(estado.dependiente || 'Y')}</th>`;
    estado.variables.forEach((v, j) => {
      h += `<th><div style="display:flex;gap:4px;align-items:center">
        <input type="text" maxlength="50" data-k="var" data-j="${j}" value="${UI.esc(v)}" aria-label="Nombre de la variable ${j + 1}">
        <button type="button" class="btn-x no-print" data-accion="del-var" data-j="${j}" title="Quitar variable" ${k <= 1 ? 'disabled' : ''}>×</button>
      </div></th>`;
    });
    h += '<th class="no-print"></th></tr></thead><tbody>';
    estado.filas.forEach((f, i) => {
      h += `<tr><td class="per">${i + 1}</td>
        <td><input type="number" step="any" data-k="y" data-i="${i}" value="${UI.esc(f.y)}" aria-label="Y de la observación ${i + 1}"></td>`;
      for (let j = 0; j < k; j++) {
        h += `<td><input type="number" step="any" data-k="x" data-i="${i}" data-j="${j}" value="${UI.esc(f.x[j] ?? '')}" aria-label="${UI.esc(estado.variables[j])} de la observación ${i + 1}"></td>`;
      }
      h += `<td class="no-print"><button type="button" class="btn-x" data-accion="del-fila" data-i="${i}" title="Quitar observación" ${estado.filas.length <= 3 ? 'disabled' : ''}>×</button></td></tr>`;
    });
    h += '</tbody></table></div>';
    $('tablaRegresion').innerHTML = h;
    dibujarPredicciones();
  }

  function dibujarPredicciones() {
    const k = estado.variables.length;
    if (!estado.predicciones.length) {
      $('tablaPredicciones').innerHTML = '<p class="ayuda">Sin predicciones. Pulsa «+ Predicción» para añadir valores de las X.</p>';
      return;
    }
    let h = '<div class="table-wrap"><table class="editor"><thead><tr><th>#</th>';
    estado.variables.forEach((v) => { h += `<th class="num">${UI.esc(v)}</th>`; });
    h += '<th class="no-print"></th></tr></thead><tbody>';
    estado.predicciones.forEach((p, i) => {
      h += `<tr><td class="per">${i + 1}</td>`;
      for (let j = 0; j < k; j++) {
        h += `<td><input type="number" step="any" data-k="pred" data-i="${i}" data-j="${j}" value="${UI.esc(p[j] ?? '')}" aria-label="${UI.esc(estado.variables[j])} de la predicción ${i + 1}"></td>`;
      }
      h += `<td class="no-print"><button type="button" class="btn-x" data-accion="del-pred" data-i="${i}" title="Quitar predicción">×</button></td></tr>`;
    });
    h += '</tbody></table></div>';
    $('tablaPredicciones').innerHTML = h;
  }

  function pintarFormulario() {
    document.querySelectorAll('[data-r]').forEach((el) => { el.value = texto(estado[el.dataset.r]); });
    dibujar();
  }

  function alEscribir(ev) {
    const t = ev.target;
    if (t.dataset.r !== undefined) {
      estado[t.dataset.r] = t.value;
      if (t.dataset.r === 'dependiente') dibujar();
      programarCalculo();
      return;
    }
    const k = t.dataset.k;
    if (!k) return;
    const i = Number(t.dataset.i);
    const j = Number(t.dataset.j);
    if (k === 'var') { estado.variables[j] = t.value; }
    else if (k === 'y') { estado.filas[i].y = t.value; }
    else if (k === 'x') { estado.filas[i].x[j] = t.value; }
    else if (k === 'pred') { estado.predicciones[i][j] = t.value; }
    else return;
    programarCalculo();
  }

  function alPulsar(accion, boton) {
    const k = estado.variables.length;
    if (accion === 'add-fila') {
      estado.filas.push({ y: '', x: Array.from({ length: k }, () => '') });
    } else if (accion === 'del-fila') {
      if (estado.filas.length > 3) estado.filas.splice(Number(boton.dataset.i), 1);
    } else if (accion === 'add-var') {
      estado.variables.push(`X${k + 1}`);
      estado.filas.forEach((f) => f.x.push(''));
      estado.predicciones.forEach((p) => p.push(''));
    } else if (accion === 'del-var') {
      if (k > 1) {
        const j = Number(boton.dataset.j);
        estado.variables.splice(j, 1);
        estado.filas.forEach((f) => f.x.splice(j, 1));
        estado.predicciones.forEach((p) => p.splice(j, 1));
      }
    } else if (accion === 'add-pred') {
      estado.predicciones.push(Array.from({ length: k }, () => ''));
    } else if (accion === 'del-pred') {
      estado.predicciones.splice(Number(boton.dataset.i), 1);
    } else {
      return;
    }
    dibujar();
    programarCalculo();
  }

  // ---------- Datos enviados al servidor ----------

  function aPayload(paraCalculo) {
    const numero = (v, donde) => {
      if (v === '' || v === null || v === undefined) throw new Error(`Falta ${donde}.`);
      const n = Number(v);
      if (!Number.isFinite(n)) throw new Error(`${donde} no es un número válido.`);
      return n;
    };
    const variables = estado.variables.map((v, j) => String(v || `X${j + 1}`).trim() || `X${j + 1}`);
    const filas = estado.filas.map((f, i) => ({
      y: numero(f.y, `el valor de Y en la observación ${i + 1}`),
      x: variables.map((v, j) => numero(f.x[j], `el valor de ${v} en la observación ${i + 1}`)),
    }));
    // Las predicciones incompletas simplemente se omiten
    const predicciones = estado.predicciones
      .filter((p) => p.every((v) => v !== '' && v !== null && Number.isFinite(Number(v))))
      .map((p) => p.map(Number));
    return {
      tipo: 'regresion',
      nombre: estado.nombre.trim() || (paraCalculo ? 'Sin título' : ''),
      descripcion: estado.descripcion.trim() || null,
      dependiente: estado.dependiente.trim() || 'Y',
      variables,
      filas,
      predicciones,
    };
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
      const r = await Api.post('/api/pronosticos/regresion', payload);
      if (mia !== secuencia) return;
      render(r);
    } catch (err) {
      if (mia !== secuencia) return;
      limpiar(err.message);
    }
  }

  function limpiar(mensaje) {
    $('resultadosRegresion').hidden = true;
    $('mensajeRegresion').innerHTML = `<div class="alert alert-warn">${UI.esc(mensaje)}</div>`;
    Graficos.limpiar('grafRegresion');
    Graficos.limpiar('grafResiduos');
  }

  function kpi(etiqueta, valor, detalle = '', clase = '') {
    return `<div class="kpi ${clase}"><div class="etq">${etiqueta}</div><div class="val">${valor}</div><div class="det">${detalle || '&nbsp;'}</div></div>`;
  }

  // ---------- Resultados ----------

  function render(r) {
    $('mensajeRegresion').innerHTML = '';
    $('resultadosRegresion').hidden = false;

    const calidad = r.r2 >= 0.9 ? 'El modelo explica casi toda la variación de Y.'
      : r.r2 >= 0.7 ? 'El modelo explica buena parte de la variación de Y.'
        : r.r2 >= 0.4 ? 'El modelo explica una parte moderada de la variación de Y.'
          : 'El modelo explica poco de la variación de Y; probablemente faltan variables.';
    $('resumenRegresion').innerHTML =
      `<div class="titulo">${r.k === 1 ? 'Regresión lineal simple' : 'Regresión lineal múltiple'} · ${r.n} observaciones</div>
       <div class="principal ecuacion">${UI.esc(r.ecuacion)}</div>
       <p>R² = ${fmt(r.r2, 4)}: ${UI.esc(calidad)}</p>`;

    $('kpisRegresion').innerHTML =
      kpi('R² · Determinación', fmt(r.r2, 4), `${UI.num(r.r2 * 100, 1)} % de la variación explicada`, 'principal')
      + kpi('R² ajustado', fmt(r.r2Ajustado, 4), 'penaliza las variables de más')
      + (r.correlacion !== null ? kpi('r · Correlación', fmt(r.correlacion, 4), r.correlacion > 0 ? 'relación directa' : 'relación inversa') : '')
      + kpi('Error estándar', fmt(r.errorEstandar, 4), 'desviación típica de los residuos')
      + kpi('Grados de libertad', String(r.gradosLibertad), `n − k − 1 = ${r.n} − ${r.k} − 1`);

    // Coeficientes
    let h = '<div class="table-wrap"><table><thead><tr><th>Término</th><th class="num">Coeficiente</th>'
      + '<th class="num">Error estándar</th><th class="num">t</th><th class="num">Valor p</th><th>¿Significativo al 5 %?</th>'
      + '</tr></thead><tbody>';
    r.coeficientes.forEach((c) => {
      const badge = c.significativo === null ? '—'
        : c.significativo ? '<span class="badge badge-si">Sí</span>' : '<span class="badge badge-no">No</span>';
      h += `<tr><td>${UI.esc(c.nombre)}</td><td class="num">${fmt(c.valor)}</td>`
        + `<td class="num">${fmt(c.errorEstandar)}</td><td class="num">${fmt(c.t, 3)}</td>`
        + `<td class="num">${c.pValor === null ? '—' : (c.pValor < 0.0001 ? '&lt; 0.0001' : fmt(c.pValor, 4))}</td><td>${badge}</td></tr>`;
    });
    h += '</tbody></table></div>';
    $('tablaCoeficientes').innerHTML = h;

    // Prueba F y suma de cuadrados
    const p = r.prueba;
    $('bloqueF').innerHTML =
      `<div class="table-wrap"><table><thead><tr><th>Fuente de variación</th><th class="num">Suma de cuadrados</th><th class="num">Grados de libertad</th></tr></thead><tbody>
        <tr><td>Regresión (explicada)</td><td class="num">${fmt(r.sumaCuadrados.regresion, 3)}</td><td class="num">${r.k}</td></tr>
        <tr><td>Error (no explicada)</td><td class="num">${fmt(r.sumaCuadrados.error, 3)}</td><td class="num">${r.gradosLibertad}</td></tr>
        <tr><td>Total</td><td class="num">${fmt(r.sumaCuadrados.total, 3)}</td><td class="num">${r.n - 1}</td></tr>
       </tbody></table></div>
       <p class="ayuda" style="margin-top:12px">F = ${fmt(p.f, 4)} con ${p.glNumerador} y ${p.glDenominador} grados de libertad · valor p = ${p.pValor === null ? '—' : (p.pValor < 0.0001 ? '< 0.0001' : fmt(p.pValor, 4))}.
       ${p.significativa === null ? '' : p.significativa
        ? 'Se rechaza H₀: al menos una variable explica Y, el modelo es significativo en conjunto.'
        : 'No se rechaza H₀: con estos datos el modelo no resulta significativo en conjunto.'}</p>`;

    // Predicciones
    const bloquePred = $('bloqueResultadoPred');
    if (r.predicciones && r.predicciones.length) {
      bloquePred.hidden = false;
      let t = '<div class="table-wrap"><table><thead><tr><th>#</th>';
      r.variables.forEach((v) => { t += `<th class="num">${UI.esc(v)}</th>`; });
      t += `<th class="num">${UI.esc(r.dependiente)} estimado</th></tr></thead><tbody>`;
      r.predicciones.forEach((pr, i) => {
        t += `<tr class="futuro"><td>${i + 1}</td>`
          + pr.x.map((v) => `<td class="num">${fmt(v, 2)}</td>`).join('')
          + `<td class="num">${fmt(pr.y, 2)}</td></tr>`;
      });
      t += '</tbody></table></div>';
      $('tablaResultadoPred').innerHTML = t;
    } else {
      bloquePred.hidden = true;
    }

    renderGraficos(r);
  }

  function renderGraficos(r) {
    const tarjetas = [$('grafRegresion').closest('.card'), $('grafResiduos').closest('.card')];
    if (!Graficos.disponible()) { tarjetas.forEach((t) => { t.hidden = true; }); return; }
    tarjetas.forEach((t) => { t.hidden = false; });
    const color = getComputedStyle(document.documentElement).getPropertyValue('--pro').trim() || '#be185d';
    const etiquetas = r.observaciones.map((o) => o.i);

    Graficos.dibujar('grafRegresion', {
      type: 'line',
      data: {
        labels: etiquetas,
        datasets: [
          { label: `${r.dependiente} real`, data: r.observaciones.map((o) => o.y), borderColor: '#1b2433', backgroundColor: '#1b2433', tension: 0.1 },
          { label: 'Estimado', data: r.observaciones.map((o) => o.ajustado), borderColor: color, backgroundColor: color, borderDash: [6, 4], tension: 0.1 },
        ],
      },
      options: { plugins: { legend: { position: 'bottom' } }, scales: { x: { title: { display: true, text: 'Observación' } } } },
    });

    Graficos.dibujar('grafResiduos', {
      type: 'bar',
      data: { labels: etiquetas, datasets: [{ label: 'Residuo', data: r.observaciones.map((o) => o.residuo), backgroundColor: color, borderRadius: 3 }] },
      options: { plugins: { legend: { display: false } }, scales: { x: { title: { display: true, text: 'Observación' } } } },
    });
  }

  // ---------- Interfaz con el resto del módulo ----------

  function cargar(d) {
    const variables = (d.variables && d.variables.length ? d.variables : ['X1']).map(String);
    estado = {
      id: d.id ?? null,
      nombre: d.nombre || '',
      descripcion: d.descripcion || '',
      dependiente: d.dependiente || 'Y',
      variables,
      filas: (d.filas || []).map((f) => ({
        y: texto(f.y),
        x: variables.map((_, j) => texto(Array.isArray(f.x) ? f.x[j] : '')),
      })),
      predicciones: (d.predicciones || []).map((p) => variables.map((_, j) => texto(Array.isArray(p) ? p[j] : p.x && p.x[j]))),
    };
    while (estado.filas.length < 3) estado.filas.push({ y: '', x: variables.map(() => '') });
    pintarFormulario();
    calcular();
  }

  function nuevo() {
    estado = nuevoEstado();
    pintarFormulario();
    limpiar('Completa los datos para estimar la regresión.');
  }

  function iniciar() {
    $('vistaRegresion').addEventListener('input', alEscribir);
    $('vistaRegresion').addEventListener('click', (ev) => {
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
