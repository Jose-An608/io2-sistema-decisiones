// =====================================================
// programacionDinamica.js - Programación dinámica determinista y probabilística
// Cálculo puro (sin base de datos). Tres tipos de problema:
//
//   ruta       : ruta más corta en una red por etapas (determinista).
//                Recursión hacia atrás (retroceso) o hacia adelante (avance).
//   asignacion : asignación de un recurso limitado entre varias etapas.
//                Las contribuciones se combinan sumando (utilidades, ingresos)
//                o multiplicando (probabilidades), y se maximizan o minimizan.
//                Los rendimientos pueden darse en una tabla o calcularse como
//                valor esperado a partir de una demanda aleatoria (caso probabilístico).
//   mochila    : artículos con peso e ingreso unitario y una capacidad total.
//
// Los tres se resuelven con el principio de optimalidad de Bellman:
// f(n, s) = mejor sobre las decisiones x de  contribución(x) ∘ f(n+1, s − consumo(x))
// =====================================================

const TIPOS = {
  ruta: 'Ruta más corta por etapas',
  asignacion: 'Asignación de recursos',
  mochila: 'Problema de la mochila',
};

const MAX_NODOS = 60;
const MAX_ARCOS = 400;
const MAX_ETAPAS = 20;
const MAX_RECURSO = 300;
const MAX_OPCIONES = 60;

// ---------- Utilidades ----------

function numero(valor, etiqueta) {
  const n = typeof valor === 'number' ? valor : Number(valor);
  if (valor === null || valor === undefined || valor === '' || !Number.isFinite(n)) {
    throw new Error(`${etiqueta} no es un número válido.`);
  }
  return n;
}

function enteroNoNegativo(valor, etiqueta, maximo) {
  const n = numero(valor, etiqueta);
  if (!Number.isInteger(n) || n < 0 || n > maximo) {
    throw new Error(`${etiqueta} debe ser un entero entre 0 y ${maximo}.`);
  }
  return n;
}

function textoCorto(valor, etiqueta, maximo = 50, obligatorio = true) {
  const t = String(valor ?? '').trim();
  if (!t && obligatorio) throw new Error(`${etiqueta} es obligatorio.`);
  if (t.length > maximo) throw new Error(`${etiqueta} admite máximo ${maximo} caracteres.`);
  return t;
}

// Redondeo para comparar valores en coma flotante sin arrastrar errores
const igual = (a, b) => Math.abs(a - b) < 1e-9;

// ---------- 1. Ruta más corta por etapas ----------

// datos: { nodos?: [nombres], arcos: [{ desde, hasta, distancia }], origen, destino, sentido, objetivo }
function validarRed(datos) {
  const arcos = Array.isArray(datos.arcos) ? datos.arcos : [];
  if (arcos.length === 0) throw new Error('Ingresa al menos un tramo de la red.');
  if (arcos.length > MAX_ARCOS) throw new Error(`La red admite como máximo ${MAX_ARCOS} tramos.`);

  const limpios = arcos.map((a, i) => {
    const desde = textoCorto(a.desde, `El nodo de origen del tramo ${i + 1}`);
    const hasta = textoCorto(a.hasta, `El nodo de destino del tramo ${i + 1}`);
    if (desde === hasta) throw new Error(`El tramo ${i + 1} empieza y termina en el mismo nodo (${desde}).`);
    const distancia = numero(a.distancia, `La distancia del tramo ${desde} → ${hasta}`);
    if (distancia < 0) throw new Error(`La distancia del tramo ${desde} → ${hasta} no puede ser negativa.`);
    return { desde, hasta, distancia };
  });

  const repetido = new Set();
  limpios.forEach((a) => {
    const clave = `${a.desde}→${a.hasta}`;
    if (repetido.has(clave)) throw new Error(`El tramo ${clave} está repetido.`);
    repetido.add(clave);
  });

  const nodos = [];
  limpios.forEach((a) => { [a.desde, a.hasta].forEach((n) => { if (!nodos.includes(n)) nodos.push(n); }); });
  if (nodos.length > MAX_NODOS) throw new Error(`La red admite como máximo ${MAX_NODOS} nodos.`);

  const origen = textoCorto(datos.origen ?? nodos[0], 'El nodo de origen');
  const destino = textoCorto(datos.destino ?? nodos[nodos.length - 1], 'El nodo de destino');
  if (!nodos.includes(origen)) throw new Error(`El nodo de origen (${origen}) no aparece en ningún tramo.`);
  if (!nodos.includes(destino)) throw new Error(`El nodo de destino (${destino}) no aparece en ningún tramo.`);
  if (origen === destino) throw new Error('El origen y el destino deben ser distintos.');

  const sentido = datos.sentido === 'adelante' ? 'adelante' : 'atras';
  const objetivo = datos.objetivo === 'max' ? 'max' : 'min';
  return { arcos: limpios, nodos, origen, destino, sentido, objetivo };
}

