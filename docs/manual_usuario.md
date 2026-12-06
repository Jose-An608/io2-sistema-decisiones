# Manual de usuario

Sistema de apoyo a la toma de decisiones · Investigación Operativa II

## 1. Primeros pasos

1. **Sistema en línea**: abrir **https://io2-sistema-decisiones.onrender.com**. Al usar el plan gratuito, el servicio se suspende tras 15 minutos sin uso y la primera visita puede tardar cerca de un minuto en cargar; esperar sin recargar la página.
2. **Instalación local** (opcional): tener el servidor en marcha (`npm start`) y la base de datos creada (ver `README.md`), y abrir **http://localhost:3000**.
3. El portal muestra seis tarjetas: **PERT/CPM**, **Inventarios**, **Teoría de decisiones**, **Teoría de colas**, **Pronósticos** y **Programación dinámica**.
4. Cada módulo tiene su propia página; el enlace superior permite volver al portal.

**Convenciones generales**

- Los resultados se **recalculan solos** unos instantes después de cambiar un dato; no hay botón "Calcular".
- Se puede trabajar **sin guardar**: guardar solo es necesario para conservar el caso en la base de datos.
- **Imprimir informe** abre el diálogo de impresión con una versión limpia (sirve para "Guardar como PDF").
- Los mensajes en rojo indican datos inválidos (por ejemplo, probabilidades que no suman 1); corregirlos y el cálculo continúa.

---

## 2. Módulo Teoría de decisiones

Dos pestañas: **Matriz de pagos** y **Árbol de decisión**.

### 2.1 Matriz de pagos

![Matriz de pagos](img/dec_matriz.png)

1. **Problema**: escribir el nombre, elegir si se **maximizan beneficios** o se **minimizan costos**, y definir el coeficiente de optimismo **α** (0 a 1) para Hurwicz.
2. **Matriz de pagos**:
   - Cada **columna** es un estado de la naturaleza; indicar su **probabilidad** (deben sumar 1 para VME y VEIP).
   - Cada **fila** es una alternativa; pulsar **+ Alternativa** para añadir más y completar los pagos.
   - Se pueden agregar o quitar estados de la naturaleza con los controles de la cabecera.
3. **Resultados**: para cada criterio (Maximax, Maximin, Hurwicz, Laplace, VME) se marca la alternativa recomendada. También se muestran la **matriz de arrepentimiento (Savage)** y la **información perfecta** (VEcIP, VEIP).
4. **Guardar** para almacenar; **Nueva** para empezar de cero; **Eliminar** borra el caso cargado.

### 2.2 Árbol de decisión

![Árbol de decisión](img/dec_arbol.png)

El árbol **no se escribe a mano**: se genera automáticamente a partir de la pestaña **Matriz de pagos**.

- **Generación automática**: al abrir la pestaña, el sistema construye un árbol de un nivel (decisión → azar → pagos) con las alternativas, los estados de la naturaleza, sus probabilidades y los pagos de la matriz. Para cambiar datos, se edita la matriz y se vuelve a esta pestaña; el botón **Actualizar desde la matriz** lo regenera en el momento.
- **Cargar ejemplo** carga el caso clásico *Thompson Lumber* (estudio de mercado con decisión secuencial), que se puede consultar y guardar.
- **Guardar**, **Eliminar** e **Imprimir informe** funcionan igual que en la matriz.

**Evaluación**: muestra el valor esperado del árbol, la lista de **decisiones óptimas** y el diagrama: línea gruesa = rama óptima, línea punteada con doble corte `//` = alternativa descartada; el número bajo cada nodo es su valor esperado (roll-back).

---

## 3. Módulo Inventarios

Pestañas: **Alertas · Productos · Análisis EOQ · Clasificación ABC · Movimientos y pedidos · Proveedores**.

### 3.1 Proveedores
Registrar el nombre y el plazo de entrega habitual. Un proveedor con productos asociados no puede eliminarse.

### 3.2 Productos
1. **Nuevo producto**: código, nombre, proveedor, demanda anual **D**, costo de pedir **S**, costo unitario **c**, tasa de mantenimiento **i** (%) y costo fijo de almacenar **a**, plazo de entrega **L** (días), desviación estándar diaria **σd**, nivel de servicio (%), período de revisión **T** y días del año.
2. **Guardar producto**. En la tabla **Productos registrados** se puede editar o eliminar.
3. **Analizar estos datos** envía el producto a la pestaña de análisis.

### 3.3 Análisis EOQ

![Análisis EOQ](img/inv_analisis.png)

