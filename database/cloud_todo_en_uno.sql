-- =====================================================
-- Script único para bases en la nube (Azure SQL Database)
-- Crea la base IO2_Sistema ANTES (portal de Azure) y conéctate a ella.
-- Equivale a 01 + 02 + 03 + 04 + 05 + 06 + 99 sin las instrucciones USE.
-- =====================================================

-- >>>>> 01_schema_pert.sql
-- =====================================================
-- 01_schema_pert.sql - Módulo PERT / CPM
-- Ejecutar después de 00_create_database.sql
-- Se puede ejecutar más de una vez (no duplica tablas)
-- =====================================================
-- Un proyecto = una red de actividades (modo CPM: una duración; modo PERT: tres estimaciones)
IF OBJECT_ID(N'dbo.Proyecto', N'U') IS NULL
CREATE TABLE dbo.Proyecto (
    IdProyecto    INT IDENTITY(1,1) CONSTRAINT PK_Proyecto PRIMARY KEY,
    Nombre        NVARCHAR(150) NOT NULL,
    Descripcion   NVARCHAR(500) NULL,
    Modo          VARCHAR(4) NOT NULL CONSTRAINT DF_Proyecto_Modo DEFAULT 'cpm'
                  CONSTRAINT CK_Proyecto_Modo CHECK (Modo IN ('cpm', 'pert')),
    FechaInicio   DATE NULL,                 -- para convertir días en fechas del calendario
    FechaCreacion DATETIME2 NOT NULL CONSTRAINT DF_Proyecto_Fecha DEFAULT SYSDATETIME()
);
GO

-- Actividades del proyecto. Duracion se usa en modo CPM;
-- Optimista / MasProbable / Pesimista en modo PERT.
IF OBJECT_ID(N'dbo.Actividad_Pert', N'U') IS NULL
CREATE TABLE dbo.Actividad_Pert (
    IdActividad   INT IDENTITY(1,1) CONSTRAINT PK_ActividadPert PRIMARY KEY,
    IdProyecto    INT NOT NULL
                  CONSTRAINT FK_ActividadPert_Proyecto REFERENCES dbo.Proyecto(IdProyecto) ON DELETE CASCADE,
    Codigo        NVARCHAR(20)  NOT NULL,    -- A, B, C...
    Nombre        NVARCHAR(100) NULL,
    Duracion      DECIMAL(10,2) NULL CONSTRAINT CK_ActividadPert_Dur CHECK (Duracion >= 0),
    Optimista     DECIMAL(10,2) NULL CONSTRAINT CK_ActividadPert_O CHECK (Optimista >= 0),
    MasProbable   DECIMAL(10,2) NULL CONSTRAINT CK_ActividadPert_M CHECK (MasProbable >= 0),
    Pesimista     DECIMAL(10,2) NULL CONSTRAINT CK_ActividadPert_P CHECK (Pesimista >= 0),
    Orden         INT NOT NULL,
    -- Seguimiento del avance real
    AvanceReal    DECIMAL(5,2) NOT NULL CONSTRAINT DF_ActividadPert_Avance DEFAULT 0
                  CONSTRAINT CK_ActividadPert_Avance CHECK (AvanceReal BETWEEN 0 AND 100),
    InicioReal    DATE NULL,
    FinReal       DATE NULL,
    CONSTRAINT UQ_ActividadPert_Codigo UNIQUE (IdProyecto, Codigo)
);
GO

