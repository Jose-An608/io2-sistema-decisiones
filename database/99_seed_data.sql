-- =====================================================
-- 99_seed_data.sql - Datos de prueba de los 4 módulos
-- Ejecutar al final, después de los esquemas 01, 02, 03 y 04
-- =====================================================
USE IO2_Sistema;
GO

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

