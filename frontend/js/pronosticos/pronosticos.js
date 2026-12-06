// =====================================================
// pronosticos.js (frontend) - coordina el módulo Pronósticos
// Pestañas, lista de conjuntos guardados, casos de práctica
// y las acciones de guardar, eliminar e imprimir.
// =====================================================
const Pronosticos = (() => {
  const $ = (id) => document.getElementById(id);

  let pestana = 'serie';           // 'serie' o 'regresion'
  let ejemplos = [];

  // Devuelve el módulo de la pestaña activa (Serie o Regresion)
  const activo = () => (pestana === 'serie' ? Serie : Regresion);

  function cambiarPestana(cual) {
    pestana = cual;
    $('vistaSerie').hidden = cual !== 'serie';
    $('vistaRegresion').hidden = cual !== 'regresion';
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('activa', t.dataset.tab === cual));
    activo().calcular();
  }

  // ---------- Conjuntos guardados ----------

  async function cargarLista(seleccionarId) {
    const lista = await Api.get('/api/pronosticos');
    const sel = $('selGuardados');
    sel.innerHTML = '<option value="">— Nuevo conjunto (sin guardar) —</option>'
      + lista.map((d) => `<option value="${d.id}">${UI.esc(d.nombre)}</option>`).join('');
    sel.value = seleccionarId ? String(seleccionarId) : '';
    return lista;
  }

  async function cargar(id) {
    const d = await Api.get(`/api/pronosticos/${id}`);
    usar(d);
  }

  // Carga un conjunto (guardado o de ejemplo) en la pestaña que le corresponde
  function usar(d) {
    if (d.tipo === 'regresion') {
      cambiarPestana('regresion');
      Regresion.cargar(d);
    } else {
      cambiarPestana('serie');
      Serie.cargar(d);
    }
  }

  function nuevo() {
    $('selGuardados').value = '';
    activo().nuevo();
  }

  async function guardar() {
    const mod = activo();
    if (!mod.titulo().trim()) {
      UI.toast('Escribe un nombre para el conjunto de datos.', 'error');
      $(pestana === 'serie' ? 'sNombre' : 'rNombre').focus();
      return;
    }
    try {
      const payload = mod.payload();
      const id = mod.estado().id;
      if (id) {
        await Api.put(`/api/pronosticos/${id}`, payload);
        UI.toast('Conjunto actualizado.', 'ok');
      } else {
        const r = await Api.post('/api/pronosticos', payload);
        mod.fijarId(r.id);
        UI.toast('Conjunto guardado.', 'ok');
      }
      await cargarLista(mod.estado().id);
    } catch (err) {
      UI.toast(err.message, 'error', 6000);
    }
  }

  async function eliminar() {
    const mod = activo();
    const id = mod.estado().id;
    if (!id) {
      UI.toast('Este conjunto todavía no está guardado.', 'error');
      return;
    }
    if (!window.confirm(`¿Eliminar "${mod.titulo()}"? Esta acción no se puede deshacer.`)) return;
    try {
      await Api.delete(`/api/pronosticos/${id}`);
      UI.toast('Conjunto eliminado.', 'ok');
      const lista = await cargarLista();
      if (lista.length) { $('selGuardados').value = String(lista[0].id); await cargar(lista[0].id); } else nuevo();
    } catch (err) {
      UI.toast(err.message, 'error', 6000);
    }
  }

  function imprimir() {
    const fecha = new Date().toLocaleDateString('es-PE');
    if (pestana === 'serie') {
      $('infoImpresion').textContent =
        `Informe: ${Serie.titulo() || 'Sin título'} · ${$('sMetodo').selectedOptions[0].textContent} · ${fecha}`;
    } else {
      $('infoImpresionReg').textContent = `Informe: ${Regresion.titulo() || 'Sin título'} · Análisis de regresión · ${fecha}`;
    }
    window.print();
  }

  // ---------- Casos de práctica ----------

  async function cargarEjemplos() {
    try {
      ejemplos = await Api.get('/api/pronosticos/ejemplos');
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
    Serie.iniciar();
    Regresion.iniciar();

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
      try { await cargar(e.target.value); } catch (err) { UI.toast(err.message, 'error', 6000); }
    });

    cargarEjemplos();
    try {
      const lista = await cargarLista();
      if (lista.length) { $('selGuardados').value = String(lista[0].id); await cargar(lista[0].id); return; }
    } catch (err) {
      UI.toast(`No se pudo leer la base de datos: ${err.message}`, 'error', 6000);
    }
    Serie.nuevo();
    Regresion.nuevo();
  }

  return { iniciar };
})();