// Etapa de cada nodo: número de tramos del camino más largo desde el origen.
// Así los nodos quedan agrupados como las líneas punteadas de las diapositivas.
function calcularEtapas(nodos, arcos, origen) {
  const salientes = new Map(nodos.map((n) => [n, []]));
  const entradas = new Map(nodos.map((n) => [n, 0]));
  arcos.forEach((a) => {
    salientes.get(a.desde).push(a);
    entradas.set(a.hasta, entradas.get(a.hasta) + 1);
  });

  // Orden topológico (algoritmo de Kahn); si queda algún nodo, hay un ciclo
  const cola = nodos.filter((n) => entradas.get(n) === 0);
  const orden = [];
  const grados = new Map(entradas);
  while (cola.length) {
    const n = cola.shift();
    orden.push(n);
    salientes.get(n).forEach((a) => {
      grados.set(a.hasta, grados.get(a.hasta) - 1);
      if (grados.get(a.hasta) === 0) cola.push(a.hasta);
    });
  }
  if (orden.length !== nodos.length) {
    throw new Error('La red tiene un ciclo: en programación dinámica por etapas los tramos deben avanzar siempre hacia el destino.');
  }

  const etapa = new Map(nodos.map((n) => [n, n === origen ? 0 : -Infinity]));
  orden.forEach((n) => {
    if (etapa.get(n) === -Infinity) return;              // nodo no alcanzable desde el origen
    salientes.get(n).forEach((a) => {
      etapa.set(a.hasta, Math.max(etapa.get(a.hasta), etapa.get(n) + 1));
    });
  });
  return { etapa, orden, salientes };
}