Muestra:
- **Resultados principales**: Q\*, número de pedidos N, tiempo entre pedidos T, costo total, stock de seguridad (SS) y punto de reorden (ROP).
- **Desarrollo de las fórmulas** paso a paso con los valores sustituidos (útil para el informe).
- **Costos anuales**: pedido, mantenimiento y compra.
- **Revisión continua (Q, R) frente a revisión periódica (T, M)**: costos totales y cuál política conviene.
- **Gráficos**: costo total según el tamaño de pedido (mínimo en Q\*) y nivel de inventario en diente de sierra.

También puede introducir datos sin guardar el producto y ver el resultado al instante.

### 3.4 Clasificación ABC

![Clasificación ABC](img/inv_abc.png)

Ordena los productos por **valor anual de consumo** (D × c) y los clasifica en A, B o C según los cortes acumulados (por defecto 80 % y 95 %, modificables). Incluye el gráfico de Pareto.

### 3.5 Movimientos y pedidos
- **Registrar movimiento**: entrada o salida de stock de un producto, con cantidad y nota. El stock actual es la suma de los movimientos.
- **Generar pedido al proveedor**: elegir producto y cantidad (se sugiere Q\*). El pedido queda **pendiente / en camino**.
- En **Pedidos**, pulsar **Recibir** cuando llegue la mercadería: se crea automáticamente el movimiento de entrada y el stock se actualiza.

### 3.6 Alertas

![Alertas](img/inv_alertas.png)

El estado de cada producto se calcula con su stock y su punto de reorden:

| Estado | Significado |
|---|---|
| **Agotado** | Stock 0 |
| **Riesgo** | El stock no cubre la demanda durante el plazo de entrega |
| **Pedir** | Stock ≤ ROP y no hay pedido en camino |
| **En camino** | Hay un pedido pendiente |
| **OK** | Stock suficiente |

---

## 4. Módulo PERT/CPM

Pestañas: **Planificación** y **Gantt y seguimiento**.

### 4.1 Planificación

![Resultados PERT](img/pert_resultados.png)

1. **Proyecto**: nombre, unidad de tiempo y, opcionalmente, **plazo** objetivo y **probabilidad** deseada.
2. **Actividades** (**+ Agregar actividad**): código, nombre, **predecesoras** (códigos separados por coma) y duración:
   - modo **CPM**: una duración determinística;
   - modo **PERT**: tiempos **optimista (o)**, **más probable (m)** y **pesimista (p)**.
3. Resultados automáticos:
   - **Probabilidad de cumplir el plazo (PERT)**: media, varianza, desviación y probabilidad de terminar en el plazo; también el plazo necesario para la probabilidad deseada.
   - **Tiempos, holguras y ruta crítica**: ES, EF, LS, LF, holgura total y libre; las actividades críticas se resaltan.
   - **Diagrama de red** (nodos de actividad):

     ![Red](img/pert_red.png)

4. Si hay un ciclo en las predecesoras o una predecesora inexistente, se muestra un error indicando la actividad.

### 4.2 Gantt y seguimiento

![Gantt](img/pert_gantt.png)

- **Diagrama de Gantt** con las actividades críticas resaltadas y una línea del **día actual**.
- **Registro del avance real**: indicar el % completado de cada actividad y **Guardar avance**.
- **Avance del proyecto**: compara el avance **real** con el **planificado** al día elegido (promedio ponderado por duración) y marca cada actividad como *completada, en plazo, adelantada, atrasada, sin iniciar o en curso* (tolerancia de 5 puntos).

---

## 5. Módulo Teoría de colas

Sirve para analizar una línea de espera (cajas de un banco o supermercado, un cajero automático, máquinas que se averían) y decidir cuántos servidores conviene tener.

### 5.1 Datos del sistema

1. **Nombre y descripción** del escenario (el nombre es necesario solo para guardar).
2. **Modelo**:
   - **Modelo básico (M/M/1)**: un servidor; llegadas de Poisson y servicio exponencial. Requiere λ < μ.
   - **Modelo generalizado (M/G/1)**: un servidor con servicio no exponencial; se ingresa además la desviación estándar **σ** del tiempo de servicio.
   - **S servidores idénticos (M/M/s)**: una cola atendida por **s** servidores iguales. Requiere λ < s·μ.
   - **Población finita (M/M/1/N)**: un servidor y **N** clientes posibles; aquí **λ es la tasa de cada cliente** que está fuera del sistema.
