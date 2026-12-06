// =====================================================
// Pruebas del servicio de programación dinámica
// (services/programacionDinamica.js)
// Los valores de referencia son los ejemplos de las diapositivas
// y los casos clásicos del temario.
// =====================================================
const test = require('node:test');
const assert = require('node:assert/strict');
const pd = require('../services/programacionDinamica');

const casi = (real, esperado, tol = 1e-9) =>
  assert.ok(Math.abs(real - esperado) <= tol, `esperado ${esperado}, obtenido ${real}`);

const A = (desde, hasta, distancia) => ({ desde, hasta, distancia });

// Red de 4 etapas del problema de la diligencia: la ruta más corta mide 11
const RED = [
  A('A', 'B', 2), A('A', 'C', 4), A('A', 'D', 3),
  A('B', 'E', 7), A('B', 'F', 4), A('B', 'G', 6),
  A('C', 'E', 3), A('C', 'F', 2), A('C', 'G', 4),
  A('D', 'E', 4), A('D', 'F', 1), A('D', 'G', 5),
  A('E', 'H', 1), A('E', 'I', 4),
  A('F', 'H', 6), A('F', 'I', 3),
  A('G', 'H', 3), A('G', 'I', 3),
  A('H', 'J', 3), A('I', 'J', 4),
];

// Asignación de científicos (ejemplo 1 de clase): probabilidades de fracaso
const CIENTIFICOS = {
  tipo: 'asignacion', recurso: 2, combinar: 'producto', objetivo: 'min',
  etapas: [
    { nombre: 'Equipo A', maximo: 2, rendimientos: [0.40, 0.20, 0.15] },
    { nombre: 'Equipo B', maximo: 2, rendimientos: [0.60, 0.40, 0.20] },
    { nombre: 'Equipo C', maximo: 2, rendimientos: [0.80, 0.50, 0.30] },
  ],
};

// Repartidor de leche (ejemplo 2 de clase): demanda aleatoria
const LECHE = {
  tipo: 'asignacion', recurso: 6, combinar: 'suma', objetivo: 'max',
  fuente: 'demanda', precio: 2, sobrante: 0.5,
  etapas: [
    { nombre: 'Cliente 1', maximo: 3, distribucion: [{ demanda: 1, probabilidad: 0.6 }, { demanda: 2, probabilidad: 0 }, { demanda: 3, probabilidad: 0.4 }] },
    { nombre: 'Cliente 2', maximo: 3, distribucion: [{ demanda: 1, probabilidad: 0.5 }, { demanda: 2, probabilidad: 0.1 }, { demanda: 3, probabilidad: 0.4 }] },
    { nombre: 'Cliente 3', maximo: 3, distribucion: [{ demanda: 1, probabilidad: 0.4 }, { demanda: 2, probabilidad: 0.3 }, { demanda: 3, probabilidad: 0.3 }] },
  ],
};

// ---------- Ruta más corta ----------

test('ruta más corta: la red de la diligencia da 11 por A-C-E-H-J', () => {
  const r = pd.analizar({ tipo: 'ruta', arcos: RED, origen: 'A', destino: 'J' });
  casi(r.valorOptimo, 11);
  assert.deepEqual(r.ruta, ['A', 'C', 'E', 'H', 'J']);
  assert.equal(r.etapas, 4);
  assert.equal(r.tramos.length, 4);
  casi(r.tramos.reduce((a, t) => a + t.distancia, 0), 11);
});

test('ruta más corta: las recursiones hacia atrás y hacia adelante coinciden', () => {
  const atras = pd.analizar({ tipo: 'ruta', arcos: RED, origen: 'A', destino: 'J', sentido: 'atras' });
  const adelante = pd.analizar({ tipo: 'ruta', arcos: RED, origen: 'A', destino: 'J', sentido: 'adelante' });
  casi(atras.valorOptimo, adelante.valorOptimo);
  assert.equal(atras.coincideAdelante, true);
  assert.equal(adelante.coincideAdelante, true);
  assert.deepEqual(atras.ruta, adelante.ruta);
});