function rutaMasCorta(datos) {
  const d = validarRed(datos);
  const { arcos, nodos, origen, destino, sentido, objetivo } = d;
  const { etapa, orden, salientes } = calcularEtapas(nodos, arcos, origen);

  const mejor = (a, b) => (objetivo === 'min' ? Math.min(a, b) : Math.max(a, b));
  const peor = objetivo === 'min' ? Infinity : -Infinity;

  // Recursión hacia atrás: f(n) = mejor sobre los tramos que salen de n de  d + f(siguiente)
  const fAtras = new Map(nodos.map((n) => [n, peor]));
  const decisionAtras = new Map();
  fAtras.set(destino, 0);
  [...orden].reverse().forEach((n) => {
    if (n === destino) return;
    salientes.get(n).forEach((a) => {
      const siguiente = fAtras.get(a.hasta);
      if (!Number.isFinite(siguiente)) return;
      const valor = a.distancia + siguiente;
      if (!Number.isFinite(fAtras.get(n)) || mejor(valor, fAtras.get(n)) === valor) {
        if (!igual(valor, fAtras.get(n))) decisionAtras.set(n, a.hasta);
        else if (!decisionAtras.has(n)) decisionAtras.set(n, a.hasta);
        fAtras.set(n, mejor(valor, fAtras.get(n)));
      }
    });
  });
  if (!Number.isFinite(fAtras.get(origen))) {
    throw new Error(`No hay ningún camino desde ${origen} hasta ${destino}.`);
  }

  // Recursión hacia adelante: g(n) = mejor sobre los tramos que llegan a n de  g(anterior) + d
  const gAdelante = new Map(nodos.map((n) => [n, peor]));
  const decisionAdelante = new Map();
  gAdelante.set(origen, 0);
  orden.forEach((n) => {
    if (!Number.isFinite(gAdelante.get(n))) return;
    salientes.get(n).forEach((a) => {
      const valor = gAdelante.get(n) + a.distancia;
      if (!Number.isFinite(gAdelante.get(a.hasta)) || mejor(valor, gAdelante.get(a.hasta)) === valor) {
        if (!igual(valor, gAdelante.get(a.hasta))) decisionAdelante.set(a.hasta, n);
        else if (!decisionAdelante.has(a.hasta)) decisionAdelante.set(a.hasta, n);
        gAdelante.set(a.hasta, mejor(valor, gAdelante.get(a.hasta)));
      }
    });
  });

  // Ruta óptima (con la recursión elegida)
  const ruta = [];
  if (sentido === 'atras') {
    let actual = origen;
    ruta.push(actual);
    while (actual !== destino) {
      actual = decisionAtras.get(actual);
      if (!actual) break;
      ruta.push(actual);
    }
  } else {
    let actual = destino;
    ruta.push(actual);
    while (actual !== origen) {
      actual = decisionAdelante.get(actual);
      if (!actual) break;
      ruta.push(actual);
    }
    ruta.reverse();
  }

  // Tramos de la ruta, con su distancia
  const tramos = [];
  for (let i = 0; i < ruta.length - 1; i++) {
    const a = arcos.find((x) => x.desde === ruta[i] && x.hasta === ruta[i + 1]);
    tramos.push({ desde: ruta[i], hasta: ruta[i + 1], distancia: a ? a.distancia : 0 });
  }

  // Tablas por etapa, como en las diapositivas
  const etapasMax = Math.max(...nodos.map((n) => etapa.get(n)).filter(Number.isFinite));
  const tablas = [];
  for (let e = sentido === 'atras' ? etapasMax - 1 : 1; sentido === 'atras' ? e >= 0 : e <= etapasMax; sentido === 'atras' ? e-- : e++) {
    const deEtapa = nodos.filter((n) => etapa.get(n) === e);
    if (!deEtapa.length) continue;
    const filas = deEtapa.map((n) => {
      if (sentido === 'atras') {
        const opciones = salientes.get(n)
          .filter((a) => Number.isFinite(fAtras.get(a.hasta)))
          .map((a) => ({
            hacia: a.hasta,
            distancia: a.distancia,
            futuro: fAtras.get(a.hasta),
            total: a.distancia + fAtras.get(a.hasta),
          }));
        return {
          nodo: n,
          opciones,
          optimo: fAtras.get(n),
          decision: decisionAtras.get(n) || null,
          enRuta: ruta.includes(n),
        };
      }
      const opciones = arcos
        .filter((a) => a.hasta === n && Number.isFinite(gAdelante.get(a.desde)))
        .map((a) => ({
          hacia: a.desde,
          distancia: a.distancia,
          futuro: gAdelante.get(a.desde),
          total: gAdelante.get(a.desde) + a.distancia,
        }));
      return {
        nodo: n,
        opciones,
        optimo: gAdelante.get(n),
        decision: decisionAdelante.get(n) || null,
        enRuta: ruta.includes(n),
      };
    });
    tablas.push({ etapa: sentido === 'atras' ? e + 1 : e, filas });
  }

  return {
    tipo: 'ruta',
    nombreTipo: TIPOS.ruta,
    objetivo,
    sentido,
    origen,
    destino,
    nodos: nodos.map((n) => ({ nombre: n, etapa: Number.isFinite(etapa.get(n)) ? etapa.get(n) : null })),
    etapas: etapasMax,
    valorOptimo: fAtras.get(origen),
    ruta,
    tramos,
    tablas,
    // Comprobación: las dos recursiones deben dar el mismo valor óptimo
    coincideAdelante: igual(fAtras.get(origen), gAdelante.get(destino)),
  };
}