-- Quién antecede a quién (una fila por cada dependencia)
IF OBJECT_ID(N'dbo.Precedencia', N'U') IS NULL
CREATE TABLE dbo.Precedencia (
    IdActividad     INT NOT NULL
                    CONSTRAINT FK_Precedencia_Actividad REFERENCES dbo.Actividad_Pert(IdActividad) ON DELETE CASCADE,
    IdPredecesora   INT NOT NULL
                    CONSTRAINT FK_Precedencia_Predecesora REFERENCES dbo.Actividad_Pert(IdActividad),
    CONSTRAINT PK_Precedencia PRIMARY KEY (IdActividad, IdPredecesora),
    CONSTRAINT CK_Precedencia_Distinta CHECK (IdActividad <> IdPredecesora)
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ActividadPert_Proyecto')
    CREATE INDEX IX_ActividadPert_Proyecto ON dbo.Actividad_Pert (IdProyecto, Orden);
GO

GO

-- >>>>> 02_schema_inventario.sql
-- =====================================================
-- 02_schema_inventario.sql - Módulo Inventarios
-- Ejecutar después de 00_create_database.sql
-- Se puede ejecutar más de una vez (no duplica tablas)
-- =====================================================
IF OBJECT_ID(N'dbo.Proveedor', N'U') IS NULL
CREATE TABLE dbo.Proveedor (
    IdProveedor  INT IDENTITY(1,1) CONSTRAINT PK_Proveedor PRIMARY KEY,
    Nombre       NVARCHAR(120) NOT NULL CONSTRAINT UQ_Proveedor_Nombre UNIQUE,
    Contacto     NVARCHAR(120) NULL,
    Telefono     NVARCHAR(30)  NULL,
    Email        NVARCHAR(120) NULL,
    FechaCreacion DATETIME2 NOT NULL CONSTRAINT DF_Proveedor_Fecha DEFAULT SYSDATETIME()
);
GO

-- Producto con todos los parámetros del modelo EOQ / punto de pedido
IF OBJECT_ID(N'dbo.Producto', N'U') IS NULL
CREATE TABLE dbo.Producto (
    IdProducto        INT IDENTITY(1,1) CONSTRAINT PK_Producto PRIMARY KEY,
    Codigo            NVARCHAR(30)  NOT NULL CONSTRAINT UQ_Producto_Codigo UNIQUE,
    Nombre            NVARCHAR(150) NOT NULL,
    IdProveedor       INT NULL CONSTRAINT FK_Producto_Proveedor REFERENCES dbo.Proveedor(IdProveedor) ON DELETE SET NULL,
    DemandaAnual      DECIMAL(14,2) NOT NULL CONSTRAINT CK_Producto_D CHECK (DemandaAnual > 0),
    CostoPedido       DECIMAL(12,2) NOT NULL CONSTRAINT CK_Producto_S CHECK (CostoPedido >= 0),
    CostoUnitario     DECIMAL(12,2) NOT NULL CONSTRAINT CK_Producto_C CHECK (CostoUnitario >= 0),
    TasaMantenimiento DECIMAL(6,4)  NOT NULL CONSTRAINT DF_Producto_I DEFAULT 0 CONSTRAINT CK_Producto_I CHECK (TasaMantenimiento >= 0),
    CostoAlmacenamiento DECIMAL(12,4) NOT NULL CONSTRAINT DF_Producto_A DEFAULT 0 CONSTRAINT CK_Producto_A CHECK (CostoAlmacenamiento >= 0),
    TiempoEntregaDias DECIMAL(8,2)  NOT NULL CONSTRAINT DF_Producto_L DEFAULT 0 CONSTRAINT CK_Producto_L CHECK (TiempoEntregaDias >= 0),
    DesviacionDemandaDiaria DECIMAL(12,4) NOT NULL CONSTRAINT DF_Producto_Sd DEFAULT 0 CONSTRAINT CK_Producto_Sd CHECK (DesviacionDemandaDiaria >= 0),
    NivelServicio     DECIMAL(6,4)  NOT NULL CONSTRAINT DF_Producto_NS DEFAULT 0.95 CONSTRAINT CK_Producto_NS CHECK (NivelServicio > 0 AND NivelServicio < 1),
    DiasAnio          INT NOT NULL CONSTRAINT DF_Producto_Dias DEFAULT 365 CONSTRAINT CK_Producto_Dias CHECK (DiasAnio BETWEEN 1 AND 366),
    FechaCreacion     DATETIME2 NOT NULL CONSTRAINT DF_Producto_Fecha DEFAULT SYSDATETIME()
);
GO

-- Entradas (+), salidas (-) y ajustes (+/-). El stock actual se calcula sumando.
IF OBJECT_ID(N'dbo.MovimientoStock', N'U') IS NULL
CREATE TABLE dbo.MovimientoStock (
    IdMovimiento INT IDENTITY(1,1) CONSTRAINT PK_Movimiento PRIMARY KEY,
    IdProducto   INT NOT NULL CONSTRAINT FK_Movimiento_Producto REFERENCES dbo.Producto(IdProducto) ON DELETE CASCADE,
    Tipo         VARCHAR(10) NOT NULL CONSTRAINT CK_Movimiento_Tipo CHECK (Tipo IN ('entrada', 'salida', 'ajuste')),
    Cantidad     DECIMAL(14,2) NOT NULL,
    Fecha        DATETIME2 NOT NULL CONSTRAINT DF_Movimiento_Fecha DEFAULT SYSDATETIME(),
    Nota         NVARCHAR(200) NULL,
    CONSTRAINT CK_Movimiento_Cantidad CHECK (Cantidad <> 0 AND (Tipo = 'ajuste' OR Cantidad > 0))
);
GO

-- Pedidos al proveedor; los pendientes cuentan como "stock en camino"
IF OBJECT_ID(N'dbo.OrdenPedido', N'U') IS NULL
CREATE TABLE dbo.OrdenPedido (
    IdOrden     INT IDENTITY(1,1) CONSTRAINT PK_OrdenPedido PRIMARY KEY,
    IdProducto  INT NOT NULL CONSTRAINT FK_Orden_Producto REFERENCES dbo.Producto(IdProducto) ON DELETE CASCADE,
    Cantidad    DECIMAL(14,2) NOT NULL CONSTRAINT CK_Orden_Cantidad CHECK (Cantidad > 0),
    Estado      VARCHAR(10) NOT NULL CONSTRAINT DF_Orden_Estado DEFAULT 'pendiente'
                CONSTRAINT CK_Orden_Estado CHECK (Estado IN ('pendiente', 'recibida')),
    FechaPedido DATETIME2 NOT NULL CONSTRAINT DF_Orden_Fecha DEFAULT SYSDATETIME(),
    FechaRecepcion DATETIME2 NULL
);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Movimiento_Producto')
    CREATE INDEX IX_Movimiento_Producto ON dbo.MovimientoStock (IdProducto, Fecha);
GO

GO

-- >>>>> 03_schema_decisiones.sql
-- =====================================================
-- 03_schema_decisiones.sql - Módulo Teoría de decisiones
-- Ejecutar después de 00_create_database.sql
-- Se puede ejecutar más de una vez (no duplica tablas)
-- =====================================================
-- Una decisión = un problema con su matriz de pagos
IF OBJECT_ID(N'dbo.Decision', N'U') IS NULL
CREATE TABLE dbo.Decision (
    IdDecision     INT IDENTITY(1,1) CONSTRAINT PK_Decision PRIMARY KEY,
    Nombre         NVARCHAR(150) NOT NULL,
    Descripcion    NVARCHAR(500) NULL,
    Tipo           VARCHAR(10)   NOT NULL
                   CONSTRAINT CK_Decision_Tipo CHECK (Tipo IN ('beneficio', 'costo')),
    Alfa           DECIMAL(5,4)  NOT NULL CONSTRAINT DF_Decision_Alfa DEFAULT 0.5
                   CONSTRAINT CK_Decision_Alfa CHECK (Alfa BETWEEN 0 AND 1),
    FechaCreacion  DATETIME2     NOT NULL CONSTRAINT DF_Decision_Fecha DEFAULT SYSDATETIME()
);
GO

-- Filas de la matriz
IF OBJECT_ID(N'dbo.Alternativa', N'U') IS NULL
CREATE TABLE dbo.Alternativa (
    IdAlternativa  INT IDENTITY(1,1) CONSTRAINT PK_Alternativa PRIMARY KEY,
    IdDecision     INT NOT NULL
                   CONSTRAINT FK_Alternativa_Decision REFERENCES dbo.Decision(IdDecision) ON DELETE CASCADE,
    Nombre         NVARCHAR(100) NOT NULL,
    Orden          INT NOT NULL,
    CONSTRAINT UQ_Alternativa_Nombre UNIQUE (IdDecision, Nombre)
);
GO

-- Columnas de la matriz (probabilidad opcional: solo para VME)
IF OBJECT_ID(N'dbo.EstadoNaturaleza', N'U') IS NULL
CREATE TABLE dbo.EstadoNaturaleza (
    IdEstado       INT IDENTITY(1,1) CONSTRAINT PK_EstadoNaturaleza PRIMARY KEY,
    IdDecision     INT NOT NULL
                   CONSTRAINT FK_Estado_Decision REFERENCES dbo.Decision(IdDecision) ON DELETE CASCADE,
    Nombre         NVARCHAR(100) NOT NULL,
    Probabilidad   DECIMAL(9,8) NULL
                   CONSTRAINT CK_Estado_Prob CHECK (Probabilidad BETWEEN 0 AND 1),
    Orden          INT NOT NULL,
    CONSTRAINT UQ_Estado_Nombre UNIQUE (IdDecision, Nombre)
);
GO

-- Celdas de la matriz (alternativa x estado)
IF OBJECT_ID(N'dbo.Pago', N'U') IS NULL
CREATE TABLE dbo.Pago (
    IdAlternativa  INT NOT NULL
                   CONSTRAINT FK_Pago_Alternativa REFERENCES dbo.Alternativa(IdAlternativa) ON DELETE CASCADE,
    IdEstado       INT NOT NULL
                   CONSTRAINT FK_Pago_Estado REFERENCES dbo.EstadoNaturaleza(IdEstado),
    Valor          DECIMAL(18,4) NOT NULL,
    CONSTRAINT PK_Pago PRIMARY KEY (IdAlternativa, IdEstado)
);
GO

-- ---------- Árboles de decisión ----------

-- Un árbol = un problema de decisión secuencial
IF OBJECT_ID(N'dbo.ArbolDecision', N'U') IS NULL
CREATE TABLE dbo.ArbolDecision (
    IdArbol        INT IDENTITY(1,1) CONSTRAINT PK_ArbolDecision PRIMARY KEY,
    Nombre         NVARCHAR(150) NOT NULL,
    Descripcion    NVARCHAR(500) NULL,
    Tipo           VARCHAR(10)   NOT NULL
                   CONSTRAINT CK_Arbol_Tipo CHECK (Tipo IN ('beneficio', 'costo')),
    FechaCreacion  DATETIME2     NOT NULL CONSTRAINT DF_Arbol_Fecha DEFAULT SYSDATETIME()
);
GO

-- Nodos del árbol. Los campos EtiquetaRama, ValorRama y Probabilidad describen
-- la rama que llega a este nodo desde su padre (IdPadre NULL = nodo raíz).
IF OBJECT_ID(N'dbo.NodoArbol', N'U') IS NULL
CREATE TABLE dbo.NodoArbol (
    IdNodo         INT IDENTITY(1,1) CONSTRAINT PK_NodoArbol PRIMARY KEY,
    IdArbol        INT NOT NULL
                   CONSTRAINT FK_Nodo_Arbol REFERENCES dbo.ArbolDecision(IdArbol) ON DELETE CASCADE,
    IdPadre        INT NULL
                   CONSTRAINT FK_Nodo_Padre REFERENCES dbo.NodoArbol(IdNodo),
    Tipo           VARCHAR(10)   NOT NULL
                   CONSTRAINT CK_Nodo_Tipo CHECK (Tipo IN ('decision', 'azar', 'terminal')),
    Etiqueta       NVARCHAR(100) NOT NULL,
    Pago           DECIMAL(18,4) NULL,            -- solo nodos terminales
    EtiquetaRama   NVARCHAR(100) NULL,
    ValorRama      DECIMAL(18,4) NOT NULL CONSTRAINT DF_Nodo_ValorRama DEFAULT 0,
    Probabilidad   DECIMAL(9,8)  NULL
                   CONSTRAINT CK_Nodo_Prob CHECK (Probabilidad BETWEEN 0 AND 1),
    Orden          INT NOT NULL
);
GO

GO

-- >>>>> 04_schema_colas.sql
-- =====================================================
-- 04_schema_colas.sql - Módulo Teoría de colas
-- Ejecutar después de 00_create_database.sql
-- Se puede ejecutar más de una vez (no duplica tablas)
-- =====================================================
-- Un escenario = un sistema de colas con sus datos de entrada y (opcionalmente) sus costos.
-- Las medidas (ρ, P0, L, Lq, W, Wq...) NO se guardan: se calculan en el backend (services/colas.js).
--   Modelo: mm1 (básico), mg1 (generalizado), mms (s servidores), mm1n (población finita)
--   Lambda: tasa de llegadas (en mm1n, la de cada cliente) · Mu: tasa de servicio de cada servidor
IF OBJECT_ID(N'dbo.EscenarioCola', N'U') IS NULL
CREATE TABLE dbo.EscenarioCola (
    IdEscenario     INT IDENTITY(1,1) CONSTRAINT PK_EscenarioCola PRIMARY KEY,
    Nombre          NVARCHAR(150) NOT NULL,
    Descripcion     NVARCHAR(500) NULL,
    Modelo          VARCHAR(10)   NOT NULL
                    CONSTRAINT CK_EscenarioCola_Modelo CHECK (Modelo IN ('mm1', 'mg1', 'mms', 'mm1n')),
    Lambda          DECIMAL(18,6) NOT NULL CONSTRAINT CK_EscenarioCola_Lambda CHECK (Lambda > 0),
    Mu              DECIMAL(18,6) NOT NULL CONSTRAINT CK_EscenarioCola_Mu CHECK (Mu > 0),
    Servidores      INT           NOT NULL CONSTRAINT DF_EscenarioCola_Serv DEFAULT 1
                    CONSTRAINT CK_EscenarioCola_Serv CHECK (Servidores >= 1),
    Sigma           DECIMAL(18,6) NULL CONSTRAINT CK_EscenarioCola_Sigma CHECK (Sigma >= 0),   -- solo mg1
    Poblacion       INT           NULL CONSTRAINT CK_EscenarioCola_Pob CHECK (Poblacion >= 1), -- solo mm1n
    UnidadTiempo    VARCHAR(10)   NOT NULL CONSTRAINT DF_EscenarioCola_Unidad DEFAULT 'hora'
                    CONSTRAINT CK_EscenarioCola_Unidad CHECK (UnidadTiempo IN ('segundo', 'minuto', 'hora', 'dia')),
    CostoServidor   DECIMAL(18,4) NULL CONSTRAINT CK_EscenarioCola_Cs CHECK (CostoServidor >= 0),
    CostoEspera     DECIMAL(18,4) NULL CONSTRAINT CK_EscenarioCola_Cw CHECK (CostoEspera >= 0),
    TiempoOperacion DECIMAL(18,4) NULL CONSTRAINT CK_EscenarioCola_H CHECK (TiempoOperacion > 0),
    FechaCreacion   DATETIME2     NOT NULL CONSTRAINT DF_EscenarioCola_Fecha DEFAULT SYSDATETIME()
);
GO

-- >>>>> 05_schema_pronosticos.sql
-- =====================================================
-- 05_schema_pronosticos.sql - Módulo Pronósticos
-- Ejecutar después de 00_create_database.sql
-- Se puede ejecutar más de una vez (no duplica tablas)
-- =====================================================
-- Un conjunto de datos para pronosticar. Dos tipos:
--   'serie'     : una serie de tiempo (una sola variable medida periodo a periodo)
--   'regresion' : una variable dependiente explicada por 1 o más variables
-- Los resultados (pronósticos, índices, coeficientes) NO se guardan:
-- se calculan en el backend (services/pronosticos.js y services/regresion.js).
IF OBJECT_ID(N'dbo.SeriePronostico', N'U') IS NULL
CREATE TABLE dbo.SeriePronostico (
    IdSerie          INT IDENTITY(1,1) CONSTRAINT PK_SeriePronostico PRIMARY KEY,
    Nombre           NVARCHAR(150) NOT NULL,
    Descripcion      NVARCHAR(500) NULL,
    Tipo             VARCHAR(10)   NOT NULL
                     CONSTRAINT CK_SeriePronostico_Tipo CHECK (Tipo IN ('serie', 'regresion')),
    Metodo           VARCHAR(30)   NULL                      -- método sugerido para una serie
                     CONSTRAINT CK_SeriePronostico_Metodo CHECK (Metodo IN
                        ('promedio_movil', 'promedio_movil_ponderado', 'suavizacion_exponencial',
                         'tendencia', 'semipromedios', 'estacional')),
    K                INT           NULL CONSTRAINT CK_SeriePronostico_K CHECK (K >= 1),
    Alfa             DECIMAL(5,4)  NULL CONSTRAINT CK_SeriePronostico_Alfa CHECK (Alfa > 0 AND Alfa <= 1),
    Pesos            NVARCHAR(200) NULL,                     -- pesos separados por comas
    LongitudEstacion INT           NULL CONSTRAINT CK_SeriePronostico_Est CHECK (LongitudEstacion >= 2),
    PeriodosFuturos  INT           NOT NULL CONSTRAINT DF_SeriePronostico_Fut DEFAULT 1
                     CONSTRAINT CK_SeriePronostico_Fut CHECK (PeriodosFuturos BETWEEN 1 AND 60),
    FechaCreacion    DATETIME2     NOT NULL CONSTRAINT DF_SeriePronostico_Fecha DEFAULT SYSDATETIME()
);
GO

-- Variables del conjunto de datos.
-- En una serie de tiempo hay una sola variable (la dependiente).
-- En una regresión hay una dependiente y una o más explicativas.
IF OBJECT_ID(N'dbo.VariablePronostico', N'U') IS NULL
CREATE TABLE dbo.VariablePronostico (
    IdVariable     INT IDENTITY(1,1) CONSTRAINT PK_VariablePronostico PRIMARY KEY,
    IdSerie        INT NOT NULL
                   CONSTRAINT FK_Variable_Serie REFERENCES dbo.SeriePronostico(IdSerie) ON DELETE CASCADE,
    Nombre         NVARCHAR(50) NOT NULL,
    EsDependiente  BIT NOT NULL CONSTRAINT DF_Variable_Dep DEFAULT 0,
    Orden          INT NOT NULL,
    CONSTRAINT UQ_Variable_Nombre UNIQUE (IdSerie, Nombre)
);
GO

-- Valor de cada variable en cada periodo (u observación).
-- Etiqueta guarda el nombre del periodo: "2015", "Semana 3", "2020-T1"...
IF OBJECT_ID(N'dbo.ObservacionPronostico', N'U') IS NULL
CREATE TABLE dbo.ObservacionPronostico (
    IdVariable     INT NOT NULL
                   CONSTRAINT FK_Observacion_Variable REFERENCES dbo.VariablePronostico(IdVariable) ON DELETE CASCADE,
    Periodo        INT NOT NULL CONSTRAINT CK_Observacion_Periodo CHECK (Periodo >= 1),
    Etiqueta       NVARCHAR(50) NULL,
    Valor          DECIMAL(18,6) NOT NULL,
    CONSTRAINT PK_ObservacionPronostico PRIMARY KEY (IdVariable, Periodo)
);
GO

-- >>>>> 06_schema_pd.sql
-- =====================================================
-- 06_schema_pd.sql - Módulo Programación dinámica
-- Ejecutar después de 00_create_database.sql
-- Se puede ejecutar más de una vez (no duplica tablas)
-- =====================================================
-- Un problema de programación dinámica. Tres tipos:
--   'ruta'       : ruta más corta en una red por etapas
--   'asignacion' : reparto de un recurso limitado entre varias etapas
--   'mochila'    : artículos con peso e ingreso unitario y una capacidad
-- Las tablas por etapa y la solución óptima NO se guardan:
-- se calculan en el backend (services/programacionDinamica.js).
IF OBJECT_ID(N'dbo.ProblemaPD', N'U') IS NULL
CREATE TABLE dbo.ProblemaPD (
    IdProblema    INT IDENTITY(1,1) CONSTRAINT PK_ProblemaPD PRIMARY KEY,
    Nombre        NVARCHAR(150) NOT NULL,
    Descripcion   NVARCHAR(500) NULL,
    Tipo          VARCHAR(12)   NOT NULL
                  CONSTRAINT CK_ProblemaPD_Tipo CHECK (Tipo IN ('ruta', 'asignacion', 'mochila')),
    Objetivo      VARCHAR(3)    NOT NULL CONSTRAINT DF_ProblemaPD_Obj DEFAULT 'min'
                  CONSTRAINT CK_ProblemaPD_Obj CHECK (Objetivo IN ('min', 'max')),
    -- Solo para 'ruta'
    Sentido       VARCHAR(10)   NULL
                  CONSTRAINT CK_ProblemaPD_Sentido CHECK (Sentido IN ('atras', 'adelante')),
    Origen        NVARCHAR(50)  NULL,
    Destino       NVARCHAR(50)  NULL,
    -- Solo para 'asignacion'
    Recurso       INT           NULL CONSTRAINT CK_ProblemaPD_Recurso CHECK (Recurso > 0),
    Combinar      VARCHAR(10)   NULL
                  CONSTRAINT CK_ProblemaPD_Comb CHECK (Combinar IN ('suma', 'producto')),
    Fuente        VARCHAR(10)   NULL
                  CONSTRAINT CK_ProblemaPD_Fuente CHECK (Fuente IN ('tabla', 'demanda')),
    Precio        DECIMAL(18,4) NULL,
    Sobrante      DECIMAL(18,4) NULL,
    -- Solo para 'mochila'
    Capacidad     INT           NULL CONSTRAINT CK_ProblemaPD_Cap CHECK (Capacidad > 0),
    FechaCreacion DATETIME2     NOT NULL CONSTRAINT DF_ProblemaPD_Fecha DEFAULT SYSDATETIME()
);
GO

-- Tramos de la red (solo en los problemas de tipo 'ruta')
IF OBJECT_ID(N'dbo.ArcoPD', N'U') IS NULL
CREATE TABLE dbo.ArcoPD (
    IdArco     INT IDENTITY(1,1) CONSTRAINT PK_ArcoPD PRIMARY KEY,
    IdProblema INT NOT NULL
               CONSTRAINT FK_Arco_Problema REFERENCES dbo.ProblemaPD(IdProblema) ON DELETE CASCADE,
    Desde      NVARCHAR(50)  NOT NULL,
    Hasta      NVARCHAR(50)  NOT NULL,
    Distancia  DECIMAL(18,4) NOT NULL CONSTRAINT CK_ArcoPD_Dist CHECK (Distancia >= 0),
    CONSTRAINT UQ_ArcoPD UNIQUE (IdProblema, Desde, Hasta)
);
GO

-- Etapas de los problemas de asignación, y artículos de la mochila
IF OBJECT_ID(N'dbo.EtapaPD', N'U') IS NULL
CREATE TABLE dbo.EtapaPD (
    IdEtapa    INT IDENTITY(1,1) CONSTRAINT PK_EtapaPD PRIMARY KEY,
    IdProblema INT NOT NULL
               CONSTRAINT FK_Etapa_Problema REFERENCES dbo.ProblemaPD(IdProblema) ON DELETE CASCADE,
    Nombre     NVARCHAR(50) NOT NULL,
    Orden      INT NOT NULL,
    Maximo     INT           NULL CONSTRAINT CK_EtapaPD_Max CHECK (Maximo >= 0),
    Peso       INT           NULL CONSTRAINT CK_EtapaPD_Peso CHECK (Peso > 0),   -- mochila
    Ingreso    DECIMAL(18,4) NULL,                                               -- mochila
    CONSTRAINT UQ_EtapaPD_Orden UNIQUE (IdProblema, Orden)
);
GO

-- Valores de cada etapa de asignación.
--   Fuente 'tabla'   : Cantidad = unidades asignadas, Valor = rendimiento
--   Fuente 'demanda' : Cantidad = demanda posible,    Probabilidad = su probabilidad
IF OBJECT_ID(N'dbo.ValorPD', N'U') IS NULL
CREATE TABLE dbo.ValorPD (
    IdEtapa      INT NOT NULL
                 CONSTRAINT FK_Valor_Etapa REFERENCES dbo.EtapaPD(IdEtapa) ON DELETE CASCADE,
    Cantidad     INT NOT NULL CONSTRAINT CK_ValorPD_Cant CHECK (Cantidad >= 0),
    Valor        DECIMAL(18,6) NULL,
    Probabilidad DECIMAL(9,6)  NULL
                 CONSTRAINT CK_ValorPD_Prob CHECK (Probabilidad IS NULL OR (Probabilidad >= 0 AND Probabilidad <= 1)),
    CONSTRAINT PK_ValorPD PRIMARY KEY (IdEtapa, Cantidad)
);
GO

-- >>>>> 99_seed_data.sql
-- =====================================================
-- 99_seed_data.sql - Datos de prueba de los 3 módulos
-- Ejecutar al final, después de los esquemas 01, 02 y 03
-- =====================================================
-- ---------- MÓDULO: TEORÍA DE DECISIONES ----------
-- Ejemplo resuelto a mano (coincide con backend/tests/criterios.test.js)
IF NOT EXISTS (SELECT 1 FROM dbo.Decision WHERE Nombre = N'Ejemplo: planta de manufactura')
BEGIN
    DECLARE @d INT, @a1 INT, @a2 INT, @a3 INT, @e1 INT, @e2 INT;

    INSERT INTO dbo.Decision (Nombre, Descripcion, Tipo, Alfa)
    VALUES (N'Ejemplo: planta de manufactura',
            N'Decidir el tamaño de la planta según la demanda del mercado', 'beneficio', 0.8);
    SET @d = SCOPE_IDENTITY();

    INSERT INTO dbo.Alternativa (IdDecision, Nombre, Orden) VALUES (@d, N'Planta grande', 0);
    SET @a1 = SCOPE_IDENTITY();
    INSERT INTO dbo.Alternativa (IdDecision, Nombre, Orden) VALUES (@d, N'Planta pequeña', 1);
    SET @a2 = SCOPE_IDENTITY();
    INSERT INTO dbo.Alternativa (IdDecision, Nombre, Orden) VALUES (@d, N'No hacer nada', 2);
    SET @a3 = SCOPE_IDENTITY();

    INSERT INTO dbo.EstadoNaturaleza (IdDecision, Nombre, Probabilidad, Orden)
    VALUES (@d, N'Mercado favorable', 0.5, 0);
    SET @e1 = SCOPE_IDENTITY();
    INSERT INTO dbo.EstadoNaturaleza (IdDecision, Nombre, Probabilidad, Orden)
    VALUES (@d, N'Mercado desfavorable', 0.5, 1);
    SET @e2 = SCOPE_IDENTITY();

    INSERT INTO dbo.Pago (IdAlternativa, IdEstado, Valor) VALUES
        (@a1, @e1, 200000), (@a1, @e2, -180000),
        (@a2, @e1, 100000), (@a2, @e2, -20000),
        (@a3, @e1, 0),      (@a3, @e2, 0);
END
GO

-- Ejemplo de árbol resuelto a mano (coincide con backend/tests/arbolDecision.test.js)
-- Con estudio de mercado: 49 200  |  Sin estudio: 40 000
IF NOT EXISTS (SELECT 1 FROM dbo.ArbolDecision WHERE Nombre = N'Ejemplo: estudio de mercado (Thompson Lumber)')
BEGIN
    DECLARE @arbol INT, @n1 INT, @n2 INT, @n3 INT, @n4 INT, @n5 INT, @n6 INT, @n7 INT, @n8 INT, @n9 INT, @n10 INT, @n11 INT, @n12 INT, @n13 INT, @n14 INT, @n15 INT, @n16 INT, @n17 INT, @n18 INT, @n19 INT, @n20 INT, @n21 INT, @n22 INT, @n23 INT, @n24 INT, @n25 INT, @n26 INT;

    INSERT INTO dbo.ArbolDecision (Nombre, Descripcion, Tipo)
    VALUES (N'Ejemplo: estudio de mercado (Thompson Lumber)', N'¿Conviene pagar 10 000 por un estudio de mercado antes de elegir el tamaño de la planta?', 'beneficio');
    SET @arbol = SCOPE_IDENTITY();

    INSERT INTO dbo.NodoArbol (IdArbol, IdPadre, Tipo, Etiqueta, Pago, EtiquetaRama, ValorRama, Probabilidad, Orden)
    VALUES (@arbol, NULL, 'decision', N'Estudio de mercado', NULL, NULL, 0, NULL, 0);
    SET @n1 = SCOPE_IDENTITY();
    INSERT INTO dbo.NodoArbol (IdArbol, IdPadre, Tipo, Etiqueta, Pago, EtiquetaRama, ValorRama, Probabilidad, Orden)
    VALUES (@arbol, @n1, 'azar', N'Resultado del estudio', NULL, N'Realizar estudio', -10000, NULL, 0);
    SET @n2 = SCOPE_IDENTITY();
    INSERT INTO dbo.NodoArbol (IdArbol, IdPadre, Tipo, Etiqueta, Pago, EtiquetaRama, ValorRama, Probabilidad, Orden)
    VALUES (@arbol, @n2, 'decision', N'Tamaño de planta', NULL, N'Resultado positivo', 0, 0.45, 0);
    SET @n3 = SCOPE_IDENTITY();
    INSERT INTO dbo.NodoArbol (IdArbol, IdPadre, Tipo, Etiqueta, Pago, EtiquetaRama, ValorRama, Probabilidad, Orden)
    VALUES (@arbol, @n3, 'azar', N'Mercado', NULL, N'Planta grande', 0, NULL, 0);
    SET @n4 = SCOPE_IDENTITY();
    INSERT INTO dbo.NodoArbol (IdArbol, IdPadre, Tipo, Etiqueta, Pago, EtiquetaRama, ValorRama, Probabilidad, Orden)
    VALUES (@arbol, @n4, 'terminal', N'Resultado', 200000, N'Favorable', 0, 0.78, 0);
    SET @n5 = SCOPE_IDENTITY();
    INSERT INTO dbo.NodoArbol (IdArbol, IdPadre, Tipo, Etiqueta, Pago, EtiquetaRama, ValorRama, Probabilidad, Orden)
    VALUES (@arbol, @n4, 'terminal', N'Resultado', -180000, N'Desfavorable', 0, 0.22, 1);
    SET @n6 = SCOPE_IDENTITY();
    INSERT INTO dbo.NodoArbol (IdArbol, IdPadre, Tipo, Etiqueta, Pago, EtiquetaRama, ValorRama, Probabilidad, Orden)
    VALUES (@arbol, @n3, 'azar', N'Mercado', NULL, N'Planta pequeña', 0, NULL, 1);
    SET @n7 = SCOPE_IDENTITY();
    INSERT INTO dbo.NodoArbol (IdArbol, IdPadre, Tipo, Etiqueta, Pago, EtiquetaRama, ValorRama, Probabilidad, Orden)
    VALUES (@arbol, @n7, 'terminal', N'Resultado', 100000, N'Favorable', 0, 0.78, 0);
    SET @n8 = SCOPE_IDENTITY();
    INSERT INTO dbo.NodoArbol (IdArbol, IdPadre, Tipo, Etiqueta, Pago, EtiquetaRama, ValorRama, Probabilidad, Orden)
    VALUES (@arbol, @n7, 'terminal', N'Resultado', -20000, N'Desfavorable', 0, 0.22, 1);
    SET @n9 = SCOPE_IDENTITY();
    INSERT INTO dbo.NodoArbol (IdArbol, IdPadre, Tipo, Etiqueta, Pago, EtiquetaRama, ValorRama, Probabilidad, Orden)
    VALUES (@arbol, @n3, 'terminal', N'Sin inversión', 0, N'No hacer nada', 0, NULL, 2);
    SET @n10 = SCOPE_IDENTITY();
    INSERT INTO dbo.NodoArbol (IdArbol, IdPadre, Tipo, Etiqueta, Pago, EtiquetaRama, ValorRama, Probabilidad, Orden)
    VALUES (@arbol, @n2, 'decision', N'Tamaño de planta', NULL, N'Resultado negativo', 0, 0.55, 1);
    SET @n11 = SCOPE_IDENTITY();
    INSERT INTO dbo.NodoArbol (IdArbol, IdPadre, Tipo, Etiqueta, Pago, EtiquetaRama, ValorRama, Probabilidad, Orden)
    VALUES (@arbol, @n11, 'azar', N'Mercado', NULL, N'Planta grande', 0, NULL, 0);
    SET @n12 = SCOPE_IDENTITY();
    INSERT INTO dbo.NodoArbol (IdArbol, IdPadre, Tipo, Etiqueta, Pago, EtiquetaRama, ValorRama, Probabilidad, Orden)
    VALUES (@arbol, @n12, 'terminal', N'Resultado', 200000, N'Favorable', 0, 0.27, 0);
    SET @n13 = SCOPE_IDENTITY();
    INSERT INTO dbo.NodoArbol (IdArbol, IdPadre, Tipo, Etiqueta, Pago, EtiquetaRama, ValorRama, Probabilidad, Orden)
    VALUES (@arbol, @n12, 'terminal', N'Resultado', -180000, N'Desfavorable', 0, 0.73, 1);
    SET @n14 = SCOPE_IDENTITY();
    INSERT INTO dbo.NodoArbol (IdArbol, IdPadre, Tipo, Etiqueta, Pago, EtiquetaRama, ValorRama, Probabilidad, Orden)
    VALUES (@arbol, @n11, 'azar', N'Mercado', NULL, N'Planta pequeña', 0, NULL, 1);
    SET @n15 = SCOPE_IDENTITY();
    INSERT INTO dbo.NodoArbol (IdArbol, IdPadre, Tipo, Etiqueta, Pago, EtiquetaRama, ValorRama, Probabilidad, Orden)
    VALUES (@arbol, @n15, 'terminal', N'Resultado', 100000, N'Favorable', 0, 0.27, 0);
    SET @n16 = SCOPE_IDENTITY();
    INSERT INTO dbo.NodoArbol (IdArbol, IdPadre, Tipo, Etiqueta, Pago, EtiquetaRama, ValorRama, Probabilidad, Orden)
    VALUES (@arbol, @n15, 'terminal', N'Resultado', -20000, N'Desfavorable', 0, 0.73, 1);
    SET @n17 = SCOPE_IDENTITY();
    INSERT INTO dbo.NodoArbol (IdArbol, IdPadre, Tipo, Etiqueta, Pago, EtiquetaRama, ValorRama, Probabilidad, Orden)
    VALUES (@arbol, @n11, 'terminal', N'Sin inversión', 0, N'No hacer nada', 0, NULL, 2);
    SET @n18 = SCOPE_IDENTITY();
    INSERT INTO dbo.NodoArbol (IdArbol, IdPadre, Tipo, Etiqueta, Pago, EtiquetaRama, ValorRama, Probabilidad, Orden)
    VALUES (@arbol, @n1, 'decision', N'Tamaño de planta', NULL, N'No realizar estudio', 0, NULL, 1);
    SET @n19 = SCOPE_IDENTITY();
    INSERT INTO dbo.NodoArbol (IdArbol, IdPadre, Tipo, Etiqueta, Pago, EtiquetaRama, ValorRama, Probabilidad, Orden)
    VALUES (@arbol, @n19, 'azar', N'Mercado', NULL, N'Planta grande', 0, NULL, 0);
    SET @n20 = SCOPE_IDENTITY();
    INSERT INTO dbo.NodoArbol (IdArbol, IdPadre, Tipo, Etiqueta, Pago, EtiquetaRama, ValorRama, Probabilidad, Orden)
    VALUES (@arbol, @n20, 'terminal', N'Resultado', 200000, N'Favorable', 0, 0.5, 0);
    SET @n21 = SCOPE_IDENTITY();
    INSERT INTO dbo.NodoArbol (IdArbol, IdPadre, Tipo, Etiqueta, Pago, EtiquetaRama, ValorRama, Probabilidad, Orden)
    VALUES (@arbol, @n20, 'terminal', N'Resultado', -180000, N'Desfavorable', 0, 0.5, 1);
    SET @n22 = SCOPE_IDENTITY();
    INSERT INTO dbo.NodoArbol (IdArbol, IdPadre, Tipo, Etiqueta, Pago, EtiquetaRama, ValorRama, Probabilidad, Orden)
    VALUES (@arbol, @n19, 'azar', N'Mercado', NULL, N'Planta pequeña', 0, NULL, 1);
    SET @n23 = SCOPE_IDENTITY();
    INSERT INTO dbo.NodoArbol (IdArbol, IdPadre, Tipo, Etiqueta, Pago, EtiquetaRama, ValorRama, Probabilidad, Orden)
    VALUES (@arbol, @n23, 'terminal', N'Resultado', 100000, N'Favorable', 0, 0.5, 0);
    SET @n24 = SCOPE_IDENTITY();
    INSERT INTO dbo.NodoArbol (IdArbol, IdPadre, Tipo, Etiqueta, Pago, EtiquetaRama, ValorRama, Probabilidad, Orden)
    VALUES (@arbol, @n23, 'terminal', N'Resultado', -20000, N'Desfavorable', 0, 0.5, 1);
    SET @n25 = SCOPE_IDENTITY();
    INSERT INTO dbo.NodoArbol (IdArbol, IdPadre, Tipo, Etiqueta, Pago, EtiquetaRama, ValorRama, Probabilidad, Orden)
    VALUES (@arbol, @n19, 'terminal', N'Sin inversión', 0, N'No hacer nada', 0, NULL, 2);
    SET @n26 = SCOPE_IDENTITY();
END
GO

-- ---------- MÓDULO: INVENTARIOS ----------
-- 6 productos (valor anual 50 000, 20 000, 10 000, 8 000, 7 000 y 5 000 -> ABC 3/2/1)
-- con stocks elegidos para ver cada estado de alerta: ok, pedir, riesgo, agotado y en camino
IF NOT EXISTS (SELECT 1 FROM dbo.Proveedor WHERE Nombre = N'Distribuidora Andina SAC')
BEGIN
    INSERT INTO dbo.Proveedor (Nombre, Contacto, Telefono, Email) VALUES
        (N'Distribuidora Andina SAC', N'Rosa Quispe', N'952000111', N'ventas@andina.example.com'),
        (N'Importaciones del Sur', N'Luis Mamani', N'952000222', N'contacto@sur.example.com');

    DECLARE @p1 INT = (SELECT IdProveedor FROM dbo.Proveedor WHERE Nombre = N'Distribuidora Andina SAC');
    DECLARE @p2 INT = (SELECT IdProveedor FROM dbo.Proveedor WHERE Nombre = N'Importaciones del Sur');

    INSERT INTO dbo.Producto (Codigo, Nombre, IdProveedor, DemandaAnual, CostoPedido, CostoUnitario, TasaMantenimiento,
                              CostoAlmacenamiento, TiempoEntregaDias, DesviacionDemandaDiaria, NivelServicio) VALUES
        (N'INV-001', N'Laptop escolar',            @p1, 1000, 40, 50, 0.20, 2.0, 7,  1.5, 0.95),
        (N'INV-002', N'Impresora multifuncional',  @p1,  800, 30, 25, 0.20, 1.5, 5,  1.2, 0.95),
        (N'INV-003', N'Silla ergonómica',          @p2,  500, 35, 20, 0.18, 1.0, 10, 0.9, 0.90),
        (N'INV-004', N'Cuaderno A4 (paquete)',     @p2,  400, 12, 20, 0.15, 0.5, 3,  0.8, 0.95),
        (N'INV-005', N'Mouse inalámbrico',         @p1,  700, 10, 10, 0.20, 0.3, 4,  1.0, 0.95),
        (N'INV-006', N'Cable HDMI 2 m',            @p2,  250,  8, 20, 0.20, 0.4, 3,  0.5, 0.90);

    -- Stock inicial (entradas) y consumo (salidas)
    INSERT INTO dbo.MovimientoStock (IdProducto, Tipo, Cantidad, Nota)
    SELECT IdProducto, 'entrada', v.Inicial, N'Stock inicial'
    FROM dbo.Producto p JOIN (VALUES (N'INV-001', 100), (N'INV-002', 60), (N'INV-003', 40),
                                      (N'INV-004', 30),  (N'INV-005', 50), (N'INV-006', 40)) v(Codigo, Inicial)
         ON v.Codigo = p.Codigo;

    INSERT INTO dbo.MovimientoStock (IdProducto, Tipo, Cantidad, Nota)
    SELECT IdProducto, 'salida', v.Salida, N'Ventas del periodo'
    FROM dbo.Producto p JOIN (VALUES (N'INV-001', 40), (N'INV-002', 47), (N'INV-003', 32),
                                      (N'INV-004', 30), (N'INV-005', 44), (N'INV-006', 20)) v(Codigo, Salida)
         ON v.Codigo = p.Codigo;
    -- Stock resultante: 60 (ok), 13 (pedir), 8 (riesgo), 0 (agotado), 6 (en camino), 20 (ok)

    INSERT INTO dbo.OrdenPedido (IdProducto, Cantidad)
    SELECT IdProducto, 78 FROM dbo.Producto WHERE Codigo = N'INV-005';
END
GO

-- ---------- MÓDULO: PERT / CPM ----------
-- Ejemplo CPM resuelto a mano (coincide con backend/tests/cpm.test.js):
-- duración 10 días, ruta crítica A-D-E, holgura 1 en B y C
IF NOT EXISTS (SELECT 1 FROM dbo.Proyecto WHERE Nombre = N'Ejemplo CPM: red A-E')
BEGIN
    INSERT INTO dbo.Proyecto (Nombre, Descripcion, Modo)
    VALUES (N'Ejemplo CPM: red A-E', N'Cinco actividades con duración fija. Ruta crítica A-D-E (10 días).', 'cpm');
    DECLARE @cpm INT = SCOPE_IDENTITY();

    INSERT INTO dbo.Actividad_Pert (IdProyecto, Codigo, Nombre, Duracion, Orden) VALUES
        (@cpm, N'A', N'Actividad A', 3, 0), (@cpm, N'B', N'Actividad B', 2, 1),
        (@cpm, N'C', N'Actividad C', 4, 2), (@cpm, N'D', N'Actividad D', 5, 3),
        (@cpm, N'E', N'Actividad E', 2, 4);

    INSERT INTO dbo.Precedencia (IdActividad, IdPredecesora)
    SELECT a.IdActividad, p.IdActividad
    FROM (VALUES (N'C', N'A'), (N'D', N'A'), (N'D', N'B'), (N'E', N'C'), (N'E', N'D')) v(Act, Pred)
    JOIN dbo.Actividad_Pert a ON a.IdProyecto = @cpm AND a.Codigo = v.Act
    JOIN dbo.Actividad_Pert p ON p.IdProyecto = @cpm AND p.Codigo = v.Pred;
END
GO

-- Ejemplo PERT: desarrollo de un sistema (tiempos en días)
-- Tiempos esperados: A3 B4 C3 D7 E5 F3 G2 H1 -> duración 18, ruta crítica A-B-D-F-H,
-- varianza del proyecto 3.4444 (desviación 1.856)
IF NOT EXISTS (SELECT 1 FROM dbo.Proyecto WHERE Nombre = N'Ejemplo PERT: desarrollo de un sistema')
BEGIN
    INSERT INTO dbo.Proyecto (Nombre, Descripcion, Modo, FechaInicio)
    VALUES (N'Ejemplo PERT: desarrollo de un sistema', N'Ocho actividades con tiempos optimista, más probable y pesimista.', 'pert', '2026-11-02');
    DECLARE @pert INT = SCOPE_IDENTITY();

    INSERT INTO dbo.Actividad_Pert (IdProyecto, Codigo, Nombre, Optimista, MasProbable, Pesimista, Orden) VALUES
        (@pert, N'A', N'Análisis de requisitos',   2, 3, 4,  0),
        (@pert, N'B', N'Diseño de base de datos',  2, 4, 6,  1),
        (@pert, N'C', N'Diseño de interfaz',       1, 3, 5,  2),
        (@pert, N'D', N'Programación del backend', 4, 6, 14, 3),
        (@pert, N'E', N'Programación del frontend',3, 5, 7,  4),
        (@pert, N'F', N'Integración y pruebas',    2, 3, 4,  5),
        (@pert, N'G', N'Documentación',            1, 2, 3,  6),
        (@pert, N'H', N'Entrega al cliente',       1, 1, 1,  7);

    INSERT INTO dbo.Precedencia (IdActividad, IdPredecesora)
    SELECT a.IdActividad, p.IdActividad
    FROM (VALUES (N'B', N'A'), (N'C', N'A'), (N'D', N'B'), (N'E', N'C'), (N'F', N'D'), (N'F', N'E'),
                 (N'G', N'B'), (N'G', N'C'), (N'H', N'F'), (N'H', N'G')) v(Act, Pred)
    JOIN dbo.Actividad_Pert a ON a.IdProyecto = @pert AND a.Codigo = v.Act
    JOIN dbo.Actividad_Pert p ON p.IdProyecto = @pert AND p.Codigo = v.Pred;
END
GO

GO

-- ---------- MÓDULO: TEORÍA DE COLAS ----------
-- El cajero (M/M/1) y la tienda (M/M/s) son los ejercicios de clase (coinciden con POM-QM); los otros dos son propios.
-- Se insertan en este orden para que el cajero aparezca primero en la lista del sistema.
IF NOT EXISTS (SELECT 1 FROM dbo.EscenarioCola WHERE Nombre = N'Ejemplo: mantenimiento de 5 máquinas (M/M/1/N)')
    INSERT INTO dbo.EscenarioCola (Nombre, Descripcion, Modelo, Lambda, Mu, Servidores, Sigma, Poblacion, UnidadTiempo, CostoServidor, CostoEspera, TiempoOperacion)
    VALUES (N'Ejemplo: mantenimiento de 5 máquinas (M/M/1/N)', N'Ejemplo propio: 5 máquinas, cada una se avería en promedio 0.1 veces por hora; un técnico repara 0.5 por hora.', 'mm1n', 0.1, 0.5, 1, NULL, 5, 'hora', NULL, NULL, NULL);
GO

IF NOT EXISTS (SELECT 1 FROM dbo.EscenarioCola WHERE Nombre = N'Ejemplo: taller de reparaciones (M/G/1)')
    INSERT INTO dbo.EscenarioCola (Nombre, Descripcion, Modelo, Lambda, Mu, Servidores, Sigma, Poblacion, UnidadTiempo, CostoServidor, CostoEspera, TiempoOperacion)
    VALUES (N'Ejemplo: taller de reparaciones (M/G/1)', N'Ejemplo propio: 10 trabajos por hora, el taller atiende 12 por hora y el tiempo de servicio varía poco (σ = 0.04 h).', 'mg1', 10, 12, 1, 0.04, NULL, 'hora', NULL, NULL, NULL);
GO

IF NOT EXISTS (SELECT 1 FROM dbo.EscenarioCola WHERE Nombre = N'Ejemplo: tienda por departamentos (M/M/s)')
    INSERT INTO dbo.EscenarioCola (Nombre, Descripcion, Modelo, Lambda, Mu, Servidores, Sigma, Poblacion, UnidadTiempo, CostoServidor, CostoEspera, TiempoOperacion)
    VALUES (N'Ejemplo: tienda por departamentos (M/M/s)', N'Ejercicio 2 de clase: 4 cajas idénticas con λ = 1.84 y μ = 0.62 (datos ingresados en POM-QM). POM-QM: ρ = 0.74, Lq = 1.43, L = 4.39, Wq = 46.5 min, W = 143.27 min. Los costos son ilustrativos.', 'mms', 1.84, 0.62, 4, NULL, NULL, 'hora', 10, 20, 8);
GO

IF NOT EXISTS (SELECT 1 FROM dbo.EscenarioCola WHERE Nombre = N'Ejemplo: cajero automático (M/M/1)')
    INSERT INTO dbo.EscenarioCola (Nombre, Descripcion, Modelo, Lambda, Mu, Servidores, Sigma, Poblacion, UnidadTiempo, CostoServidor, CostoEspera, TiempoOperacion)
    VALUES (N'Ejemplo: cajero automático (M/M/1)', N'Ejercicio 1 de clase: llegan 10 clientes por hora y el cajero atiende 12 por hora. POM-QM: ρ = 0.83, Lq = 4.17, L = 5, Wq = 0.42 h, W = 0.5 h.', 'mm1', 10, 12, 1, NULL, NULL, 'hora', NULL, NULL, NULL);
GO

-- ---------- MÓDULO: PRONÓSTICOS ----------
-- Casos de práctica del tema (los mismos que resuelven las diapositivas del curso).
-- Se insertan en orden inverso para que el primero del tema aparezca primero en la lista.

IF NOT EXISTS (SELECT 1 FROM dbo.SeriePronostico WHERE Nombre = N'Ejemplo: grado de estrés de los trabajadores (regresión múltiple)')
BEGIN
    INSERT INTO dbo.SeriePronostico (Nombre, Descripcion, Tipo, Metodo, K, Alfa, Pesos, LongitudEstacion, PeriodosFuturos)
    VALUES (N'Ejemplo: grado de estrés de los trabajadores (regresión múltiple)', N'Ejemplo de clase. El grado de estrés se explica por el tamaño de la empresa, los años en el puesto, el salario anual y la edad del trabajador (15 observaciones).', 'regresion', NULL, NULL, NULL, NULL, NULL, 1);
    DECLARE @s INT = SCOPE_IDENTITY();
    INSERT INTO dbo.VariablePronostico (IdSerie, Nombre, EsDependiente, Orden) VALUES (@s, N'Grado de estrés', 1, 0);
    DECLARE @v1 INT = SCOPE_IDENTITY();
    INSERT INTO dbo.ObservacionPronostico (IdVariable, Periodo, Etiqueta, Valor) VALUES
        (@v1, 1, N'1', 101),
        (@v1, 2, N'2', 60),
        (@v1, 3, N'3', 10),
        (@v1, 4, N'4', 27),
        (@v1, 5, N'5', 89),
        (@v1, 6, N'6', 60),
        (@v1, 7, N'7', 16),
        (@v1, 8, N'8', 184),
        (@v1, 9, N'9', 34),
        (@v1, 10, N'10', 17),
        (@v1, 11, N'11', 78),
        (@v1, 12, N'12', 141),
        (@v1, 13, N'13', 11),
        (@v1, 14, N'14', 104),
        (@v1, 15, N'15', 76);
    INSERT INTO dbo.VariablePronostico (IdSerie, Nombre, EsDependiente, Orden) VALUES (@s, N'Tamaño de la empresa', 0, 1);
    DECLARE @v2 INT = SCOPE_IDENTITY();
    INSERT INTO dbo.ObservacionPronostico (IdVariable, Periodo, Etiqueta, Valor) VALUES
        (@v2, 1, N'1', 812),
        (@v2, 2, N'2', 334),
        (@v2, 3, N'3', 377),
        (@v2, 4, N'4', 303),
        (@v2, 5, N'5', 505),
        (@v2, 6, N'6', 401),
        (@v2, 7, N'7', 177),
        (@v2, 8, N'8', 598),
        (@v2, 9, N'9', 412),
        (@v2, 10, N'10', 127),
        (@v2, 11, N'11', 601),
        (@v2, 12, N'12', 297),
        (@v2, 13, N'13', 205),
        (@v2, 14, N'14', 603),
        (@v2, 15, N'15', 484);
    INSERT INTO dbo.VariablePronostico (IdSerie, Nombre, EsDependiente, Orden) VALUES (@s, N'Años en el puesto', 0, 2);
    DECLARE @v3 INT = SCOPE_IDENTITY();
    INSERT INTO dbo.ObservacionPronostico (IdVariable, Periodo, Etiqueta, Valor) VALUES
        (@v3, 1, N'1', 15),
        (@v3, 2, N'2', 8),
        (@v3, 3, N'3', 5),
        (@v3, 4, N'4', 10),
        (@v3, 5, N'5', 13),
        (@v3, 6, N'6', 4),
        (@v3, 7, N'7', 6),
        (@v3, 8, N'8', 9),
        (@v3, 9, N'9', 16),
        (@v3, 10, N'10', 2),
        (@v3, 11, N'11', 8),
        (@v3, 12, N'12', 11),
        (@v3, 13, N'13', 4),
        (@v3, 14, N'14', 5),
        (@v3, 15, N'15', 8);
    INSERT INTO dbo.VariablePronostico (IdSerie, Nombre, EsDependiente, Orden) VALUES (@s, N'Salario anual', 0, 3);
    DECLARE @v4 INT = SCOPE_IDENTITY();
    INSERT INTO dbo.ObservacionPronostico (IdVariable, Periodo, Etiqueta, Valor) VALUES
        (@v4, 1, N'1', 30),
        (@v4, 2, N'2', 20),
        (@v4, 3, N'3', 20),
        (@v4, 4, N'4', 54),
        (@v4, 5, N'5', 52),
        (@v4, 6, N'6', 27),
        (@v4, 7, N'7', 26),
        (@v4, 8, N'8', 52),
        (@v4, 9, N'9', 34),
        (@v4, 10, N'10', 28),
        (@v4, 11, N'11', 42),
        (@v4, 12, N'12', 84),
        (@v4, 13, N'13', 31),
        (@v4, 14, N'14', 38),
        (@v4, 15, N'15', 41);
    INSERT INTO dbo.VariablePronostico (IdSerie, Nombre, EsDependiente, Orden) VALUES (@s, N'Edad', 0, 4);
    DECLARE @v5 INT = SCOPE_IDENTITY();
    INSERT INTO dbo.ObservacionPronostico (IdVariable, Periodo, Etiqueta, Valor) VALUES
        (@v5, 1, N'1', 38),
        (@v5, 2, N'2', 52),
        (@v5, 3, N'3', 27),
        (@v5, 4, N'4', 36),
        (@v5, 5, N'5', 34),
        (@v5, 6, N'6', 45),
        (@v5, 7, N'7', 50),
        (@v5, 8, N'8', 60),
        (@v5, 9, N'9', 44),
        (@v5, 10, N'10', 39),
        (@v5, 11, N'11', 41),
        (@v5, 12, N'12', 58),
        (@v5, 13, N'13', 51),
        (@v5, 14, N'14', 63),
        (@v5, 15, N'15', 30);
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.SeriePronostico WHERE Nombre = N'Ejemplo: ventas de Novak Corporation (regresión múltiple)')
BEGIN
    INSERT INTO dbo.SeriePronostico (Nombre, Descripcion, Tipo, Metodo, K, Alfa, Pesos, LongitudEstacion, PeriodosFuturos)
    VALUES (N'Ejemplo: ventas de Novak Corporation (regresión múltiple)', N'Ejemplo de clase. Las ventas se explican por el ingreso personal disponible y la tasa de desempleo (2000-2016). Con un ingreso de 1185 y una tasa de 7.8, el pronóstico de 2017 es de unos 32.5 millones.', 'regresion', NULL, NULL, NULL, NULL, NULL, 1);
    DECLARE @s INT = SCOPE_IDENTITY();
    INSERT INTO dbo.VariablePronostico (IdSerie, Nombre, EsDependiente, Orden) VALUES (@s, N'Ventas (millones)', 1, 0);
    DECLARE @v1 INT = SCOPE_IDENTITY();
    INSERT INTO dbo.ObservacionPronostico (IdVariable, Periodo, Etiqueta, Valor) VALUES
        (@v1, 1, N'1', 8),
        (@v1, 2, N'2', 8.2),
        (@v1, 3, N'3', 8.5),
        (@v1, 4, N'4', 9.2),
        (@v1, 5, N'5', 10.2),
        (@v1, 6, N'6', 11.4),
        (@v1, 7, N'7', 12.8),
        (@v1, 8, N'8', 13.6),
        (@v1, 9, N'9', 14.6),
        (@v1, 10, N'10', 16.4),
        (@v1, 11, N'11', 17.8),
        (@v1, 12, N'12', 18.6),
        (@v1, 13, N'13', 20),
        (@v1, 14, N'14', 21.9),
        (@v1, 15, N'15', 24.9),
        (@v1, 16, N'16', 27.3),
        (@v1, 17, N'17', 29.1);
    INSERT INTO dbo.VariablePronostico (IdSerie, Nombre, EsDependiente, Orden) VALUES (@s, N'Ingreso personal', 0, 1);
    DECLARE @v2 INT = SCOPE_IDENTITY();
    INSERT INTO dbo.ObservacionPronostico (IdVariable, Periodo, Etiqueta, Valor) VALUES
        (@v2, 1, N'1', 336.1),
        (@v2, 2, N'2', 349.4),
        (@v2, 3, N'3', 362.9),
        (@v2, 4, N'4', 383.9),
        (@v2, 5, N'5', 402.8),
        (@v2, 6, N'6', 437),
        (@v2, 7, N'7', 472.2),
        (@v2, 8, N'8', 510.4),
        (@v2, 9, N'9', 544.5),
        (@v2, 10, N'10', 588.1),
        (@v2, 11, N'11', 630.4),
        (@v2, 12, N'12', 685.9),
        (@v2, 13, N'13', 742.8),
        (@v2, 14, N'14', 801.3),
        (@v2, 15, N'15', 903.1),
        (@v2, 16, N'16', 983.6),
        (@v2, 17, N'17', 1076.7);
    INSERT INTO dbo.VariablePronostico (IdSerie, Nombre, EsDependiente, Orden) VALUES (@s, N'Tasa de desempleo', 0, 2);
    DECLARE @v3 INT = SCOPE_IDENTITY();
    INSERT INTO dbo.ObservacionPronostico (IdVariable, Periodo, Etiqueta, Valor) VALUES
        (@v3, 1, N'1', 5.5),
        (@v3, 2, N'2', 5.5),
        (@v3, 3, N'3', 6.7),
        (@v3, 4, N'4', 5.5),
        (@v3, 5, N'5', 5.7),
        (@v3, 6, N'6', 5.2),
        (@v3, 7, N'7', 4.5),
        (@v3, 8, N'8', 3.8),
        (@v3, 9, N'9', 3.8),
        (@v3, 10, N'10', 3.6),
        (@v3, 11, N'11', 3.5),
        (@v3, 12, N'12', 4.9),
        (@v3, 13, N'13', 5.9),
        (@v3, 14, N'14', 5.6),
        (@v3, 15, N'15', 4.9),
        (@v3, 16, N'16', 5.6),
        (@v3, 17, N'17', 8.5);
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.SeriePronostico WHERE Nombre = N'Ejemplo: ventas de televisores (estacional)')
BEGIN
    INSERT INTO dbo.SeriePronostico (Nombre, Descripcion, Tipo, Metodo, K, Alfa, Pesos, LongitudEstacion, PeriodosFuturos)
    VALUES (N'Ejemplo: ventas de televisores (estacional)', N'Ejemplo de clase. Dieciséis trimestres con tendencia y estacionalidad. Índices estacionales 0.93, 0.84, 1.09 y 1.14; la tendencia desestacionalizada es T = 5.10 + 0.148·t.', 'serie', 'estacional', NULL, NULL, NULL, 4, 4);
    DECLARE @s INT = SCOPE_IDENTITY();
    INSERT INTO dbo.VariablePronostico (IdSerie, Nombre, EsDependiente, Orden) VALUES (@s, N'Ventas (miles)', 1, 0);
    DECLARE @v1 INT = SCOPE_IDENTITY();
    INSERT INTO dbo.ObservacionPronostico (IdVariable, Periodo, Etiqueta, Valor) VALUES
        (@v1, 1, N'2018-T1', 4.8),
        (@v1, 2, N'2018-T2', 4.1),
        (@v1, 3, N'2018-T3', 6),
        (@v1, 4, N'2018-T4', 6.5),
        (@v1, 5, N'2019-T1', 5.8),
        (@v1, 6, N'2019-T2', 5.2),
        (@v1, 7, N'2019-T3', 6.8),
        (@v1, 8, N'2019-T4', 7.4),
        (@v1, 9, N'2020-T1', 6),
        (@v1, 10, N'2020-T2', 5.6),
        (@v1, 11, N'2020-T3', 7.5),
        (@v1, 12, N'2020-T4', 7.8),
        (@v1, 13, N'2021-T1', 6.3),
        (@v1, 14, N'2021-T2', 5.9),
        (@v1, 15, N'2021-T3', 8),
        (@v1, 16, N'2021-T4', 8.4);
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.SeriePronostico WHERE Nombre = N'Ejemplo: ventas de Comex S.A. (semipromedios)')
BEGIN
    INSERT INTO dbo.SeriePronostico (Nombre, Descripcion, Tipo, Metodo, K, Alfa, Pesos, LongitudEstacion, PeriodosFuturos)
    VALUES (N'Ejemplo: ventas de Comex S.A. (semipromedios)', N'Ejemplo de clase con datos pares: seis años divididos en dos mitades. Yc = 433,333.33 + 44,444.44·x, con x = 3 el pronóstico de 2021 es S/. 566,666.67. Si se quita el año 2015 quedan datos impares y el pronóstico es S/. 538,800.', 'serie', 'semipromedios', NULL, NULL, NULL, NULL, 1);
    DECLARE @s INT = SCOPE_IDENTITY();
    INSERT INTO dbo.VariablePronostico (IdSerie, Nombre, EsDependiente, Orden) VALUES (@s, N'Ventas (S/.)', 1, 0);
    DECLARE @v1 INT = SCOPE_IDENTITY();
    INSERT INTO dbo.ObservacionPronostico (IdVariable, Periodo, Etiqueta, Valor) VALUES
        (@v1, 1, N'2015', 220000),
        (@v1, 2, N'2016', 330000),
        (@v1, 3, N'2017', 350000),
        (@v1, 4, N'2018', 410000),
        (@v1, 5, N'2019', 440000),
        (@v1, 6, N'2020', 450000);
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.SeriePronostico WHERE Nombre = N'Ejemplo: ventas de bicicletas (tendencia)')
BEGIN
    INSERT INTO dbo.SeriePronostico (Nombre, Descripcion, Tipo, Metodo, K, Alfa, Pesos, LongitudEstacion, PeriodosFuturos)
    VALUES (N'Ejemplo: ventas de bicicletas (tendencia)', N'Ejemplo de clase. Diez años con tendencia creciente. La recta ajustada es T = 20.4 + 1.1·t y la proyección del año 11 es 32.5 miles de unidades.', 'serie', 'tendencia', NULL, NULL, NULL, NULL, 1);
    DECLARE @s INT = SCOPE_IDENTITY();
    INSERT INTO dbo.VariablePronostico (IdSerie, Nombre, EsDependiente, Orden) VALUES (@s, N'Ventas (miles)', 1, 0);
    DECLARE @v1 INT = SCOPE_IDENTITY();
    INSERT INTO dbo.ObservacionPronostico (IdVariable, Periodo, Etiqueta, Valor) VALUES
        (@v1, 1, N'Año 1', 21.6),
        (@v1, 2, N'Año 2', 22.9),
        (@v1, 3, N'Año 3', 25.5),
        (@v1, 4, N'Año 4', 21.9),
        (@v1, 5, N'Año 5', 23.9),
        (@v1, 6, N'Año 6', 27.5),
        (@v1, 7, N'Año 7', 31.5),
        (@v1, 8, N'Año 8', 29.7),
        (@v1, 9, N'Año 9', 28.6),
        (@v1, 10, N'Año 10', 31.4);
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.SeriePronostico WHERE Nombre = N'Ejemplo: litros de nafta por semana (suavización)')
BEGIN
    INSERT INTO dbo.SeriePronostico (Nombre, Descripcion, Tipo, Metodo, K, Alfa, Pesos, LongitudEstacion, PeriodosFuturos)
    VALUES (N'Ejemplo: litros de nafta por semana (suavización)', N'Ejemplo de clase. Serie estable de 12 semanas. Con promedios móviles de orden 3 el pronóstico de la semana 13 es 19; con suavización exponencial y α = 0.2 es 19.18.', 'serie', 'suavizacion_exponencial', 3, 0.2, N'1,2,3', NULL, 1);
    DECLARE @s INT = SCOPE_IDENTITY();
    INSERT INTO dbo.VariablePronostico (IdSerie, Nombre, EsDependiente, Orden) VALUES (@s, N'Litros (miles)', 1, 0);
    DECLARE @v1 INT = SCOPE_IDENTITY();
    INSERT INTO dbo.ObservacionPronostico (IdVariable, Periodo, Etiqueta, Valor) VALUES
        (@v1, 1, N'Semana 1', 17),
        (@v1, 2, N'Semana 2', 21),
        (@v1, 3, N'Semana 3', 19),
        (@v1, 4, N'Semana 4', 23),
        (@v1, 5, N'Semana 5', 18),
        (@v1, 6, N'Semana 6', 16),
        (@v1, 7, N'Semana 7', 20),
        (@v1, 8, N'Semana 8', 18),
        (@v1, 9, N'Semana 9', 22),
        (@v1, 10, N'Semana 10', 20),
        (@v1, 11, N'Semana 11', 15),
        (@v1, 12, N'Semana 12', 22);