test('ruta más corta: las etapas agrupan bien los nodos', () => {
  const r = pd.analizar({ tipo: 'ruta', arcos: RED, origen: 'A', destino: 'J' });
  const etapaDe = Object.fromEntries(r.nodos.map((n) => [n.nombre, n.etapa]));
  assert.equal(etapaDe.A, 0);
  ['B', 'C', 'D'].forEach((n) => assert.equal(etapaDe[n], 1, n));
  ['E', 'F', 'G'].forEach((n) => assert.equal(etapaDe[n], 2, n));
  ['H', 'I'].forEach((n) => assert.equal(etapaDe[n], 3, n));
  assert.equal(etapaDe.J, 4);
});

test('ruta más corta: las tablas por etapa traen las opciones y la decisión de cada nodo', () => {
  const r = pd.analizar({ tipo: 'ruta', arcos: RED, origen: 'A', destino: 'J' });
  const etapa4 = r.tablas.find((t) => t.etapa === 4);         // nodos H e I
  const h = etapa4.filas.find((f) => f.nodo === 'H');
  casi(h.optimo, 3);
  assert.equal(h.decision, 'J');
  const etapa1 = r.tablas.find((t) => t.etapa === 1);         // nodo A
  const a = etapa1.filas.find((f) => f.nodo === 'A');
  casi(a.optimo, 11);
  assert.equal(a.decision, 'C');
  assert.equal(a.opciones.length, 3);
  assert.equal(a.enRuta, true);
});

test('ruta: también encuentra la ruta más larga', () => {
  const r = pd.analizar({ tipo: 'ruta', arcos: RED, origen: 'A', destino: 'J', objetivo: 'max' });
  casi(r.valorOptimo, 17);
  assert.deepEqual(r.ruta, ['A', 'B', 'E', 'I', 'J']);
});

test('ruta: red mínima de dos nodos', () => {
  const r = pd.analizar({ tipo: 'ruta', arcos: [A('X', 'Y', 7)], origen: 'X', destino: 'Y' });
  casi(r.valorOptimo, 7);
  assert.deepEqual(r.ruta, ['X', 'Y']);
});

test('ruta: errores de la red', () => {
  const base = { tipo: 'ruta', origen: 'A', destino: 'B' };
  assert.throws(() => pd.analizar({ ...base, arcos: [] }), /al menos un tramo/);
  assert.throws(() => pd.analizar({ ...base, arcos: [A('A', 'B', 1), A('B', 'A', 1)] }), /ciclo/);
  assert.throws(() => pd.analizar({ ...base, arcos: [A('A', 'A', 1)] }), /mismo nodo/);
  assert.throws(() => pd.analizar({ ...base, arcos: [A('A', 'B', -2)] }), /negativa/);
  assert.throws(() => pd.analizar({ ...base, arcos: [A('A', 'B', 1), A('A', 'B', 2)] }), /repetido/);
  assert.throws(() => pd.analizar({ ...base, arcos: [A('A', 'C', 1)] }), /destino \(B\)/);
  assert.throws(() => pd.analizar({ ...base, arcos: [A('C', 'B', 1)] }), /origen \(A\)/);
  assert.throws(() => pd.analizar({ tipo: 'ruta', origen: 'A', destino: 'D', arcos: [A('A', 'B', 1), A('C', 'D', 1)] }), /No hay ningún camino/);
  assert.throws(() => pd.analizar({ ...base, arcos: [A('A', 'B', 1)], destino: 'A' }), /distintos/);
});

// ---------- Asignación de recursos ----------