// ---------- 2. Motor de asignación (Bellman hacia atrás) ----------

// etapas: [{ nombre, opciones: [{ decision, consumo, valor, etiqueta? }] }]
// combinar: 'suma' | 'producto' · objetivo: 'max' | 'min'
function resolverAsignacion(etapas, recurso, combinar, objetivo) {
  const N = etapas.length;
  const identidad = combinar === 'producto' ? 1 : 0;
  const combinar2 = (a, b) => (combinar === 'producto' ? a * b : a + b);
  const esMejor = (a, b) => (objetivo === 'max' ? a > b : a < b);

  // f[n][s] con n = 0..N (f[N] es el caso base) y s = 0..recurso
  const f = Array.from({ length: N + 1 }, () => new Array(recurso + 1).fill(null));
  const elegida = Array.from({ length: N + 1 }, () => new Array(recurso + 1).fill(null));
  for (let s = 0; s <= recurso; s++) f[N][s] = identidad;

  const tablas = [];
  for (let n = N - 1; n >= 0; n--) {
    const filas = [];
    for (let s = 0; s <= recurso; s++) {
      let mejorValor = null;
      let mejorOpcion = null;
      const celdas = etapas[n].opciones.map((o) => {
        if (o.consumo > s) return { decision: o.decision, etiqueta: o.etiqueta, valor: null, futuro: null, total: null };
        const futuro = f[n + 1][s - o.consumo];
        if (futuro === null) return { decision: o.decision, etiqueta: o.etiqueta, valor: o.valor, futuro: null, total: null };
        const total = combinar2(o.valor, futuro);
        if (mejorValor === null || esMejor(total, mejorValor)) { mejorValor = total; mejorOpcion = o; }
        return { decision: o.decision, etiqueta: o.etiqueta, valor: o.valor, futuro, total };
      });
      f[n][s] = mejorValor;
      elegida[n][s] = mejorOpcion;
      filas.push({
        estado: s,
        celdas,
        optimo: mejorValor,
        decision: mejorOpcion ? mejorOpcion.decision : null,
        etiqueta: mejorOpcion ? mejorOpcion.etiqueta : null,
      });
    }
    tablas.unshift({ etapa: n + 1, nombre: etapas[n].nombre, filas });
  }

  if (f[0][recurso] === null) {
    throw new Error('Con el recurso disponible no hay ninguna asignación factible; revisa los consumos de cada etapa.');
  }

  // Fase de decisión: se recorre hacia adelante desde la etapa 1
  const politica = [];
  let s = recurso;
  for (let n = 0; n < N; n++) {
    const o = elegida[n][s];
    if (!o) break;
    politica.push({
      etapa: n + 1,
      nombre: etapas[n].nombre,
      decision: o.decision,
      etiqueta: o.etiqueta,
      consumo: o.consumo,
      valor: o.valor,
      disponibleAntes: s,
      disponibleDespues: s - o.consumo,
    });
    s -= o.consumo;
  }

  return { valorOptimo: f[0][recurso], tablas, politica, sobrante: s };
}

// Marca en cada tabla el estado por el que pasa la solución óptima
function marcarRuta(tablas, politica) {
  politica.forEach((p) => {
    const t = tablas.find((x) => x.etapa === p.etapa);
    if (!t) return;
    const fila = t.filas.find((x) => x.estado === p.disponibleAntes);
    if (fila) fila.enRuta = true;
  });
}

// ---------- 3. Asignación de recursos ----------

// Valor esperado del rendimiento cuando la demanda es aleatoria:
//   i(x) = Σ p(d) · [precio · min(d, x) + sobrante · (x − min(d, x))]
function valorEsperado(distribucion, x, precio, sobrante) {
  return distribucion.reduce((acc, { demanda, probabilidad }) => {
    const vendido = Math.min(demanda, x);
    return acc + probabilidad * (precio * vendido + sobrante * (x - vendido));
  }, 0);
}

