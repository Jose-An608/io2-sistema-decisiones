// =====================================================
// ejemplosPronosticos.js - Casos de práctica del módulo Pronósticos
// Los cuatro primeros son los ejemplos resueltos en las diapositivas del curso;
// los dos últimos son los casos de regresión de la segunda parte del tema.
// =====================================================

// Construye las observaciones de una serie a partir de etiquetas y valores
const serie = (etiquetas, valores) => valores.map((valor, i) => ({ etiqueta: etiquetas[i], valor }));

// Etiquetas de años consecutivos
const anios = (desde, n) => Array.from({ length: n }, (_, i) => String(desde + i));

// Etiquetas de trimestres: 2018-T1, 2018-T2, ...
const trimestres = (desde, nAnios) => {
  const lista = [];
  for (let a = 0; a < nAnios; a++) for (let t = 1; t <= 4; t++) lista.push(`${desde + a}-T${t}`);
  return lista;
};

module.exports = [
  {
    nombre: 'Ejemplo: litros de nafta por semana (suavización)',
    descripcion: 'Ejemplo de clase. Serie estable de 12 semanas. Con promedios móviles de orden 3 el pronóstico de la semana 13 es 19; con suavización exponencial y α = 0.2 es 19.18.',
    tipo: 'serie',
    variable: 'Litros (miles)',
    metodo: 'suavizacion_exponencial',
    alfa: 0.2,
    k: 3,
    pesos: [1, 2, 3],
    periodosFuturos: 1,
    observaciones: serie(
      Array.from({ length: 12 }, (_, i) => `Semana ${i + 1}`),
      [17, 21, 19, 23, 18, 16, 20, 18, 22, 20, 15, 22],
    ),
  },
  {
    nombre: 'Ejemplo: ventas de bicicletas (tendencia)',
    descripcion: 'Ejemplo de clase. Diez años con tendencia creciente. La recta ajustada es T = 20.4 + 1.1·t y la proyección del año 11 es 32.5 miles de unidades.',
    tipo: 'serie',
    variable: 'Ventas (miles)',
    metodo: 'tendencia',
    periodosFuturos: 1,
    observaciones: serie(anios(1, 10).map((a) => `Año ${a}`), [21.6, 22.9, 25.5, 21.9, 23.9, 27.5, 31.5, 29.7, 28.6, 31.4]),
  },
  {
    nombre: 'Ejemplo: ventas de Comex S.A. (semipromedios)',
    descripcion: 'Ejemplo de clase con datos pares: seis años divididos en dos mitades. Yc = 433,333.33 + 44,444.44·x, con x = 3 el pronóstico de 2021 es S/. 566,666.67. Si se quita el año 2015 quedan datos impares y el pronóstico es S/. 538,800.',
    tipo: 'serie',
    variable: 'Ventas (S/.)',
    metodo: 'semipromedios',
    periodosFuturos: 1,
    observaciones: serie(anios(2015, 6), [220000, 330000, 350000, 410000, 440000, 450000]),
  },
  {
    nombre: 'Ejemplo: ventas de televisores (estacional)',
    descripcion: 'Ejemplo de clase. Dieciséis trimestres con tendencia y estacionalidad. Índices estacionales 0.93, 0.84, 1.09 y 1.14; la tendencia desestacionalizada es T = 5.10 + 0.148·t.',
    tipo: 'serie',
    variable: 'Ventas (miles)',
    metodo: 'estacional',
    longitudEstacion: 4,
    periodosFuturos: 4,
    observaciones: serie(trimestres(2018, 4),
      [4.8, 4.1, 6.0, 6.5, 5.8, 5.2, 6.8, 7.4, 6.0, 5.6, 7.5, 7.8, 6.3, 5.9, 8.0, 8.4]),
  },
  {
    nombre: 'Ejemplo: ventas de Novak Corporation (regresión múltiple)',
    descripcion: 'Ejemplo de clase. Las ventas se explican por el ingreso personal disponible y la tasa de desempleo (2000-2016). Con un ingreso de 1185 y una tasa de 7.8, el pronóstico de 2017 es de unos 32.5 millones.',
    tipo: 'regresion',
    dependiente: 'Ventas (millones)',
    variables: ['Ingreso personal', 'Tasa de desempleo'],
    filas: [
      [336.1, 5.5, 8], [349.4, 5.5, 8.2], [362.9, 6.7, 8.5], [383.9, 5.5, 9.2], [402.8, 5.7, 10.2],
      [437, 5.2, 11.4], [472.2, 4.5, 12.8], [510.4, 3.8, 13.6], [544.5, 3.8, 14.6], [588.1, 3.6, 16.4],
      [630.4, 3.5, 17.8], [685.9, 4.9, 18.6], [742.8, 5.9, 20], [801.3, 5.6, 21.9], [903.1, 4.9, 24.9],
      [983.6, 5.6, 27.3], [1076.7, 8.5, 29.1],
    ].map((f) => ({ y: f[2], x: [f[0], f[1]] })),
    predicciones: [[1185, 7.8]],
  },
  {
    nombre: 'Ejemplo: grado de estrés de los trabajadores (regresión múltiple)',
    descripcion: 'Ejemplo de clase. El grado de estrés se explica por el tamaño de la empresa, los años en el puesto, el salario anual y la edad del trabajador (15 observaciones).',
    tipo: 'regresion',
    dependiente: 'Grado de estrés',
    variables: ['Tamaño de la empresa', 'Años en el puesto', 'Salario anual', 'Edad'],
    filas: [
      [812, 15, 30, 38, 101], [334, 8, 20, 52, 60], [377, 5, 20, 27, 10], [303, 10, 54, 36, 27],
      [505, 13, 52, 34, 89], [401, 4, 27, 45, 60], [177, 6, 26, 50, 16], [598, 9, 52, 60, 184],
      [412, 16, 34, 44, 34], [127, 2, 28, 39, 17], [601, 8, 42, 41, 78], [297, 11, 84, 58, 141],
      [205, 4, 31, 51, 11], [603, 5, 38, 63, 104], [484, 8, 41, 30, 76],
    ].map((f) => ({ y: f[4], x: f.slice(0, 4) })),
    predicciones: [[302, 9, 44, 42], [351, 8, 65, 62], [381, 9, 52, 53]],
  },
];