test('asignación: 3 personas en 3 tareas maximizan la utilidad', () => {
  const r = pd.analizar({
    tipo: 'asignacion', recurso: 3, combinar: 'suma', objetivo: 'max',
    etapas: [
      { nombre: 'Tarea A', maximo: 2, rendimientos: [0, 30, 45] },
      { nombre: 'Tarea B', maximo: 2, rendimientos: [0, 20, 35] },
      { nombre: 'Tarea C', maximo: 2, rendimientos: [0, 25, 40] },
    ],
  });
  casi(r.valorOptimo, 75);
  assert.deepEqual(r.politica.map((p) => p.decision), [1, 1, 1]);
  assert.equal(r.sobranteRecurso, 0);
  // La suma de las contribuciones de la política coincide con el óptimo
  casi(r.politica.reduce((a, p) => a + p.valor, 0), r.valorOptimo);
});

test('científicos: minimizar el producto de las probabilidades de fracaso da 0.06', () => {
  const r = pd.analizar(CIENTIFICOS);
  casi(r.valorOptimo, 0.06, 1e-12);
  assert.deepEqual(r.politica.map((p) => p.decision), [1, 0, 1]);
  // El producto de las contribuciones elegidas es el óptimo
  casi(r.politica.reduce((a, p) => a * p.valor, 1), r.valorOptimo, 1e-12);
});

test('científicos: las tablas por etapa reproducen las de las diapositivas', () => {
  const r = pd.analizar(CIENTIFICOS);
  const etapa3 = r.tablas.find((t) => t.etapa === 3);
  assert.deepEqual(etapa3.filas.map((f) => f.optimo), [0.8, 0.5, 0.3]);
  assert.deepEqual(etapa3.filas.map((f) => f.decision), [0, 1, 2]);

  const etapa2 = r.tablas.find((t) => t.etapa === 2);
  const s2 = etapa2.filas.find((f) => f.estado === 2);
  assert.deepEqual(s2.celdas.map((c) => Math.round(c.total * 1000) / 1000), [0.18, 0.2, 0.16]);
  casi(s2.optimo, 0.16, 1e-12);
  assert.equal(s2.decision, 2);
  casi(etapa2.filas.find((f) => f.estado === 1).optimo, 0.30, 1e-12);

  const etapa1 = r.tablas.find((t) => t.etapa === 1);
  const s1 = etapa1.filas.find((f) => f.estado === 2);
  assert.deepEqual(s1.celdas.map((c) => Math.round(c.total * 10000) / 10000), [0.064, 0.06, 0.072]);
  assert.equal(s1.decision, 1);
  assert.equal(s1.enRuta, true);
});

test('repartidor de leche: el ingreso esperado máximo es 9.75 repartiendo 1, 3 y 2', () => {
  const r = pd.analizar(LECHE);
  casi(r.valorOptimo, 9.75, 1e-9);
  assert.deepEqual(r.politica.map((p) => p.decision), [1, 3, 2]);
  assert.equal(r.sobranteRecurso, 0);
});

test('repartidor de leche: los rendimientos esperados coinciden con los de clase', () => {
  const r = pd.analizar(LECHE);
  const v = (n) => r.etapas[n].valores.map((x) => Math.round(x * 100) / 100);
  assert.deepEqual(v(0), [0, 2, 3.10, 4.20]);     // i1(3) = 0.6(3) + 0(4.5) + 0.4(6) = 4.20
  assert.deepEqual(v(1), [0, 2, 3.25, 4.35]);
  assert.deepEqual(v(2), [0, 2, 3.40, 4.35]);
});

test('valor esperado: vende al precio hasta la demanda y rescata el sobrante', () => {
  const dist = [{ demanda: 1, probabilidad: 0.5 }, { demanda: 3, probabilidad: 0.5 }];
  casi(pd.valorEsperado(dist, 0, 2, 0.5), 0);
  casi(pd.valorEsperado(dist, 1, 2, 0.5), 2);                        // la demanda siempre cubre 1
  casi(pd.valorEsperado(dist, 3, 2, 0.5), 0.5 * (2 + 1) + 0.5 * 6);  // con d=1 sobran 2
});

