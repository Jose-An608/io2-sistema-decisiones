# Sistema de apoyo a la toma de decisiones · Investigación Operativa II

Aplicación web que integra seis técnicas de Investigación Operativa en un solo sistema:

| Módulo | Qué resuelve |
|---|---|
| **PERT/CPM** | Ruta crítica, holguras, tiempos esperados y probabilidad de terminar en plazo, diagrama de red, Gantt y seguimiento de avance |
| **Inventarios** | EOQ, punto de reorden, stock de seguridad, revisión continua vs. periódica, clasificación ABC, movimientos, órdenes de pedido y alertas |
| **Teoría de decisiones** | Maximax, Maximin, Hurwicz, Laplace, Savage, VME, VEIP y árboles de decisión con roll-back |
| **Teoría de colas** | Modelos M/M/1, M/G/1, M/M/s y M/M/1/N: utilización, P0, Pn, L, Lq, W, Wq, costo total y comparación del número de servidores |
| **Pronósticos** | Promedios móviles simples y ponderados, suavización exponencial, proyección de la tendencia, semipromedios, índices estacionales y regresión lineal simple y múltiple |
| **Programación dinámica** | Ruta más corta por etapas (recursión hacia atrás y hacia adelante), asignación de recursos determinista y probabilística, y problema de la mochila |

**Stack:** HTML + CSS + JavaScript (frontend) · Node.js + Express (backend) · SQL Server (`mssql`) · Chart.js (gráficos).

**Sistema en línea:** https://io2-sistema-decisiones.onrender.com

> Universidad Nacional Jorge Basadre Grohmann (UNJBG) · Ingeniería de Sistemas · Investigación Operativa II

---

## Capturas

| Decisiones: matriz de pagos | Decisiones: árbol |
|---|---|
| ![Matriz](docs/img/dec_matriz.png) | ![Árbol](docs/img/dec_arbol.png) |

| Inventarios: alertas | Inventarios: análisis EOQ |
|---|---|
| ![Alertas](docs/img/inv_alertas.png) | ![EOQ](docs/img/inv_analisis.png) |

| Inventarios: ABC | PERT: resultados |
|---|---|
| ![ABC](docs/img/inv_abc.png) | ![PERT](docs/img/pert_resultados.png) |

| PERT: red de actividades | PERT: Gantt |
|---|---|
| ![Red](docs/img/pert_red.png) | ![Gantt](docs/img/pert_gantt.png) |

---

## Requisitos