END
GO

-- ---------- MÓDULO: PROGRAMACIÓN DINÁMICA ----------
-- Casos de práctica del tema (los mismos que resuelven las diapositivas del curso).
-- Se insertan en orden inverso para que el primero del tema aparezca primero en la lista.

IF NOT EXISTS (SELECT 1 FROM dbo.ProblemaPD WHERE Nombre = N'Ejemplo: repartidor de leche (PD probabilística)')
BEGIN
    INSERT INTO dbo.ProblemaPD (Nombre, Descripcion, Tipo, Objetivo, Sentido, Origen, Destino, Recurso, Combinar, Fuente, Precio, Sobrante, Capacidad)
    VALUES (N'Ejemplo: repartidor de leche (PD probabilística)', N'Ejemplo 2 de clase. Se reparten 6 galones entre tres clientes con demanda aleatoria. Cada galón vendido deja 2 y cada galón sobrante 0.5. El ingreso esperado máximo es 9.75 repartiendo 1, 3 y 2 galones.', 'asignacion', 'max', NULL, NULL, NULL, 6, 'suma', 'demanda', 2, 0.5, NULL);
    DECLARE @p INT = SCOPE_IDENTITY();
    INSERT INTO dbo.EtapaPD (IdProblema, Nombre, Orden, Maximo, Peso, Ingreso) VALUES (@p, N'Cliente 1', 0, 3, NULL, NULL);
    DECLARE @e1 INT = SCOPE_IDENTITY();
    INSERT INTO dbo.ValorPD (IdEtapa, Cantidad, Valor, Probabilidad) VALUES
        (@e1, 1, NULL, 0.6),
        (@e1, 2, NULL, 0),
        (@e1, 3, NULL, 0.4);
    INSERT INTO dbo.EtapaPD (IdProblema, Nombre, Orden, Maximo, Peso, Ingreso) VALUES (@p, N'Cliente 2', 1, 3, NULL, NULL);
    DECLARE @e2 INT = SCOPE_IDENTITY();
    INSERT INTO dbo.ValorPD (IdEtapa, Cantidad, Valor, Probabilidad) VALUES
        (@e2, 1, NULL, 0.5),
        (@e2, 2, NULL, 0.1),
        (@e2, 3, NULL, 0.4);
    INSERT INTO dbo.EtapaPD (IdProblema, Nombre, Orden, Maximo, Peso, Ingreso) VALUES (@p, N'Cliente 3', 2, 3, NULL, NULL);
    DECLARE @e3 INT = SCOPE_IDENTITY();
    INSERT INTO dbo.ValorPD (IdEtapa, Cantidad, Valor, Probabilidad) VALUES
        (@e3, 1, NULL, 0.4),
        (@e3, 2, NULL, 0.3),
        (@e3, 3, NULL, 0.3);
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.ProblemaPD WHERE Nombre = N'Ejemplo: asignación de científicos (PD probabilística)')
BEGIN
    INSERT INTO dbo.ProblemaPD (Nombre, Descripcion, Tipo, Objetivo, Sentido, Origen, Destino, Recurso, Combinar, Fuente, Precio, Sobrante, Capacidad)
    VALUES (N'Ejemplo: asignación de científicos (PD probabilística)', N'Ejemplo 1 de clase. Se asignan 2 científicos adicionales a tres equipos para minimizar la probabilidad de que los tres fracasen. Como las probabilidades se multiplican, el resultado óptimo es 0.06 asignando 1 científico al equipo A y 1 al equipo C.', 'asignacion', 'min', NULL, NULL, NULL, 2, 'producto', 'tabla', NULL, NULL, NULL);
    DECLARE @p INT = SCOPE_IDENTITY();
    INSERT INTO dbo.EtapaPD (IdProblema, Nombre, Orden, Maximo, Peso, Ingreso) VALUES (@p, N'Equipo A', 0, 2, NULL, NULL);
    DECLARE @e1 INT = SCOPE_IDENTITY();
    INSERT INTO dbo.ValorPD (IdEtapa, Cantidad, Valor, Probabilidad) VALUES
        (@e1, 0, 0.4, NULL),
        (@e1, 1, 0.2, NULL),
        (@e1, 2, 0.15, NULL);
    INSERT INTO dbo.EtapaPD (IdProblema, Nombre, Orden, Maximo, Peso, Ingreso) VALUES (@p, N'Equipo B', 1, 2, NULL, NULL);
    DECLARE @e2 INT = SCOPE_IDENTITY();
    INSERT INTO dbo.ValorPD (IdEtapa, Cantidad, Valor, Probabilidad) VALUES
        (@e2, 0, 0.6, NULL),
        (@e2, 1, 0.4, NULL),
        (@e2, 2, 0.2, NULL);
    INSERT INTO dbo.EtapaPD (IdProblema, Nombre, Orden, Maximo, Peso, Ingreso) VALUES (@p, N'Equipo C', 2, 2, NULL, NULL);
    DECLARE @e3 INT = SCOPE_IDENTITY();
    INSERT INTO dbo.ValorPD (IdEtapa, Cantidad, Valor, Probabilidad) VALUES
        (@e3, 0, 0.8, NULL),
        (@e3, 1, 0.5, NULL),
        (@e3, 2, 0.3, NULL);
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.ProblemaPD WHERE Nombre = N'Ejemplo: asignación de 3 personas a 3 tareas')
BEGIN
    INSERT INTO dbo.ProblemaPD (Nombre, Descripcion, Tipo, Objetivo, Sentido, Origen, Destino, Recurso, Combinar, Fuente, Precio, Sobrante, Capacidad)
    VALUES (N'Ejemplo: asignación de 3 personas a 3 tareas', N'Caso de clase de asignación de recursos. Se reparten 3 trabajadores entre las tareas A, B y C, con un máximo de 2 por tarea, para maximizar la utilidad total.', 'asignacion', 'max', NULL, NULL, NULL, 3, 'suma', 'tabla', NULL, NULL, NULL);
    DECLARE @p INT = SCOPE_IDENTITY();
    INSERT INTO dbo.EtapaPD (IdProblema, Nombre, Orden, Maximo, Peso, Ingreso) VALUES (@p, N'Tarea A', 0, 2, NULL, NULL);
    DECLARE @e1 INT = SCOPE_IDENTITY();
    INSERT INTO dbo.ValorPD (IdEtapa, Cantidad, Valor, Probabilidad) VALUES
        (@e1, 0, 0, NULL),
        (@e1, 1, 30, NULL),
        (@e1, 2, 45, NULL);
    INSERT INTO dbo.EtapaPD (IdProblema, Nombre, Orden, Maximo, Peso, Ingreso) VALUES (@p, N'Tarea B', 1, 2, NULL, NULL);
    DECLARE @e2 INT = SCOPE_IDENTITY();
    INSERT INTO dbo.ValorPD (IdEtapa, Cantidad, Valor, Probabilidad) VALUES
        (@e2, 0, 0, NULL),
        (@e2, 1, 20, NULL),
        (@e2, 2, 35, NULL);
    INSERT INTO dbo.EtapaPD (IdProblema, Nombre, Orden, Maximo, Peso, Ingreso) VALUES (@p, N'Tarea C', 2, 2, NULL, NULL);
    DECLARE @e3 INT = SCOPE_IDENTITY();
    INSERT INTO dbo.ValorPD (IdEtapa, Cantidad, Valor, Probabilidad) VALUES
        (@e3, 0, 0, NULL),
        (@e3, 1, 25, NULL),
        (@e3, 2, 40, NULL);
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.ProblemaPD WHERE Nombre = N'Ejemplo: carga de un barco (mochila)')
BEGIN
    INSERT INTO dbo.ProblemaPD (Nombre, Descripcion, Tipo, Objetivo, Sentido, Origen, Destino, Recurso, Combinar, Fuente, Precio, Sobrante, Capacidad)
    VALUES (N'Ejemplo: carga de un barco (mochila)', N'Caso de clase. Un barco de 4 toneladas puede cargarse con tres artículos de pesos 2, 3 y 1 Tm e ingresos 31, 47 y 14 (miles). El objetivo es maximizar el ingreso total.', 'mochila', 'max', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 4);
    DECLARE @p INT = SCOPE_IDENTITY();
    INSERT INTO dbo.EtapaPD (IdProblema, Nombre, Orden, Maximo, Peso, Ingreso) VALUES (@p, N'Artículo 1', 0, NULL, 2, 31);
    INSERT INTO dbo.EtapaPD (IdProblema, Nombre, Orden, Maximo, Peso, Ingreso) VALUES (@p, N'Artículo 2', 1, NULL, 3, 47);
    INSERT INTO dbo.EtapaPD (IdProblema, Nombre, Orden, Maximo, Peso, Ingreso) VALUES (@p, N'Artículo 3', 2, NULL, 1, 14);
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.ProblemaPD WHERE Nombre = N'Ejemplo: ruta más corta por etapas (diligencia)')
BEGIN
    INSERT INTO dbo.ProblemaPD (Nombre, Descripcion, Tipo, Objetivo, Sentido, Origen, Destino, Recurso, Combinar, Fuente, Precio, Sobrante, Capacidad)
    VALUES (N'Ejemplo: ruta más corta por etapas (diligencia)', N'Caso clásico de PD determinista: una red de 4 etapas entre A y J. La ruta más corta mide 11 y pasa por A-C-E-H-J. Se puede resolver con recursión hacia atrás o hacia adelante y da el mismo resultado.', 'ruta', 'min', 'atras', N'A', N'J', NULL, NULL, NULL, NULL, NULL, NULL);
    DECLARE @p INT = SCOPE_IDENTITY();
    INSERT INTO dbo.ArcoPD (IdProblema, Desde, Hasta, Distancia) VALUES
        (@p, N'A', N'B', 2),
        (@p, N'A', N'C', 4),
        (@p, N'A', N'D', 3),
        (@p, N'B', N'E', 7),
        (@p, N'B', N'F', 4),
        (@p, N'B', N'G', 6),
        (@p, N'C', N'E', 3),
        (@p, N'C', N'F', 2),
        (@p, N'C', N'G', 4),
        (@p, N'D', N'E', 4),
        (@p, N'D', N'F', 1),
        (@p, N'D', N'G', 5),
        (@p, N'E', N'H', 1),
        (@p, N'E', N'I', 4),
        (@p, N'F', N'H', 6),
        (@p, N'F', N'I', 3),
        (@p, N'G', N'H', 3),
        (@p, N'G', N'I', 3),
        (@p, N'H', N'J', 3),
        (@p, N'I', N'J', 4);
END
GO

