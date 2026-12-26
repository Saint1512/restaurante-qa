-- Consultas y validaciones para restaurante.db (SQLite 3)

-- ===== CONSULTAS DE INFORMACIÓN =====

-- Stock actual y mínimo
SELECT nombre, stock, stock_minimo, unidad, bajo_minimo
FROM v_stock
ORDER BY bajo_minimo DESC, nombre;

-- Ventas por día y medio de pago
SELECT date(p.creado_en) AS dia, g.metodo, COUNT(*) AS pedidos,
       SUM(p.total_centimos) / 100.0 AS soles
FROM pedidos p JOIN pagos g ON g.pedido_id = p.id
WHERE g.estado = 'pagado' AND p.estado <> 'anulado'
GROUP BY dia, g.metodo
ORDER BY dia DESC, soles DESC;

-- Platillos más vendidos
SELECT pl.nombre, SUM(d.cantidad) AS unidades,
       SUM(d.cantidad * d.precio_centimos) / 100.0 AS soles
FROM pedido_detalle d
JOIN platillos pl ON pl.id = d.platillo_id
JOIN pedidos p ON p.id = d.pedido_id
JOIN pagos g ON g.pedido_id = p.id
WHERE g.estado = 'pagado' AND p.estado <> 'anulado'
GROUP BY pl.id
ORDER BY unidades DESC;

-- Porciones que alcanzan
SELECT nombre, porciones
FROM v_porciones
ORDER BY porciones;

-- Costo y margen por platillo
SELECT pl.nombre, pl.precio_centimos / 100.0 AS precio,
       ROUND(SUM(r.cantidad * i.costo_centimos / CASE i.unidad WHEN 'und' THEN 1.0 ELSE 1000.0 END) / 100, 2) AS costo,
       ROUND(pl.precio_centimos / 100.0 - SUM(r.cantidad * i.costo_centimos / CASE i.unidad WHEN 'und' THEN 1.0 ELSE 1000.0 END) / 100, 2) AS margen
FROM platillos pl
JOIN recetas r ON r.platillo_id = pl.id
JOIN insumos i ON i.id = r.insumo_id
WHERE pl.eliminado = 0
GROUP BY pl.id
ORDER BY margen DESC;

-- Movimientos con saldo de un insumo
SELECT k.fecha, k.movimiento, k.cantidad,
       SUM(k.cantidad) OVER (ORDER BY k.fecha, k.movimiento) AS saldo
FROM v_kardex k
JOIN insumos i ON i.id = k.insumo_id
WHERE i.nombre = 'Lomo fino' -- cambia el nombre
ORDER BY k.fecha, k.movimiento;

-- Diferencias de inventario en soles
SELECT c.creado_en, i.nombre, d.cantidad_sistema, d.cantidad_contada,
       ROUND((d.cantidad_contada - d.cantidad_sistema) * i.costo_centimos
         / CASE i.unidad WHEN 'und' THEN 1.0 ELSE 1000.0 END / 100, 2) AS soles
FROM conteo_detalle d
JOIN conteos c ON c.id = d.conteo_id
JOIN insumos i ON i.id = d.insumo_id
WHERE d.cantidad_contada <> d.cantidad_sistema
ORDER BY soles;

-- ===== VALIDACIONES DE CALIDAD (resultado esperado: 0 filas) =====

-- El total coincide con el detalle
SELECT p.numero, p.total_centimos, SUM(d.cantidad * d.precio_centimos) AS suma_detalle
FROM pedidos p LEFT JOIN pedido_detalle d ON d.pedido_id = p.id
GROUP BY p.id
HAVING p.total_centimos <> COALESCE(SUM(d.cantidad * d.precio_centimos), 0);

-- El consumo coincide con la receta
-- Puede dar filas si la receta se editó después del pedido
SELECT p.numero, i.nombre, c.cantidad AS consumido, SUM(d.cantidad * r.cantidad) AS segun_receta
FROM pedido_consumo c
JOIN pedidos p ON p.id = c.pedido_id
JOIN insumos i ON i.id = c.insumo_id
LEFT JOIN pedido_detalle d ON d.pedido_id = c.pedido_id
LEFT JOIN recetas r ON r.platillo_id = d.platillo_id AND r.insumo_id = c.insumo_id
GROUP BY c.pedido_id, c.insumo_id
HAVING ABS(c.cantidad - COALESCE(SUM(d.cantidad * r.cantidad), 0)) > 0.001;

-- No hay números de operación repetidos
SELECT g.numero_operacion, COUNT(*) AS veces
FROM pagos g JOIN pedidos p ON p.id = g.pedido_id
WHERE g.numero_operacion IS NOT NULL AND p.estado <> 'anulado'
GROUP BY g.numero_operacion
HAVING COUNT(*) > 1;

-- Cocina solo atiende pedidos pagados
SELECT p.numero, p.estado, g.estado AS pago
FROM pedidos p JOIN pagos g ON g.pedido_id = p.id
WHERE p.estado IN ('preparando', 'listo', 'entregado') AND g.estado <> 'pagado';

-- Yape y Plin pagados tienen operación válida
SELECT p.numero, g.metodo, g.numero_operacion
FROM pagos g JOIN pedidos p ON p.id = g.pedido_id
WHERE g.metodo IN ('yape', 'plin') AND g.estado = 'pagado'
  AND (g.numero_operacion IS NULL OR g.numero_operacion GLOB '*[^0-9]*'
       OR LENGTH(g.numero_operacion) NOT BETWEEN 6 AND 15);

-- No hay stock negativo
SELECT nombre, stock, unidad
FROM v_stock
WHERE stock < 0;

-- No se recibe más de lo enviado
SELECT c.id, i.nombre, d.cantidad AS enviado, d.cantidad_recibida AS recibido
FROM compra_detalle d
JOIN compras c ON c.id = d.compra_id
JOIN insumos i ON i.id = d.insumo_id
WHERE d.cantidad_recibida > d.cantidad;