3. **Unidad de tiempo** (segundo, minuto, hora o día): λ y μ deben estar expresados en esa unidad (por ejemplo, clientes por hora).
4. **Datos**: tasa de llegadas **λ**, tasa de servicio **μ** y, según el modelo, **s**, **σ** o **N**. El sistema indica con un mensaje si los datos no son válidos o si el sistema no es estable (la cola crecería sin límite).
5. **Costos (opcional)**: costo de cada servidor por unidad de tiempo **Cs**, costo de espera por cliente y unidad de tiempo **Cw**, y las unidades de tiempo que trabaja el sistema **h** (vacío = 1).

### 5.2 Resultados

Se calculan solos al cambiar un dato:

- **Utilización (ρ)**, **P₀** (sistema vacío), **L** y **Lq** (clientes en el sistema y en la cola), **W** y **Wq** (tiempo en el sistema y en la cola, con su equivalencia en minutos, segundos u horas).
- **Interpretación** en palabras, igual que las conclusiones de los ejercicios de clase.
- **Probabilidad de n clientes** (tabla y gráfico) en los modelos M/M/1, M/M/s y M/M/1/N. En M/G/1 solo se conoce P₀ = 1 − ρ.
- Si se ingresaron costos: **costo de los servidores**, **costo de la espera** y **costo total** = h · (Cs · s + Cw · L).
- En M/M/1 y M/M/s, una **tabla de comparación** con distintos números de servidores: marca el escenario **Actual** y el de **Menor costo**, que es el equilibrio entre pagar más servidores y hacer esperar menos a los clientes.

### 5.3 Escenarios y casos de práctica

- **Casos de práctica**: carga cuatro ejemplos, uno por modelo. El cajero automático (M/M/1) y la tienda por departamentos (M/M/s) son los ejercicios vistos en clase y reproducen los resultados de POM-QM.
- **Guardar**, **Nuevo**, **Eliminar** e **Imprimir informe** funcionan igual que en los otros módulos.

---

## 6. Módulo Pronósticos

Estima las ventas o la demanda de periodos futuros a partir de datos históricos. Tiene dos pestañas: **Serie de tiempo** y **Regresión**.

### 6.1 Serie de tiempo

1. **Datos históricos**: escribir el nombre, el nombre de la variable (por ejemplo, "Ventas (miles)") y cuántos periodos se quieren pronosticar. La tabla admite una etiqueta por periodo (2015, Semana 3, 2020-T1...). Con **+ Periodo** se añaden filas y con **×** se quitan. El recuadro **Pegar datos** reemplaza la tabla con valores copiados de Excel: un valor por línea, o `etiqueta, valor`.
2. **Método**: al elegirlo se muestran solo sus parámetros y una explicación breve.
   - **Promedios móviles simples**: promedio de las últimas **k** observaciones. Para series estables.
   - **Promedios móviles ponderados**: cada observación lleva un peso; el primero es el del dato más antiguo.
   - **Suavización exponencial**: `F(t+1) = α·Y(t) + (1 − α)·F(t)`. Un α pequeño reacciona poco al ruido; uno grande se ajusta más rápido.
   - **Proyección de la tendencia**: recta `Y = a + b·t` por mínimos cuadrados. Para series que crecen o decrecen.
   - **Semipromedios**: divide la serie en dos mitades; con datos impares el valor central se reparte entre ambas.
   - **Estacional**: calcula un índice por estación (razón al promedio móvil centrado), desestacionaliza, ajusta la tendencia y vuelve a aplicar el índice. Hay que indicar cuántos periodos tiene una estación (4 trimestres, 12 meses).
3. **Resultados** (se recalculan solos):
   - Pronóstico del siguiente periodo y **medidas de error**: ME (sesgo), MAD, MSE, RMSE y MAPE.
   - **Gráfico** con los valores reales y los pronosticados.
   - **Detalle del método**: las sumas y el cálculo de a y b en tendencia; los semipromedios paso a paso; y en el estacional la tabla de índices, promedios móviles centrados y datos desestacionalizados.
   - **Tabla de pronósticos y errores** periodo a periodo; las filas de los periodos futuros aparecen resaltadas.
   - **Comparación de métodos**: aplica todos los métodos a los mismos datos y marca el de menor MAD. También indica el α que minimiza el MSE.

### 6.2 Regresión

1. **Datos**: nombre de la variable dependiente (Y) y una fila por observación. Con **+ Variable X** se añaden variables explicativas (regresión múltiple) y sus nombres se editan en la cabecera de la tabla.
2. **Predicciones** (opcional): valores de las X para los que se quiere estimar Y. Las predicciones incompletas se ignoran.
3. **Resultados**:
   - La **ecuación estimada** y el **R²**, el R² ajustado, la correlación (solo con una variable), el error estándar y los grados de libertad.
   - **Coeficientes** con su error estándar, su estadístico t y su valor p. Si el valor p es menor que 0.05, la variable aporta al modelo.
   - **Significación global (prueba F)** con la tabla de sumas de cuadrados.
   - **Gráficos** de valores reales frente a estimados y de residuos. Si el modelo es adecuado, los residuos no muestran ningún patrón.

