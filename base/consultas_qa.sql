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

-- Cuentas por rol y estado
SELECT rol, estado, COUNT(*) AS cuentas
FROM usuarios
GROUP BY rol, estado
ORDER BY rol, estado;

-- Permisos efectivos por persona
SELECT u.nombre, u.rol, x.permiso
FROM usuarios u
JOIN (SELECT DISTINCT permiso FROM permisos_rol UNION SELECT permiso FROM permisos_usuario) x
LEFT JOIN permisos_rol r ON r.rol = u.rol AND r.permiso = x.permiso
LEFT JOIN permisos_usuario e ON e.usuario_id = u.id AND e.permiso = x.permiso
WHERE u.estado = 'activo' AND (u.es_super = 1 OR COALESCE(e.permitido, r.permiso IS NOT NULL) = 1)
ORDER BY u.nombre, x.permiso;

-- Recetas por estado y autor
SELECT p.nombre, p.estado, a.nombre AS autor, d.nombre AS decidio,
       (SELECT COUNT(*) FROM receta_faltantes f WHERE f.platillo_id = p.id) AS faltan
FROM platillos p
LEFT JOIN usuarios a ON a.id = p.autor_id
LEFT JOIN usuarios d ON d.id = p.decidido_por
WHERE p.eliminado = 0
ORDER BY p.estado DESC, p.nombre;

-- Respuestas de proveedores
SELECT d.nombre AS producto, d.categoria, u.nombre_comercial AS proveedor,
       r.tiene, r.precio_centimos / 100.0 AS precio
FROM consulta_detalle d
LEFT JOIN consulta_respuestas r ON r.consulta_id = d.consulta_id AND r.item = d.item
LEFT JOIN usuarios u ON u.id = r.usuario_id
ORDER BY producto, precio;

-- ===== VALIDACIONES DE CALIDAD (resultado esperado: 0 filas) =====

-- El total coincide con el detalle
SELECT p.numero, p.total_centimos, p.descuento_centimos, SUM(d.cantidad * d.precio_centimos) AS suma_detalle
FROM pedidos p LEFT JOIN pedido_detalle d ON d.pedido_id = p.id
GROUP BY p.id
HAVING p.total_centimos + p.descuento_centimos <> COALESCE(SUM(d.cantidad * d.precio_centimos), 0);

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

-- Ningún cocinero activo sin aprobación
SELECT u.nombre, u.contacto
FROM usuarios u
LEFT JOIN usuarios a ON a.id = u.decidido_por
WHERE u.rol = 'cocinero' AND u.estado = 'activo'
  AND (a.id IS NULL OR u.decidido_en IS NULL);

-- Cada contacto y cada RUC es de una sola cuenta
SELECT 'contacto' AS dato, contacto AS valor, COUNT(*) AS cuentas
FROM usuarios GROUP BY contacto HAVING COUNT(*) > 1
UNION ALL
SELECT 'ruc', ruc, COUNT(*)
FROM usuarios WHERE ruc IS NOT NULL GROUP BY ruc HAVING COUNT(*) > 1;

-- Los vales respetan mínimo, dueño y límite de usos
SELECT v.codigo, p.numero, 'mínimo o dueño' AS problema
FROM pedidos p JOIN vales v ON v.id = p.vale_id
WHERE p.estado <> 'anulado'
  AND (p.total_centimos + p.descuento_centimos < v.minimo_centimos
       OR (v.cliente_id IS NOT NULL AND v.cliente_id <> COALESCE(p.cliente_id, '')))
UNION ALL
SELECT v.codigo, NULL, 'más usos que el límite'
FROM vales v JOIN pedidos p ON p.vale_id = v.id AND p.estado <> 'anulado' AND p.descuenta_stock = 1
GROUP BY v.id HAVING COUNT(*) > v.usos_maximos;

-- Solo se venden recetas aprobadas
SELECT p.numero, pl.nombre, pl.estado
FROM pedido_detalle d
JOIN pedidos p ON p.id = d.pedido_id
JOIN platillos pl ON pl.id = d.platillo_id
WHERE pl.estado <> 'aprobada';

-- Toda receta de cocinero aprobada tiene quién la decidió y nada pendiente
SELECT p.nombre, u.nombre AS cocinero
FROM platillos p JOIN usuarios u ON u.id = p.autor_id AND u.rol = 'cocinero'
WHERE p.estado = 'aprobada'
  AND (p.decidido_por IS NULL OR EXISTS (SELECT 1 FROM receta_faltantes f WHERE f.platillo_id = p.id));

-- No hay mensajes entre proveedores ni con clientes
SELECT m.id, a.nombre AS de, b.nombre AS para
FROM mensajes m
JOIN usuarios a ON a.id = m.de_id
JOIN usuarios b ON b.id = m.para_id
WHERE (a.rol = 'proveedor' AND b.rol = 'proveedor') OR 'cliente' IN (a.rol, b.rol);