function validarDistribucion(lista, etiqueta) {
  if (!Array.isArray(lista) || lista.length === 0) throw new Error(`${etiqueta}: ingresa la distribución de la demanda.`);
  const d = lista.map((o, i) => ({
    demanda: enteroNoNegativo(o.demanda, `${etiqueta}: la demanda ${i + 1}`, MAX_RECURSO),
    probabilidad: numero(o.probabilidad, `${etiqueta}: la probabilidad ${i + 1}`),
  }));
  d.forEach((o) => {
    if (o.probabilidad < 0 || o.probabilidad > 1) throw new Error(`${etiqueta}: las probabilidades deben estar entre 0 y 1.`);
  });
  const suma = d.reduce((a, o) => a + o.probabilidad, 0);
  if (Math.abs(suma - 1) > 0.001) throw new Error(`${etiqueta}: las probabilidades deben sumar 1 (suman ${suma.toFixed(3)}).`);
  return d;
}

// datos: { recurso, combinar, objetivo, fuente: 'tabla'|'demanda', precio?, sobrante?,
//          etapas: [{ nombre, rendimientos?: [por cantidad 0..max], maximo?, distribucion? }] }
function asignacion(datos) {
  const recurso = enteroNoNegativo(datos.recurso, 'El recurso disponible', MAX_RECURSO);
  if (recurso === 0) throw new Error('El recurso disponible debe ser mayor que 0.');
  const combinar = datos.combinar === 'producto' ? 'producto' : 'suma';
  const objetivo = datos.objetivo === 'min' ? 'min' : 'max';
  const fuente = datos.fuente === 'demanda' ? 'demanda' : 'tabla';

  const lista = Array.isArray(datos.etapas) ? datos.etapas : [];
  if (lista.length < 2) throw new Error('La asignación necesita al menos 2 etapas.');
  if (lista.length > MAX_ETAPAS) throw new Error(`La asignación admite como máximo ${MAX_ETAPAS} etapas.`);

  let precio = null;
  let sobrante = null;
  if (fuente === 'demanda') {
    precio = numero(datos.precio, 'El precio de venta por unidad');
    sobrante = datos.sobrante === undefined || datos.sobrante === null || datos.sobrante === ''
      ? 0 : numero(datos.sobrante, 'El valor de cada unidad sobrante');
    if (precio < 0 || sobrante < 0) throw new Error('El precio y el valor del sobrante no pueden ser negativos.');
  }

  const etapas = lista.map((e, n) => {
    const nombre = textoCorto(e.nombre || `Etapa ${n + 1}`, `El nombre de la etapa ${n + 1}`);
    const maximo = e.maximo === undefined || e.maximo === null || e.maximo === ''
      ? recurso : enteroNoNegativo(e.maximo, `El máximo asignable en ${nombre}`, MAX_RECURSO);
    const tope = Math.min(maximo, recurso);
    if (tope + 1 > MAX_OPCIONES) throw new Error(`En ${nombre} hay demasiadas cantidades posibles (máximo ${MAX_OPCIONES}).`);

    const opciones = [];
    if (fuente === 'demanda') {
      const dist = validarDistribucion(e.distribucion, nombre);
      for (let x = 0; x <= tope; x++) {
        opciones.push({ decision: x, etiqueta: String(x), consumo: x, valor: valorEsperado(dist, x, precio, sobrante) });
      }
    } else {
      const rend = Array.isArray(e.rendimientos) ? e.rendimientos : [];
      if (rend.length === 0) throw new Error(`En ${nombre} faltan los rendimientos de cada cantidad.`);
      if (rend.length > tope + 1) throw new Error(`En ${nombre} hay más rendimientos (${rend.length}) que cantidades posibles (${tope + 1}).`);
      rend.forEach((v, x) => {
        const valor = numero(v, `El rendimiento de ${nombre} con ${x} unidades`);
        if (combinar === 'producto' && valor < 0) throw new Error(`En ${nombre} los valores no pueden ser negativos cuando se multiplican.`);
        opciones.push({ decision: x, etiqueta: String(x), consumo: x, valor });
      });
    }
    return { nombre, opciones, maximo: tope };
  });

  const r = resolverAsignacion(etapas, recurso, combinar, objetivo);
  marcarRuta(r.tablas, r.politica);

  return {
    tipo: 'asignacion',
    nombreTipo: TIPOS.asignacion,
    recurso,
    combinar,
    objetivo,
    fuente,
    precio,
    sobrante,
    etapas: etapas.map((e) => ({ nombre: e.nombre, maximo: e.maximo, valores: e.opciones.map((o) => o.valor) })),
    valorOptimo: r.valorOptimo,
    politica: r.politica,
    sobranteRecurso: r.sobrante,
    tablas: r.tablas,
  };
}

