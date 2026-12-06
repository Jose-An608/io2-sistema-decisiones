-- =====================================================
-- 04_schema_colas.sql - Módulo Teoría de colas
-- Ejecutar después de 00_create_database.sql
-- Se puede ejecutar más de una vez (no duplica tablas)
-- =====================================================
USE IO2_Sistema;
GO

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
