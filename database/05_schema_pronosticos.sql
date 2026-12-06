-- =====================================================
-- 05_schema_pronosticos.sql - Módulo Pronósticos
-- Ejecutar después de 00_create_database.sql
-- Se puede ejecutar más de una vez (no duplica tablas)
-- =====================================================
USE IO2_Sistema;
GO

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
