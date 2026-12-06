# Sistema de apoyo a la toma de decisiones · Investigación Operativa II

Aplicación web que integra cuatro técnicas de Investigación Operativa en un solo sistema:

| Módulo | Qué resuelve |
|---|---|
| **PERT/CPM** | Ruta crítica, holguras, tiempos esperados y probabilidad de terminar en plazo, diagrama de red, Gantt y seguimiento de avance |
| **Inventarios** | EOQ, punto de reorden, stock de seguridad, revisión continua vs. periódica, clasificación ABC, movimientos, órdenes de pedido y alertas |
| **Teoría de decisiones** | Maximax, Maximin, Hurwicz, Laplace, Savage, VME, VEIP y árboles de decisión con roll-back |
| **Teoría de colas** | Modelos M/M/1, M/G/1, M/M/s y M/M/1/N: utilización, P0, Pn, L, Lq, W, Wq, costo total y comparación del número de servidores |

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
   | 6 | `99_seed_data.sql` | Datos de ejemplo (opcional, recomendado) |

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

Ejecuta 150 pruebas (`node --test`) de los algoritmos y de los controladores (con la base de datos simulada, no requiere SQL Server). También corren en GitHub Actions en cada push (`.github/workflows/test.yml`).

## Estructura del proyecto

```
├── backend/
│   ├── server.js            # Express: API + archivos estáticos
│   ├── config/              # conexión a SQL Server
│   ├── routes/              # rutas por módulo
│   ├── controllers/         # validación y acceso a datos
│   ├── services/            # algoritmos puros (criterios, árbol, EOQ, ABC, CPM, colas, seguimiento...)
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
- **Decisiones:** Hurwicz `α·máx + (1−α)·mín`, Laplace (promedio), Savage (matriz de arrepentimiento), `VME`, `VEIP = VEcIP − VME`.

## Validación

Los resultados se contrastaron con cálculos manuales (casos clásicos: Thompson Lumber → 49,200 vs 40,000; red PERT de ejemplo → 18 días, P(≤20)=85.94 %, etc.) y, en colas, con los ejercicios de clase resueltos en POM-QM (M/M/1: Lq = 4.17; M/M/s con 4 servidores: Lq = 1.43, Wq = 46.5 min). Ver [`docs/evidencias_pruebas/validacion.md`](docs/evidencias_pruebas/validacion.md).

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