test('asignación: el máximo por etapa se respeta', () => {
  const r = pd.analizar({
    tipo: 'asignacion', recurso: 4, combinar: 'suma', objetivo: 'max',
    etapas: [
      { nombre: 'A', maximo: 1, rendimientos: [0, 100] },
      { nombre: 'B', maximo: 4, rendimientos: [0, 1, 2, 3, 4] },
    ],
  });
  assert.equal(r.politica[0].decision, 1);
  assert.equal(r.politica[1].decision, 3);
  casi(r.valorOptimo, 103);
});

test('asignación: también minimiza una suma de costos', () => {
  const r = pd.analizar({
    tipo: 'asignacion', recurso: 2, combinar: 'suma', objetivo: 'min',
    etapas: [
      { nombre: 'A', maximo: 2, rendimientos: [10, 4, 3] },
      { nombre: 'B', maximo: 2, rendimientos: [10, 6, 1] },
    ],
  });
  // Opciones: (0,2) → 10 + 1 = 11 · (1,1) → 4 + 6 = 10 · (2,0) → 3 + 10 = 13
  casi(r.valorOptimo, 10);
  assert.deepEqual(r.politica.map((p) => p.decision), [1, 1]);
});

test('asignación: errores de validación', () => {
  const base = { tipo: 'asignacion', recurso: 3, combinar: 'suma', objetivo: 'max' };
  assert.throws(() => pd.analizar({ ...base, etapas: [{ nombre: 'A', rendimientos: [1, 2] }] }), /al menos 2 etapas/);
  assert.throws(() => pd.analizar({ ...base, recurso: 0, etapas: [{ rendimientos: [1] }, { rendimientos: [1] }] }), /mayor que 0/);
  assert.throws(() => pd.analizar({ ...base, etapas: [{ nombre: 'A', rendimientos: [] }, { nombre: 'B', rendimientos: [1] }] }), /faltan los rendimientos/i);
  assert.throws(() => pd.analizar({ ...base, etapas: [{ nombre: 'A', rendimientos: [1, 'x'] }, { nombre: 'B', rendimientos: [1] }] }), /no es un número/);
  assert.throws(() => pd.analizar({ ...base, etapas: [{ nombre: 'A', maximo: 1, rendimientos: [1, 2, 3] }, { nombre: 'B', rendimientos: [1] }] }), /más rendimientos/);
  assert.throws(() => pd.analizar({
    ...base, combinar: 'producto',
    etapas: [{ nombre: 'A', rendimientos: [-1, 2] }, { nombre: 'B', rendimientos: [1, 1] }],
  }), /no pueden ser negativos/);
});

test('asignación por demanda: valida precio y probabilidades', () => {
  const etapas = [
    { nombre: 'C1', maximo: 1, distribucion: [{ demanda: 1, probabilidad: 1 }] },
    { nombre: 'C2', maximo: 1, distribucion: [{ demanda: 1, probabilidad: 1 }] },
  ];
  assert.doesNotThrow(() => pd.analizar({ tipo: 'asignacion', recurso: 2, fuente: 'demanda', precio: 3, etapas }));
  assert.throws(() => pd.analizar({ tipo: 'asignacion', recurso: 2, fuente: 'demanda', etapas }), /precio de venta/);
  assert.throws(() => pd.analizar({
    tipo: 'asignacion', recurso: 2, fuente: 'demanda', precio: 3,
    etapas: [{ nombre: 'C1', distribucion: [{ demanda: 1, probabilidad: 0.5 }] }, etapas[1]],
  }), /deben sumar 1/);
  assert.throws(() => pd.analizar({
    tipo: 'asignacion', recurso: 2, fuente: 'demanda', precio: 3,
    etapas: [{ nombre: 'C1', distribucion: [{ demanda: 1, probabilidad: 1.5 }] }, etapas[1]],
  }), /entre 0 y 1/);
});

// ---------- Mochila ----------