### 6.3 Casos de práctica

**Casos de práctica** carga seis ejemplos resueltos en clase: nafta (suavización), bicicletas (tendencia), Comex S.A. (semipromedios), televisores (estacional), Novak Corporation y grado de estrés (regresión múltiple). **Guardar**, **Nuevo**, **Eliminar** e **Imprimir informe** funcionan igual que en los otros módulos.

---

## 7. Módulo Programación dinámica

Resuelve problemas en los que se decide por etapas, aplicando el principio de optimalidad de Bellman: lo mejor desde la etapa actual depende solo del estado en que se está, no de cómo se llegó a él. Tiene tres pestañas.

### 7.1 Ruta más corta

1. Escribir el **nodo de origen** y el **nodo de destino**, y elegir la **recursión**: hacia atrás (empieza en el destino) o hacia adelante (empieza en el origen). Las dos llegan al mismo resultado; la tabla de cálculos cambia.
2. En **Tramos de la red**, una fila por tramo con su nodo inicial, su nodo final y su distancia. Los tramos deben avanzar siempre hacia el destino: si hay un ciclo, el sistema avisa.
3. Los resultados muestran la distancia óptima, la ruta dibujada nodo por nodo, la tabla de tramos con el acumulado y las **tablas de cada etapa** con todas las opciones evaluadas y la decisión elegida.
4. También se puede buscar la ruta **más larga** cambiando el objetivo.

### 7.2 Asignación de recursos

Sirve tanto para la programación dinámica determinista como para la probabilística.

1. Indicar el **recurso total disponible** (un número entero: personas, científicos, galones, millones a invertir).
2. Elegir cómo se combinan las contribuciones:
   - **Se suman**: utilidades, ingresos o costos.
   - **Se multiplican**: probabilidades. Es el caso de la programación dinámica probabilística, por ejemplo minimizar la probabilidad de que todos los equipos fracasen.
3. Elegir el **objetivo** (maximizar o minimizar) y de dónde sale el rendimiento de cada etapa:
   - **Se conoce**: se escribe en la tabla el rendimiento de asignar 0, 1, 2… unidades a cada etapa.
   - **Demanda aleatoria**: se escribe la distribución de la demanda de cada etapa (con probabilidades que sumen 1) más el ingreso por unidad vendida y el valor de cada unidad sobrante. El sistema calcula el **rendimiento esperado** de cada cantidad y lo muestra en su propia tabla.
4. Los resultados indican cuánto asignar en cada etapa, el valor óptimo y las tablas f(s) de cada etapa, con la celda elegida resaltada.

### 7.3 Mochila

1. Indicar la **capacidad total** (en peso) y, para cada artículo, su **peso unitario** (entero), su **ingreso unitario** y, si lo tiene, el **máximo de unidades**. Si se deja vacío, solo lo limita la capacidad.
2. El resultado dice cuántas unidades de cada artículo cargar, el peso usado y el ingreso máximo, con las tablas de cada etapa.

### 7.4 Casos de práctica

**Casos de práctica** carga cinco ejemplos: la red de la diligencia, la carga de un barco, la asignación de 3 personas a 3 tareas, la asignación de científicos y el repartidor de leche. Los dos últimos son los ejemplos probabilísticos resueltos en clase. **Guardar**, **Nuevo**, **Eliminar** e **Imprimir informe** funcionan igual que en los otros módulos.

---

## 8. Problemas frecuentes

| Problema | Solución |
|---|---|
| La página carga pero no hay datos | Verificar que el servidor está iniciado y abrir `/api/health` |
| `ok:false` con error de conexión | Revisar `.env` (servidor, base, autenticación) y que SQL Server esté en ejecución |
| Los gráficos no aparecen | Los gráficos usan Chart.js desde internet; comprobar la conexión (las tablas y cálculos funcionan igual) |
| "Las probabilidades deben sumar 1" | Ajustar las probabilidades de los estados o de las ramas del nodo de azar |
| "Las variables explicativas están relacionadas entre sí" | En la regresión, dos columnas X son proporcionales; quitar una de ellas |
| "La red tiene un ciclo" | En la ruta más corta, algún tramo retrocede; revisar los nodos de cada fila |
| No se puede eliminar un proveedor/producto | Tiene movimientos u órdenes asociados |
