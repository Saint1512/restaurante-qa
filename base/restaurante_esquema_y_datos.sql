-- Sistema de restaurante, fase 1. SQLite 3.
-- Datos de ejemplo. Montos en céntimos; cantidades en g, ml o unidades.
PRAGMA foreign_keys = ON;

CREATE TABLE proveedores (
  id      INTEGER PRIMARY KEY,
  nombre  TEXT NOT NULL UNIQUE
);
CREATE TABLE usuarios (
  id               TEXT PRIMARY KEY,
  nombre           TEXT NOT NULL,
  rol              TEXT NOT NULL CHECK (rol IN ('cliente','cocinero','proveedor','admin')),
  es_super         INTEGER NOT NULL CHECK (es_super IN (0,1)),
  estado           TEXT NOT NULL CHECK (estado IN ('pendiente','activo','rechazado','suspendido')),
  canal            TEXT NOT NULL CHECK (canal IN ('correo','wsp')),
  contacto         TEXT NOT NULL,
  ruc              TEXT,
  razon_social     TEXT,
  nombre_comercial TEXT,
  proveedor_id     INTEGER REFERENCES proveedores(id),
  motivo           TEXT,
  decidido_por     TEXT, -- quién aprobó, rechazó o creó la cuenta
  decidido_en      TEXT,
  creado_en        TEXT NOT NULL
);
CREATE TABLE permisos_rol (
  rol      TEXT NOT NULL,
  permiso  TEXT NOT NULL,
  PRIMARY KEY (rol, permiso)
);
CREATE TABLE permisos_usuario (
  usuario_id  TEXT NOT NULL REFERENCES usuarios(id),
  permiso     TEXT NOT NULL,
  permitido   INTEGER NOT NULL CHECK (permitido IN (0,1)),
  PRIMARY KEY (usuario_id, permiso)
);
CREATE TABLE vales (
  id               TEXT PRIMARY KEY,
  codigo           TEXT NOT NULL,
  tipo             TEXT NOT NULL CHECK (tipo IN ('%','monto')),
  valor            REAL NOT NULL, -- porcentaje, o céntimos si es monto
  minimo_centimos  INTEGER NOT NULL,
  vence            TEXT NOT NULL,
  usos_maximos     INTEGER NOT NULL,
  cliente_id       TEXT REFERENCES usuarios(id),
  activo           INTEGER NOT NULL CHECK (activo IN (0,1))
);
CREATE TABLE insumos (
  id              TEXT PRIMARY KEY,
  nombre          TEXT NOT NULL,
  unidad          TEXT NOT NULL CHECK (unidad IN ('g','ml','und')),
  stock_inicial   INTEGER NOT NULL CHECK (stock_inicial >= 0),
  stock_minimo    INTEGER NOT NULL CHECK (stock_minimo >= 0),
  costo_centimos  INTEGER NOT NULL CHECK (costo_centimos >= 0), -- por kg, litro o unidad
  proveedor_id    INTEGER REFERENCES proveedores(id),
  eliminado       INTEGER NOT NULL DEFAULT 0 CHECK (eliminado IN (0,1)),
  creado_en       TEXT NOT NULL,
  categoria       TEXT
);
CREATE TABLE platillos (
  id               TEXT PRIMARY KEY,
  nombre           TEXT NOT NULL,
  descripcion      TEXT,
  categoria        TEXT NOT NULL,
  precio_centimos  INTEGER NOT NULL CHECK (precio_centimos > 0),
  visible          INTEGER NOT NULL CHECK (visible IN (0,1)),
  eliminado        INTEGER NOT NULL CHECK (eliminado IN (0,1)),
  estado           TEXT NOT NULL CHECK (estado IN ('pendiente','aprobada','rechazada')),
  autor_id         TEXT REFERENCES usuarios(id),
  decidido_por     TEXT,
  motivo           TEXT
);
CREATE TABLE receta_faltantes ( -- insumos que el cocinero pide y no están en almacén
  platillo_id  TEXT NOT NULL REFERENCES platillos(id),
  nombre       TEXT NOT NULL,
  categoria    TEXT NOT NULL,
  cantidad     REAL NOT NULL,
  unidad       TEXT NOT NULL,
  PRIMARY KEY (platillo_id, nombre)
);
CREATE TABLE proveedor_categorias (
  usuario_id  TEXT NOT NULL REFERENCES usuarios(id),
  categoria   TEXT NOT NULL,
  PRIMARY KEY (usuario_id, categoria)
);
CREATE TABLE consultas (
  id           TEXT PRIMARY KEY,
  autor_id     TEXT NOT NULL REFERENCES usuarios(id),
  platillo_id  TEXT REFERENCES platillos(id),
  estado       TEXT NOT NULL CHECK (estado IN ('abierta','cerrada')),
  creado_en    TEXT NOT NULL
);
CREATE TABLE consulta_detalle (
  consulta_id  TEXT NOT NULL REFERENCES consultas(id),
  item         INTEGER NOT NULL,
  nombre       TEXT NOT NULL,
  categoria    TEXT NOT NULL,
  cantidad     REAL NOT NULL,
  unidad       TEXT NOT NULL,
  PRIMARY KEY (consulta_id, item)
);
CREATE TABLE consulta_respuestas (
  consulta_id      TEXT NOT NULL,
  item             INTEGER NOT NULL,
  usuario_id       TEXT NOT NULL REFERENCES usuarios(id),
  tiene            INTEGER NOT NULL CHECK (tiene IN (0,1)),
  precio_centimos  INTEGER NOT NULL,
  nota             TEXT,
  PRIMARY KEY (consulta_id, item, usuario_id),
  FOREIGN KEY (consulta_id, item) REFERENCES consulta_detalle(consulta_id, item)
);
CREATE TABLE mensajes ( -- sin el texto: las conversaciones son privadas
  id         TEXT PRIMARY KEY,
  de_id      TEXT NOT NULL REFERENCES usuarios(id),
  para_id    TEXT NOT NULL REFERENCES usuarios(id),
  largo      INTEGER NOT NULL,
  creado_en  TEXT NOT NULL
);
CREATE TABLE recetas (
  platillo_id  TEXT NOT NULL REFERENCES platillos(id),
  insumo_id    TEXT NOT NULL REFERENCES insumos(id),
  cantidad     REAL NOT NULL CHECK (cantidad > 0),
  PRIMARY KEY (platillo_id, insumo_id)
);
CREATE TABLE pedidos (
  id              TEXT PRIMARY KEY,
  numero          INTEGER NOT NULL,
  cliente         TEXT NOT NULL,
  lugar           TEXT NOT NULL,
  nota            TEXT,
  total_centimos  INTEGER NOT NULL,
  estado          TEXT NOT NULL CHECK (estado IN ('nuevo','preparando','listo','entregado','anulado')),
  descuenta_stock INTEGER NOT NULL CHECK (descuenta_stock IN (0,1)), -- 0: anulado a tiempo o reserva vencida
  creado_en       TEXT NOT NULL,
  cliente_id      TEXT REFERENCES usuarios(id),
  vale_id         TEXT REFERENCES vales(id),
  descuento_centimos INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE pagos (
  pedido_id        TEXT PRIMARY KEY REFERENCES pedidos(id),
  metodo           TEXT NOT NULL CHECK (metodo IN ('yape','plin','tarjeta','efectivo')),
  estado           TEXT NOT NULL CHECK (estado IN ('esperando','pendiente','verificar','pagado','rechazado')),
  numero_operacion TEXT
);
CREATE TABLE pedido_detalle (
  pedido_id        TEXT NOT NULL REFERENCES pedidos(id),
  platillo_id      TEXT NOT NULL REFERENCES platillos(id),
  cantidad         INTEGER NOT NULL CHECK (cantidad > 0),
  precio_centimos  INTEGER NOT NULL,
  PRIMARY KEY (pedido_id, platillo_id)
);
CREATE TABLE pedido_consumo (
  pedido_id  TEXT NOT NULL REFERENCES pedidos(id),
  insumo_id  TEXT NOT NULL REFERENCES insumos(id),
  cantidad   REAL NOT NULL,
  PRIMARY KEY (pedido_id, insumo_id)
);
CREATE TABLE compras (
  id            TEXT PRIMARY KEY,
  proveedor_id  INTEGER NOT NULL REFERENCES proveedores(id),
  estado        TEXT NOT NULL CHECK (estado IN ('solicitada','enviada','recibida','rechazada')),
  guia          TEXT,
  creado_en     TEXT NOT NULL,
  recibido_en   TEXT
);
CREATE TABLE compra_detalle (
  compra_id          TEXT NOT NULL REFERENCES compras(id),
  insumo_id          TEXT NOT NULL REFERENCES insumos(id),
  cantidad           INTEGER NOT NULL,
  cantidad_recibida  INTEGER,
  costo_centimos     INTEGER NOT NULL,
  PRIMARY KEY (compra_id, insumo_id)
);
CREATE TABLE conteos (
  id         TEXT PRIMARY KEY,
  hecho_por  TEXT,
  creado_en  TEXT NOT NULL
);
CREATE TABLE conteo_detalle (
  conteo_id         TEXT NOT NULL REFERENCES conteos(id),
  insumo_id         TEXT NOT NULL REFERENCES insumos(id),
  cantidad_sistema  REAL NOT NULL,
  cantidad_contada  REAL NOT NULL,
  PRIMARY KEY (conteo_id, insumo_id)
);
CREATE TABLE mermas (
  id         TEXT PRIMARY KEY,
  insumo_id  TEXT NOT NULL REFERENCES insumos(id),
  cantidad   REAL NOT NULL, -- negativa: sale del almacén
  motivo     TEXT NOT NULL,
  creado_en  TEXT NOT NULL
);

CREATE VIEW v_kardex AS
  SELECT id AS insumo_id, creado_en AS fecha, 'Stock inicial' AS movimiento, stock_inicial AS cantidad FROM insumos
  UNION ALL
  SELECT pc.insumo_id, p.creado_en, 'Pedido ' || p.numero, -pc.cantidad
    FROM pedido_consumo pc JOIN pedidos p ON p.id = pc.pedido_id WHERE p.descuenta_stock = 1
  UNION ALL
  SELECT cd.insumo_id, c.creado_en, 'Ajuste por conteo', cd.cantidad_contada - cd.cantidad_sistema
    FROM conteo_detalle cd JOIN conteos c ON c.id = cd.conteo_id WHERE cd.cantidad_contada <> cd.cantidad_sistema
  UNION ALL
  SELECT cd.insumo_id, c.recibido_en, 'Compra recibida', cd.cantidad_recibida
    FROM compra_detalle cd JOIN compras c ON c.id = cd.compra_id WHERE c.estado = 'recibida'
  UNION ALL
  SELECT insumo_id, creado_en, motivo, cantidad FROM mermas;

CREATE VIEW v_stock AS
  SELECT i.id AS insumo_id, i.nombre, i.unidad, SUM(k.cantidad) AS stock, i.stock_minimo,
         SUM(k.cantidad) < i.stock_minimo AS bajo_minimo
    FROM insumos i JOIN v_kardex k ON k.insumo_id = i.id WHERE i.eliminado = 0 GROUP BY i.id;

CREATE VIEW v_porciones AS
  SELECT p.id AS platillo_id, p.nombre, MIN(MAX(0, CAST(s.stock / r.cantidad AS INTEGER))) AS porciones
    FROM platillos p JOIN recetas r ON r.platillo_id = p.id JOIN v_stock s ON s.insumo_id = r.insumo_id
   WHERE p.eliminado = 0 AND p.estado = 'aprobada' GROUP BY p.id;

BEGIN;
INSERT INTO proveedores VALUES
  (1, 'Distribuidora Andina'),
  (2, 'Mercado Central'),
  (3, 'Pesquera del Puerto');
INSERT INTO usuarios VALUES
  ('ejsuper', 'Administración', 'admin', 1, 'activo', 'correo', 'admin@example.com', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '2026-12-23 23:01:15'),
  ('ejcoci', 'Marco', 'cocinero', 0, 'activo', 'correo', 'marco@example.com', NULL, NULL, NULL, NULL, NULL, 'ejsuper', '2026-12-24 23:01:15', '2026-12-23 23:01:15'),
  ('ejpen', 'Elena', 'cocinero', 0, 'pendiente', 'correo', 'elena@example.com', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '2026-12-25 22:01:15'),
  ('ejprov', 'Raúl', 'proveedor', 0, 'activo', 'correo', 'ventas@example.com', '20000000010', 'Pesquera del Puerto S.A.C.', 'Pesquera del Puerto', 3, NULL, 'ejsuper', '2026-12-24 23:01:15', '2026-12-23 23:01:15'),
  ('ejcli', 'Ana', 'cliente', 0, 'activo', 'correo', 'ana@example.com', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '2026-12-23 23:01:15');
INSERT INTO permisos_rol VALUES
  ('cliente', 'pedidos.crear'),
  ('cliente', 'vales.usar'),
  ('cocinero', 'cocina.pedidos'),
  ('cocinero', 'recetas.ver'),
  ('cocinero', 'recetas.crear'),
  ('cocinero', 'consultas.crear'),
  ('cocinero', 'inventario.contar'),
  ('cocinero', 'inventario.merma'),
  ('cocinero', 'chat.usar'),
  ('proveedor', 'compras.atender'),
  ('proveedor', 'alertas.ver'),
  ('proveedor', 'consultas.responder'),
  ('proveedor', 'chat.usar'),
  ('admin', 'recetas.ver'),
  ('admin', 'recetas.aprobar'),
  ('admin', 'consultas.crear'),
  ('admin', 'chat.usar'),
  ('admin', 'inventario.contar'),
  ('admin', 'inventario.merma'),
  ('admin', 'resumen.ver'),
  ('admin', 'insumos.editar'),
  ('admin', 'platillos.editar'),
  ('admin', 'pagos.gestionar'),
  ('admin', 'compras.gestionar'),
  ('admin', 'vales.gestionar'),
  ('admin', 'usuarios.aprobar'),
  ('admin', 'usuarios.permisos'),
  ('admin', 'sql.usar'),
  ('admin', 'ajustes.editar');
INSERT INTO vales VALUES
  ('ejv1', 'BIENVENIDA10', '%', 10, 3000, '2027-01-24', 100, NULL, 1),
  ('ejv2', 'ANA5', 'monto', 500, 2000, '2027-01-09', 1, 'ejcli', 1);
INSERT INTO insumos VALUES
  ('lomo', 'Lomo fino', 'g', 6000, 3000, 4800, 2, 0, '2026-12-23 23:01:15', 'Carnes y aves'),
  ('pollo', 'Pechuga de pollo', 'g', 5000, 2000, 1600, 2, 0, '2026-12-23 23:01:15', 'Carnes y aves'),
  ('pesc', 'Pescado blanco', 'g', 2200, 3000, 3200, 3, 0, '2026-12-23 23:01:15', 'Pescados y mariscos'),
  ('papa', 'Papa amarilla', 'g', 14000, 5000, 450, 2, 0, '2026-12-23 23:01:15', 'Verduras y frutas'),
  ('cam', 'Camote', 'g', 4000, 2000, 320, 2, 0, '2026-12-23 23:01:15', 'Verduras y frutas'),
  ('ceb', 'Cebolla roja', 'g', 6000, 2000, 380, 2, 0, '2026-12-23 23:01:15', 'Verduras y frutas'),
  ('tom', 'Tomate', 'g', 5000, 2000, 400, 2, 0, '2026-12-23 23:01:15', 'Verduras y frutas'),
  ('lim', 'Limón', 'g', 2500, 2000, 700, 2, 0, '2026-12-23 23:01:15', 'Verduras y frutas'),
  ('aji', 'Ají amarillo', 'g', 1500, 1000, 900, 2, 0, '2026-12-23 23:01:15', 'Verduras y frutas'),
  ('cul', 'Culantro', 'g', 600, 300, 800, 2, 0, '2026-12-23 23:01:15', 'Verduras y frutas'),
  ('palta', 'Palta', 'g', 2000, 1000, 950, 2, 0, '2026-12-23 23:01:15', 'Verduras y frutas'),
  ('choc', 'Choclo', 'g', 3000, 1000, 600, 2, 0, '2026-12-23 23:01:15', 'Verduras y frutas'),
  ('arroz', 'Arroz', 'g', 20000, 8000, 420, 1, 0, '2026-12-23 23:01:15', 'Abarrotes'),
  ('fid', 'Fideo cabello de ángel', 'g', 3000, 1000, 650, 1, 0, '2026-12-23 23:01:15', 'Abarrotes'),
  ('ace', 'Aceite', 'ml', 9000, 4000, 890, 1, 0, '2026-12-23 23:01:15', 'Abarrotes'),
  ('sil', 'Sillao', 'ml', 2000, 1000, 1100, 1, 0, '2026-12-23 23:01:15', 'Abarrotes'),
  ('lev', 'Leche evaporada', 'ml', 5000, 3000, 980, 1, 0, '2026-12-23 23:01:15', 'Lácteos y huevos'),
  ('cond', 'Leche condensada', 'ml', 900, 1500, 1600, 1, 0, '2026-12-23 23:01:15', 'Lácteos y huevos'),
  ('huevo', 'Huevos', 'und', 60, 30, 60, 1, 0, '2026-12-23 23:01:15', 'Lácteos y huevos'),
  ('pan', 'Pan de molde', 'g', 1500, 500, 1200, 1, 0, '2026-12-23 23:01:15', 'Abarrotes'),
  ('maiz', 'Maíz morado', 'g', 4000, 1500, 750, 1, 0, '2026-12-23 23:01:15', 'Verduras y frutas'),
  ('az', 'Azúcar', 'g', 8000, 3000, 400, 1, 0, '2026-12-23 23:01:15', 'Abarrotes');
INSERT INTO platillos VALUES
  ('lomos', 'Lomo saltado', 'Lomo al wok con cebolla, tomate, papas fritas y arroz.', 'Fondos', 3400, 1, 0, 'aprobada', NULL, NULL, NULL),
  ('ajig', 'Ají de gallina', 'Pollo deshilachado en crema de ají amarillo, con papa y arroz.', 'Fondos', 2600, 1, 0, 'aprobada', NULL, NULL, NULL),
  ('cev', 'Ceviche clásico', 'Pescado del día en limón, con camote y choclo.', 'Entradas', 3600, 1, 0, 'aprobada', NULL, NULL, NULL),
  ('causa', 'Causa de pollo', 'Papa amarilla prensada, pollo y palta.', 'Entradas', 1800, 1, 0, 'aprobada', NULL, NULL, NULL),
  ('sopa', 'Sopa criolla', 'Caldo con carne, fideo, leche y huevo.', 'Sopas', 2200, 1, 0, 'aprobada', NULL, NULL, NULL),
  ('susp', 'Suspiro limeño', 'Manjar suave con merengue y canela.', 'Postres', 1400, 1, 0, 'aprobada', NULL, NULL, NULL),
  ('chi', 'Chicha morada', 'Vaso de 400 ml, con limón.', 'Bebidas', 700, 1, 0, 'aprobada', NULL, NULL, NULL),
  ('ejr1', 'Tacu tacu con lomo', 'Arroz y papa dorados a la plancha, con lomo y cebolla.', 'Fondos', 3200, 1, 0, 'pendiente', 'ejcoci', NULL, NULL),
  ('ejr2', 'Chupe de camarones', 'Sopa cremosa con camarones, leche y huevo.', 'Sopas', 3800, 1, 0, 'pendiente', 'ejcoci', NULL, NULL);
INSERT INTO receta_faltantes VALUES
  ('ejr2', 'Camarones', 'Pescados y mariscos', 200, 'g');
INSERT INTO proveedor_categorias VALUES
  ('ejprov', 'Pescados y mariscos');
INSERT INTO recetas VALUES
  ('lomos', 'lomo', 180),
  ('lomos', 'papa', 200),
  ('lomos', 'ceb', 80),
  ('lomos', 'tom', 80),
  ('lomos', 'arroz', 120),
  ('lomos', 'ace', 50),
  ('lomos', 'sil', 20),
  ('ajig', 'pollo', 160),
  ('ajig', 'aji', 50),
  ('ajig', 'pan', 40),
  ('ajig', 'lev', 80),
  ('ajig', 'papa', 150),
  ('ajig', 'arroz', 120),
  ('ajig', 'huevo', 1),
  ('cev', 'pesc', 200),
  ('cev', 'lim', 120),
  ('cev', 'ceb', 60),
  ('cev', 'cam', 100),
  ('cev', 'choc', 60),
  ('cev', 'aji', 10),
  ('cev', 'cul', 5),
  ('causa', 'papa', 220),
  ('causa', 'pollo', 80),
  ('causa', 'palta', 60),
  ('causa', 'aji', 20),
  ('causa', 'lim', 20),
  ('causa', 'huevo', 1),
  ('sopa', 'lomo', 100),
  ('sopa', 'fid', 60),
  ('sopa', 'ceb', 40),
  ('sopa', 'tom', 40),
  ('sopa', 'lev', 60),
  ('sopa', 'huevo', 1),
  ('susp', 'cond', 90),
  ('susp', 'lev', 90),
  ('susp', 'huevo', 2),
  ('susp', 'az', 30),
  ('chi', 'maiz', 80),
  ('chi', 'az', 30),
  ('chi', 'lim', 20),
  ('ejr1', 'arroz', 150),
  ('ejr1', 'lomo', 150),
  ('ejr1', 'papa', 80),
  ('ejr1', 'ceb', 50),
  ('ejr1', 'ace', 30),
  ('ejr2', 'papa', 120),
  ('ejr2', 'lev', 80),
  ('ejr2', 'huevo', 1);
INSERT INTO pedidos VALUES
  ('ej1', 1, 'Rosa', 'Mesa 2', NULL, 8200, 'entregado', 1, '2026-12-25 21:26:15', NULL, NULL, 0),
  ('ej2', 2, 'Martín', 'Para llevar', NULL, 4000, 'entregado', 1, '2026-12-25 22:01:15', NULL, NULL, 0),
  ('ej3', 3, 'Lucía', 'Mesa 5', NULL, 8600, 'listo', 1, '2026-12-25 22:37:15', NULL, NULL, 0),
  ('ej4', 4, 'Jorge', 'Mesa 1', 'Papas bien doradas', 5200, 'preparando', 1, '2026-12-25 22:47:15', NULL, NULL, 0),
  ('ej5', 5, 'Carmen', 'Mesa 3', NULL, 5800, 'nuevo', 1, '2026-12-25 22:55:15', NULL, NULL, 0),
  ('ej6', 6, 'Diego', 'Mesa 7', NULL, 6600, 'nuevo', 1, '2026-12-25 22:59:15', NULL, NULL, 0);
INSERT INTO pagos VALUES
  ('ej1', 'yape', 'pagado', '48213077'),
  ('ej2', 'efectivo', 'pagado', NULL),
  ('ej3', 'tarjeta', 'pagado', NULL),
  ('ej4', 'plin', 'pagado', '90361542'),
  ('ej5', 'yape', 'pagado', '48219950'),
  ('ej6', 'yape', 'verificar', '48220316');
INSERT INTO pedido_detalle VALUES
  ('ej1', 'lomos', 2, 3400),
  ('ej1', 'chi', 2, 700),
  ('ej2', 'ajig', 1, 2600),
  ('ej2', 'susp', 1, 1400),
  ('ej3', 'cev', 2, 3600),
  ('ej3', 'chi', 2, 700),
  ('ej4', 'lomos', 1, 3400),
  ('ej4', 'causa', 1, 1800),
  ('ej5', 'sopa', 2, 2200),
  ('ej5', 'chi', 2, 700),
  ('ej6', 'ajig', 2, 2600),
  ('ej6', 'susp', 1, 1400);
INSERT INTO pedido_consumo VALUES
  ('ej1', 'lomo', 360),
  ('ej1', 'papa', 400),
  ('ej1', 'ceb', 160),
  ('ej1', 'tom', 160),
  ('ej1', 'arroz', 240),
  ('ej1', 'ace', 100),
  ('ej1', 'sil', 40),
  ('ej1', 'maiz', 160),
  ('ej1', 'az', 60),
  ('ej1', 'lim', 40),
  ('ej2', 'pollo', 160),
  ('ej2', 'aji', 50),
  ('ej2', 'pan', 40),
  ('ej2', 'lev', 170),
  ('ej2', 'papa', 150),
  ('ej2', 'arroz', 120),
  ('ej2', 'huevo', 3),
  ('ej2', 'cond', 90),
  ('ej2', 'az', 30),
  ('ej3', 'pesc', 400),
  ('ej3', 'lim', 280),
  ('ej3', 'ceb', 120),
  ('ej3', 'cam', 200),
  ('ej3', 'choc', 120),
  ('ej3', 'aji', 20),
  ('ej3', 'cul', 10),
  ('ej3', 'maiz', 160),
  ('ej3', 'az', 60),
  ('ej4', 'lomo', 180),
  ('ej4', 'papa', 420),
  ('ej4', 'ceb', 80),
  ('ej4', 'tom', 80),
  ('ej4', 'arroz', 120),
  ('ej4', 'ace', 50),
  ('ej4', 'sil', 20),
  ('ej4', 'pollo', 80),
  ('ej4', 'palta', 60),
  ('ej4', 'aji', 20),
  ('ej4', 'lim', 20),
  ('ej4', 'huevo', 1),
  ('ej5', 'lomo', 200),
  ('ej5', 'fid', 120),
  ('ej5', 'ceb', 80),
  ('ej5', 'tom', 80),
  ('ej5', 'lev', 120),
  ('ej5', 'huevo', 2),
  ('ej5', 'maiz', 160),
  ('ej5', 'az', 60),
  ('ej5', 'lim', 40),
  ('ej6', 'pollo', 320),
  ('ej6', 'aji', 100),
  ('ej6', 'pan', 80),
  ('ej6', 'lev', 250),
  ('ej6', 'papa', 300),
  ('ej6', 'arroz', 240),
  ('ej6', 'huevo', 4),
  ('ej6', 'cond', 90),
  ('ej6', 'az', 30);
INSERT INTO compras VALUES
  ('ejc', 3, 'solicitada', NULL, '2026-12-25 22:01:15', NULL);
INSERT INTO compra_detalle VALUES
  ('ejc', 'pesc', 5000, NULL, 3200);
INSERT INTO consultas VALUES
  ('ejq1', 'ejcoci', 'ejr2', 'abierta', '2026-12-25 22:21:15');
INSERT INTO consulta_detalle VALUES
  ('ejq1', 0, 'Camarones', 'Pescados y mariscos', 200, 'g');
INSERT INTO mensajes VALUES
  ('ejm1', 'ejcoci', 'ejprov', 60, '2026-12-25 22:26:15');
COMMIT;