test('mochila: el barco de 4 toneladas deja un ingreso máximo de 62', () => {
  const r = pd.analizar({
    tipo: 'mochila', capacidad: 4,
    articulos: [
      { nombre: 'Artículo 1', peso: 2, ingreso: 31 },
      { nombre: 'Artículo 2', peso: 3, ingreso: 47 },
      { nombre: 'Artículo 3', peso: 1, ingreso: 14 },
    ],
  });
  casi(r.valorOptimo, 62);
  assert.deepEqual(r.carga, [{ nombre: 'Artículo 1', unidades: 2, peso: 4, ingreso: 62 }]);
  assert.equal(r.pesoUsado, 4);
  assert.equal(r.capacidadSobrante, 0);
});

test('mochila: respeta el máximo de unidades por artículo', () => {
  const r = pd.analizar({
    tipo: 'mochila', capacidad: 4,
    articulos: [
      { nombre: 'A', peso: 2, ingreso: 31, maximo: 1 },
      { nombre: 'B', peso: 3, ingreso: 47 },
      { nombre: 'C', peso: 1, ingreso: 14 },
    ],
  });
  casi(r.valorOptimo, 61);                 // 1 de B (47) + 1 de C (14)
  assert.equal(r.politica[0].decision, 0);
});

test('mochila: el peso total cargado nunca supera la capacidad', () => {
  const r = pd.analizar({
    tipo: 'mochila', capacidad: 7,
    articulos: [{ nombre: 'A', peso: 3, ingreso: 10 }, { nombre: 'B', peso: 4, ingreso: 14 }, { nombre: 'C', peso: 5, ingreso: 17 }],
  });
  const peso = r.carga.reduce((a, c) => a + c.peso, 0);
  assert.ok(peso <= 7);
  assert.equal(peso + r.capacidadSobrante, 7);
  casi(r.valorOptimo, r.carga.reduce((a, c) => a + c.ingreso, 0));
});

test('mochila: errores de validación', () => {
  assert.throws(() => pd.analizar({ tipo: 'mochila', capacidad: 4, articulos: [] }), /al menos un artículo/);
  assert.throws(() => pd.analizar({ tipo: 'mochila', capacidad: 0, articulos: [{ peso: 1, ingreso: 1 }] }), /mayor que 0/);
  assert.throws(() => pd.analizar({ tipo: 'mochila', capacidad: 4, articulos: [{ nombre: 'A', peso: 0, ingreso: 1 }] }), /peso de A/);
  assert.throws(() => pd.analizar({ tipo: 'mochila', capacidad: 4, articulos: [{ nombre: 'A', peso: 1.5, ingreso: 1 }] }), /entero/);
  assert.throws(() => pd.analizar({ tipo: 'mochila', capacidad: 4, articulos: [{ nombre: 'A', peso: 1, ingreso: -1 }] }), /no puede ser negativo/);
});

// ---------- General ----------

test('analizar: exige un tipo válido', () => {
  assert.throws(() => pd.analizar(null), /vacíos/);
  assert.throws(() => pd.analizar({}), /ruta, asignacion o mochila/);
  assert.throws(() => pd.analizar({ tipo: 'otro' }), /ruta, asignacion o mochila/);
});

test('el principio de optimalidad se cumple: la política óptima reconstruye el valor óptimo', () => {
  [CIENTIFICOS, LECHE].forEach((caso) => {
    const r = pd.analizar(caso);
    const combinar = caso.combinar === 'producto'
      ? (a, b) => a * b
      : (a, b) => a + b;
    const inicial = caso.combinar === 'producto' ? 1 : 0;
    casi(r.politica.reduce((a, p) => combinar(a, p.valor), inicial), r.valorOptimo, 1e-9);
    // Cada etapa usa lo que dejó la anterior
    r.politica.forEach((p, i) => {
      if (i > 0) assert.equal(p.disponibleAntes, r.politica[i - 1].disponibleDespues);
      assert.equal(p.disponibleDespues, p.disponibleAntes - p.consumo);
    });
  });
});
