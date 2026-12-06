-- =====================================================
-- 06_schema_pd.sql - Módulo Programación dinámica
-- Ejecutar después de 00_create_database.sql
-- Se puede ejecutar más de una vez (no duplica tablas)
-- =====================================================
USE IO2_Sistema;
GO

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