- [Node.js](https://nodejs.org) 18 o superior (probado con 22)
- SQL Server (Express/Developer/LocalDB) y SQL Server Management Studio (SSMS)
- Con autenticación de Windows: *ODBC Driver 18 for SQL Server* (el paquete opcional `msnodesqlv8` lo usa)

## Instalación

```bash
git clone <url-del-repositorio>
cd io2-sistema-decisiones
npm install
```

1. **Configurar el entorno**: copiar `.env.example` a `.env` y ajustar `DB_SERVER`, `DB_NAME` y el tipo de autenticación.
   - `DB_AUTH=windows` (por defecto): no requiere usuario ni contraseña.
   - `DB_AUTH=sql`: completar `DB_USER` y `DB_PASS`.
2. **Crear la base de datos**: abrir en SSMS y ejecutar **en este orden** los scripts de `database/`:

   | Orden | Script | Contenido |
   |---|---|---|
   | 1 | `00_create_database.sql` | Crea la base `IO2_Sistema` |
   | 2 | `01_schema_pert.sql` | Tablas de PERT/CPM |
   | 3 | `02_schema_inventario.sql` | Tablas de Inventarios |
   | 4 | `03_schema_decisiones.sql` | Tablas de Decisiones |
   | 5 | `04_schema_colas.sql` | Tabla de Teoría de colas |
   | 6 | `05_schema_pronosticos.sql` | Tablas de Pronósticos |
   | 7 | `06_schema_pd.sql` | Tablas de Programación dinámica |
   | 8 | `99_seed_data.sql` | Datos de ejemplo (opcional, recomendado) |

3. **Iniciar el servidor**:

   ```bash
   npm run dev     # con recarga automática
   npm start       # modo normal
   ```

4. Abrir **http://localhost:3000**. Comprobación rápida de la API: http://localhost:3000/api/health

## Despliegue en la nube

**Aplicación publicada:** https://io2-sistema-decisiones.onrender.com  
Comprobación de la conexión con la base de datos: https://io2-sistema-decisiones.onrender.com/api/health

> Nota: el plan gratuito de Render suspende el servicio tras 15 minutos sin uso; la primera visita después de una pausa puede tardar cerca de un minuto en responder.

El proyecto incluye `render.yaml` para desplegar la aplicación en **Render** con la base de datos en **Azure SQL**. Guía paso a paso: [`docs/despliegue.md`](docs/despliegue.md). Para cargar los datos en la nube se usa `database/cloud_todo_en_uno.sql`.

## Pruebas

```bash
npm test
```

Ejecuta 233 pruebas (`node --test`) de los algoritmos y de los controladores (con la base de datos simulada, no requiere SQL Server). También corren en GitHub Actions en cada push (`.github/workflows/test.yml`).

## Estructura del proyecto

```
├── backend/
│   ├── server.js            # Express: API + archivos estáticos
│   ├── config/              # conexión a SQL Server
│   ├── routes/              # rutas por módulo
│   ├── controllers/         # validación y acceso a datos
│   ├── services/            # algoritmos puros (criterios, árbol, EOQ, ABC, CPM, colas, pronósticos, regresión, PD...)
│   └── tests/               # pruebas automáticas
├── database/                # scripts SQL numerados
├── frontend/
│   ├── index.html           # portal
│   ├── pages/               # una página por módulo
│   ├── css/  js/            # estilos y lógica (common + un directorio por módulo)
└── docs/                    # manual, evidencias, informe, imágenes
```

## API (resumen)

Todas las respuestas tienen la forma `{ ok: true, ... }` o `{ ok: false, error }`.

**Decisiones** `/api/decisiones`
`GET /` · `POST /calcular` · `POST /` · `GET /:id` · `GET /:id/analisis` · `PUT /:id` · `DELETE /:id`
`GET /arboles` · `GET /arboles/ejemplo` · `POST /arboles/calcular` · `POST /arboles` · `GET|PUT|DELETE /arboles/:id`

**Colas** `/api/colas`
`GET /` · `GET /ejemplos` · `POST /calcular` · `POST /` · `GET /:id` · `PUT /:id` · `DELETE /:id`

**Pronósticos** `/api/pronosticos`
`GET /` · `GET /ejemplos` · `POST /calcular` · `POST /comparar` · `POST /regresion` · `POST /` · `GET /:id` · `PUT /:id` · `DELETE /:id`

**Programación dinámica** `/api/pd`
`GET /` · `GET /ejemplos` · `POST /calcular` · `POST /` · `GET /:id` · `PUT /:id` · `DELETE /:id`

**Inventario** `/api/inventario`
`/proveedores` (CRUD) · `/productos` (CRUD) · `GET /productos/:id/analisis` · `POST /calcular` · `GET /abc?corteA=80&corteB=95` · `GET /alertas` · `/movimientos` · `/ordenes` · `POST /ordenes/:id/recibir`

**PERT/CPM** `/api/pert`
`GET /` · `POST /calcular` · `POST /` · `GET /:id` · `GET /:id/analisis?plazo=&probabilidad=&dia=` · `PUT /:id/seguimiento` · `PUT /:id` · `DELETE /:id`

## Fórmulas implementadas

- **PERT:** `te = (o + 4m + p) / 6`, `σ² = ((p − o) / 6)²`, `z = (plazo − Te) / σ`, `P = Φ(z)`.
- **CPM:** pasada hacia adelante (ES, EF) y hacia atrás (LS, LF); holgura = LS − ES; ruta crítica = holgura 0.
- **EOQ:** `H = i·c + a`, `Q* = √(2DS/H)`, `N = D/Q*`, `CT = D·c + (D/Q)S + (Q/2)H`.
- **Reorden:** `SS = z·σd·√L`, `ROP = d·L + SS`; revisión periódica `M = d(T+L) + z·σd·√(T+L)`.
- **Colas:** `ρ = λ/(sμ)`; M/M/1: `Lq = λ²/(μ(μ−λ))`, `L = λ/(μ−λ)`; M/G/1: `Lq = (λ²σ² + ρ²) / (2(1−ρ))`; M/M/s: `P0 = [Σ(a^n/n!) + a^s/(s!(1−ρ))]⁻¹` con `a = λ/μ`; M/M/1/N: `Pn = N!/(N−n)!·(λ/μ)ⁿ·P0`; en todos `W = L/λ`, `Wq = Lq/λ`; costo `Ctotal = h·(Cs·s + Cw·L)`.
- **Pronósticos:** promedios móviles `F(t+1) = (Y(t) + … + Y(t−k+1)) / k`; suavización exponencial `F(t+1) = α·Y(t) + (1−α)·F(t)`; mínimos cuadrados `b = (nΣxy − ΣxΣy) / (nΣx² − (Σx)²)`, `a = (Σy − bΣx)/n`; semipromedios `Yc = a + b·x`; índice estacional = razón al promedio móvil centrado, normalizada a promedio 1.00; errores `ME`, `MAD`, `MSE`, `RMSE`, `MAPE`.
- **Programación dinámica:** principio de optimalidad de Bellman, `f(n, s) = óptimo sobre x de [contribución(x) ∘ f(n+1, s − consumo(x))]`, con ∘ = suma (utilidades, costos) o producto (probabilidades). Ruta más corta: `f(i) = mín [d(i, j) + f(j)]` hacia atrás, o `g(j) = mín [g(i) + d(i, j)]` hacia adelante. Mochila: `f(i, s) = máx [m·r + f(i+1, s − m·w)]`. Valor esperado con demanda aleatoria: `i(x) = Σ p(d)·[precio·mín(d, x) + rescate·(x − mín(d, x))]`.
- **Regresión:** MCO `β = (X'X)⁻¹X'Y`, `R² = SCR/SCT`, `R²aj`, error estándar de cada coeficiente, prueba t por coeficiente y prueba F global.
- **Decisiones:** Hurwicz `α·máx + (1−α)·mín`, Laplace (promedio), Savage (matriz de arrepentimiento), `VME`, `VEIP = VEcIP − VME`.

## Validación

Los resultados se contrastaron con cálculos manuales (casos clásicos: Thompson Lumber → 49,200 vs 40,000; red PERT de ejemplo → 18 días, P(≤20)=85.94 %, etc.) y, en colas, con los ejercicios de clase resueltos en POM-QM (M/M/1: Lq = 4.17; M/M/s con 4 servidores: Lq = 1.43, Wq = 46.5 min). En pronósticos se reprodujeron los ejemplos de las diapositivas: suavización exponencial α = 0.2 → F13 = 19.18; tendencia de bicicletas → T = 20.4 + 1.1·t; semipromedios → S/. 566,666.67 (datos pares) y S/. 538,800 (impares); índices estacionales 0.93, 0.84, 1.09 y 1.14. En programación dinámica se reprodujeron los dos ejemplos probabilísticos de clase: asignación de científicos (0.06) y repartidor de leche (9.75), además de los casos deterministas de ruta más corta y mochila. Ver [`docs/evidencias_pruebas/validacion.md`](docs/evidencias_pruebas/validacion.md).

## Documentación

- [Manual de usuario](docs/manual_usuario.md)
- [Evidencias de validación](docs/evidencias_pruebas/validacion.md)
- Informe técnico: `docs/informe/Informe_Tecnico.docx`

## Autor

Proyecto académico grupal · Investigación Operativa II · Docente: MSc. Manuel Yuri Apaza Valencia.

- Dante Vicente Alvarez Tapia
- Alexander Fermin Chicalla Garcia
- Cristian Chura Peralta
- Jose Antonio Vilcanqui Chambi
- Brayhan Deyvid Quispe Cama
