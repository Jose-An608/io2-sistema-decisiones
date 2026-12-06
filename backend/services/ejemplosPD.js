// =====================================================
// ejemplosPD.js - Casos de práctica del módulo Programación dinámica
// Los dos ejemplos probabilísticos (científicos y repartidor de leche) son
// los resueltos en las diapositivas del curso. Los deterministas son los casos
// clásicos del temario: ruta más corta por etapas, mochila y asignación de recursos.
// =====================================================

const A = (desde, hasta, distancia) => ({ desde, hasta, distancia });

module.exports = [
  {
    nombre: 'Ejemplo: ruta más corta por etapas (diligencia)',
    descripcion: 'Caso clásico de PD determinista: una red de 4 etapas entre A y J. La ruta más corta mide 11 y pasa por A-C-E-H-J. Se puede resolver con recursión hacia atrás o hacia adelante y da el mismo resultado.',
    tipo: 'ruta',
    objetivo: 'min',
    sentido: 'atras',
    origen: 'A',
    destino: 'J',
    arcos: [
      A('A', 'B', 2), A('A', 'C', 4), A('A', 'D', 3),
      A('B', 'E', 7), A('B', 'F', 4), A('B', 'G', 6),
      A('C', 'E', 3), A('C', 'F', 2), A('C', 'G', 4),
      A('D', 'E', 4), A('D', 'F', 1), A('D', 'G', 5),
      A('E', 'H', 1), A('E', 'I', 4),
      A('F', 'H', 6), A('F', 'I', 3),
      A('G', 'H', 3), A('G', 'I', 3),
      A('H', 'J', 3), A('I', 'J', 4),
    ],
  },
  {
    nombre: 'Ejemplo: carga de un barco (mochila)',
    descripcion: 'Caso de clase. Un barco de 4 toneladas puede cargarse con tres artículos de pesos 2, 3 y 1 Tm e ingresos 31, 47 y 14 (miles). El objetivo es maximizar el ingreso total.',
    tipo: 'mochila',
    objetivo: 'max',
    capacidad: 4,
    articulos: [
      { nombre: 'Artículo 1', peso: 2, ingreso: 31 },
      { nombre: 'Artículo 2', peso: 3, ingreso: 47 },
      { nombre: 'Artículo 3', peso: 1, ingreso: 14 },
    ],
  },
  {
    nombre: 'Ejemplo: asignación de 3 personas a 3 tareas',
    descripcion: 'Caso de clase de asignación de recursos. Se reparten 3 trabajadores entre las tareas A, B y C, con un máximo de 2 por tarea, para maximizar la utilidad total.',
    tipo: 'asignacion',
    objetivo: 'max',
    combinar: 'suma',
    fuente: 'tabla',
    recurso: 3,
    etapas: [
      { nombre: 'Tarea A', maximo: 2, rendimientos: [0, 30, 45] },
      { nombre: 'Tarea B', maximo: 2, rendimientos: [0, 20, 35] },
      { nombre: 'Tarea C', maximo: 2, rendimientos: [0, 25, 40] },
    ],
  },
  {
    nombre: 'Ejemplo: asignación de científicos (PD probabilística)',
    descripcion: 'Ejemplo 1 de clase. Se asignan 2 científicos adicionales a tres equipos para minimizar la probabilidad de que los tres fracasen. Como las probabilidades se multiplican, el resultado óptimo es 0.06 asignando 1 científico al equipo A y 1 al equipo C.',
    tipo: 'asignacion',
    objetivo: 'min',
    combinar: 'producto',
    fuente: 'tabla',
    recurso: 2,
    etapas: [
      { nombre: 'Equipo A', maximo: 2, rendimientos: [0.40, 0.20, 0.15] },
      { nombre: 'Equipo B', maximo: 2, rendimientos: [0.60, 0.40, 0.20] },
      { nombre: 'Equipo C', maximo: 2, rendimientos: [0.80, 0.50, 0.30] },
    ],
  },
  {
    nombre: 'Ejemplo: repartidor de leche (PD probabilística)',
    descripcion: 'Ejemplo 2 de clase. Se reparten 6 galones entre tres clientes con demanda aleatoria. Cada galón vendido deja 2 y cada galón sobrante 0.5. El ingreso esperado máximo es 9.75 repartiendo 1, 3 y 2 galones.',
    tipo: 'asignacion',
    objetivo: 'max',
    combinar: 'suma',
    fuente: 'demanda',
    recurso: 6,
    precio: 2,
    sobrante: 0.5,
    etapas: [
      {
        nombre: 'Cliente 1',
        maximo: 3,
        distribucion: [{ demanda: 1, probabilidad: 0.6 }, { demanda: 2, probabilidad: 0 }, { demanda: 3, probabilidad: 0.4 }],
      },
      {
        nombre: 'Cliente 2',
        maximo: 3,
        distribucion: [{ demanda: 1, probabilidad: 0.5 }, { demanda: 2, probabilidad: 0.1 }, { demanda: 3, probabilidad: 0.4 }],
      },
      {
        nombre: 'Cliente 3',
        maximo: 3,
        distribucion: [{ demanda: 1, probabilidad: 0.4 }, { demanda: 2, probabilidad: 0.3 }, { demanda: 3, probabilidad: 0.3 }],
      },
    ],
  },
];