// ---------- 4. Problema de la mochila ----------

// datos: { capacidad, articulos: [{ nombre, peso, ingreso, maximo? }] }
function mochila(datos) {
  const capacidad = enteroNoNegativo(datos.capacidad, 'La capacidad', MAX_RECURSO);
  if (capacidad === 0) throw new Error('La capacidad debe ser mayor que 0.');

  const lista = Array.isArray(datos.articulos) ? datos.articulos : [];
  if (lista.length === 0) throw new Error('Ingresa al menos un artículo.');
  if (lista.length > MAX_ETAPAS) throw new Error(`La mochila admite como máximo ${MAX_ETAPAS} artículos.`);

  const articulos = lista.map((a, i) => {
    const nombre = textoCorto(a.nombre || `Artículo ${i + 1}`, `El nombre del artículo ${i + 1}`);
    const peso = enteroNoNegativo(a.peso, `El peso de ${nombre}`, MAX_RECURSO);
    if (peso === 0) throw new Error(`El peso de ${nombre} debe ser mayor que 0.`);
    const ingreso = numero(a.ingreso, `El ingreso unitario de ${nombre}`);
    if (ingreso < 0) throw new Error(`El ingreso de ${nombre} no puede ser negativo.`);
    const porCapacidad = Math.floor(capacidad / peso);
    const maximo = a.maximo === undefined || a.maximo === null || a.maximo === ''
      ? porCapacidad : Math.min(enteroNoNegativo(a.maximo, `El máximo de unidades de ${nombre}`, MAX_RECURSO), porCapacidad);
    if (maximo + 1 > MAX_OPCIONES) throw new Error(`De ${nombre} caben demasiadas unidades (máximo ${MAX_OPCIONES}).`);
    return { nombre, peso, ingreso, maximo };
  });

  const etapas = articulos.map((a) => ({
    nombre: a.nombre,
    opciones: Array.from({ length: a.maximo + 1 }, (_, m) => ({
      decision: m, etiqueta: String(m), consumo: m * a.peso, valor: m * a.ingreso,
    })),
  }));

  const r = resolverAsignacion(etapas, capacidad, 'suma', 'max');
  marcarRuta(r.tablas, r.politica);

  const carga = r.politica.filter((p) => p.decision > 0).map((p) => {
    const a = articulos[p.etapa - 1];
    return {
      nombre: a.nombre, unidades: p.decision, peso: p.decision * a.peso, ingreso: p.decision * a.ingreso,
    };
  });

  return {
    tipo: 'mochila',
    nombreTipo: TIPOS.mochila,
    capacidad,
    articulos,
    valorOptimo: r.valorOptimo,
    politica: r.politica,
    carga,
    pesoUsado: capacidad - r.sobrante,
    capacidadSobrante: r.sobrante,
    tablas: r.tablas,
  };
}

// ---------- API del servicio ----------

function analizar(datos) {
  if (!datos || typeof datos !== 'object') throw new Error('Datos vacíos.');
  const tipo = datos.tipo;
  if (!Object.prototype.hasOwnProperty.call(TIPOS, tipo)) {
    throw new Error('El tipo de problema debe ser ruta, asignacion o mochila.');
  }
  if (tipo === 'ruta') return rutaMasCorta(datos);
  if (tipo === 'asignacion') return asignacion(datos);
  return mochila(datos);
}

module.exports = {
  TIPOS, analizar, rutaMasCorta, asignacion, mochila,
  resolverAsignacion, valorEsperado, validarRed, validarDistribucion,
};
