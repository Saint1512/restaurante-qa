# Reporte de pruebas

Fecha: 25 de diciembre de 2026.

**Estado actual: 81 de 81 casos automatizados cumplen (91 ejecuciones) y no quedan defectos abiertos conocidos.**

| Ciclo | Versión | Casos que cumplen | Defectos abiertos |
|---|---|---|---|
| 1 | «Consola SQL» | 24 de 27 | DEF-01, DEF-02, DEF-03 |
| 2 (retest y regresión) | «Corrige DEF-01 a DEF-03» | 29 de 29 | Ninguno conocido |
| 3 (cuentas, permisos y vales) | «Accesos y vales» | 52 de 52 | Ninguno conocido |
| 4 (recetas, proveedores y chat) | «Recetas y chat» | 64 de 64 | Ninguno conocido |
| 5 (servidor compartido) | «Servidor» | 81 de 81 | Ninguno conocido |

## Ciclo 5: servidor, base compartida e ingreso por correo

| Tema | Casos | Cumplen |
|---|---|---|
| Ingreso por correo y superusuario | CP-65 a CP-67, CP-73, CP-75 | 5 de 5 |
| Trabajo entre equipos: pedidos, chat, recetas, compras, vales | CP-68, CP-69, CP-78, CP-79 | 4 de 4 |
| Permisos y privacidad en el servidor | CP-70, CP-71, CP-74, CP-80 | 4 de 4 |
| Concurrencia e integridad | CP-72, CP-76 | 2 de 2 |
| SQL con cabeceras de seguridad y borrado total | CP-77, CP-81 | 2 de 2 |

Los 17 casos se ejecutaron sobre Postgres embebido (PGlite) y sobre PostgreSQL 16.

Defectos hallados al revisar el código, corregidos antes de publicar:

| ID | Defecto | Regresión |
|---|---|---|
| DEF-06 | La API aceptaba cantidades de receta como texto; al sumar consumos se concatenaban | CP-76 |
| DEF-07 | La API aceptaba identificadores reservados como `__proto__` | CP-70 |
| DEF-08 | Una lectura simultánea a una escritura podía quedar con datos viejos y versión nueva | Sin caso automatizado; revisado en el código |

**No probado:** entrega real de correos, carga con muchos usuarios y el servidor ya encendido en Vercel con Neon.

## Ciclo 4: recetas, proveedores y chat

| Módulo | Casos | Cumplen |
|---|---|---|
| Propuesta y aprobación de recetas | CP-53 a CP-55 | 3 de 3 |
| Insumos que faltan, categorías y alertas | CP-56 a CP-60 | 5 de 5 |
| Chat | CP-61 a CP-64 | 4 de 4 |

También se comprobó que los datos creados con la versión anterior, incluidos roles personalizados, siguen funcionando.

**No probado:** chat entre dos dispositivos distintos. En el sitio público no es posible, porque los datos viven en cada navegador.

## Ciclo 3: cuentas, permisos y vales

| Módulo | Casos | Cumplen |
|---|---|---|
| Guardado en el navegador | CP-30 | 1 de 1 |
| Clientes y códigos de acceso | CP-31 a CP-35 | 5 de 5 |
| Aprobación de cocineros | CP-36 y CP-37 | 2 de 2 |
| Proveedores y RUC | CP-38 a CP-40 | 3 de 3 |
| Administradores y permisos | CP-41 a CP-47 | 7 de 7 |
| Vales de descuento | CP-48 a CP-52 | 5 de 5 |

Durante el desarrollo, CP-41 mostró que un administrador nuevo entraba a la vista de cocina. Se corrigió antes de publicar.

**Riesgo conocido:** los permisos se aplican en el navegador. Alguien con conocimientos técnicos puede saltárselos en su propia copia de la demostración. Para uso real hay que repetir cada regla en un servidor.

**No probado:** envío real de correos o WhatsApp, y consulta del RUC en SUNAT.

## Ciclo 2: retest

Las pruebas de cada defecto se ejecutaron contra la versión anterior, donde fallan, y contra la corregida, donde cumplen.

| ID | Corrección | Caso | Retest en la app real |
|---|---|---|---|
| DEF-01 | No se guarda una recepción mayor a lo enviado; indica el máximo | CP-21 | No repetido, solo automatizado |
| DEF-02 | El precio se valida en céntimos; mínimo S/ 0.01 | CP-22 | Cumple, captura 12 |
| DEF-03 | La cantidad se valida ya redondeada; mínimo 0.001 kg | CP-23 | Cumple, captura 13 |
| DEF-04 | Una solicitud de compra de 0.0001 kg se guardaba con cantidad 0 | CP-28 | Solo automatizado |
| DEF-05 | Una merma de 1.5 unidades se redondeaba a 2 sin aviso | CP-29 | Solo automatizado |

DEF-04 y DEF-05 aparecieron al analizar la causa de DEF-02 y DEF-03: se validaba el valor escrito y no el que se guardaba.

La compra de 8 kg del ciclo 1 sigue en los datos de la app. Por eso la validación «No se recibe más de lo enviado» todavía muestra esa fila: es un registro anterior a la corrección.

# Ciclo 1: ejecución inicial

## Defectos

| ID | Defecto | Severidad propuesta | Caso |
|---|---|---|---|
| DEF-01 | Se puede recibir más cantidad que la enviada | Media | CP-21, V-06 |
| DEF-02 | Un precio de 0.001 se guarda como S/ 0.00 y bloquea la consola SQL | Alta | CP-22 |
| DEF-03 | Se registra una merma con cantidad 0 | Baja | CP-23 |

### DEF-01 Se puede recibir más cantidad que la enviada
1. Como proveedor, confirmar un envío de 5 kg de Pescado blanco.
2. Como administrador, en Compras, pulsar Recibir y escribir 8.

- **Esperado:** rechazo o advertencia antes de guardar.
- **Obtenido:** se acepta sin aviso. El stock sube 8 kg y el total pasa de S/ 160.00 a S/ 256.00.
- **Evidencia:** capturas 05, 06 y 07. La validación SQL devuelve enviado 5000 y recibido 8000.

### DEF-02 Precio que se redondea a cero
1. Crear un platillo con precio 0.001 y una receta válida.
2. Abrir Consultas SQL y ejecutar cualquier consulta.

- **Esperado:** rechazo, porque el precio debe ser mayor que cero.
- **Obtenido:** se guarda en S/ 0.00. Desde entonces toda consulta falla con `CHECK constraint failed: precio_centimos > 0`.
- **Causa probable:** la validación se hace antes de redondear a céntimos.

### DEF-03 Merma con cantidad cero
1. En Inventario diario, registrar una merma de 0.0001 kg.

- **Esperado:** rechazo.
- **Obtenido:** se registra con cantidad 0. Misma causa probable que DEF-02.

## Pruebas automatizadas del ciclo 1

31 ejecuciones de 27 casos, en 25 segundos, con Chromium sobre Linux. Falta ejecutarlas en Windows.

| Módulo | Casos | Cumplen |
|---|---|---|
| Insumos | CP-01 a CP-04 | 4 de 4 |
| Inventario diario | CP-05 a CP-07 | 3 de 3 |
| Platillos | CP-08 a CP-10 | 3 de 3 |
| Pedidos y pagos | CP-11 a CP-19 | 9 de 9 |
| Compras | CP-20 y CP-21 | 1 de 2 |
| Valores límite | CP-22 y CP-23 | 0 de 2 |
| Consultas SQL | CP-24 a CP-26 | 3 de 3 |
| Celular | CP-27 | 1 de 1 |

## Pruebas manuales asistidas en la app real

Ejecutadas en Google Chrome sobre Windows, con guardado permanente.

| ID | Prueba | Resultado obtenido | Estado | Captura |
|---|---|---|---|---|
| V-01 | Los datos siguen tras abrir otra pestaña y recargar | Se conservan | Cumple | 01 |
| V-02 | Rechazar número de operación repetido | «Ese número de operación ya se usó en otro pedido» | Cumple | 02 |
| V-03 | Cocina no ve un pedido sin pago confirmado | El pedido 7 no aparece hasta confirmar | Cumple | 03 |
| V-04 | Pedir 2 Lomo saltado, pagar, cocinar y entregar | S/ 68.00, entregado y pagado | Cumple | 04, 08 |
| V-05 | El pedido descuenta la receta | Lomo fino: 5260 a 4900 g | Cumple | 08 |
| V-06 | Recibir 8 kg de un envío de 5 kg | Aceptado sin aviso | **No cumple** | 05 a 07 |
| V-07 | Insumo con cantidad −3 y luego 2,5 | Rechaza el primero, guarda 2.5 kg | Cumple | 09 |
| V-08 | Conteo de Arroz en 18.5 kg | 19.04 a 18.5 kg, diferencia −540 g | Cumple | 10 |
| V-09 | Crear platillo con receta | Alcanza para 2 porciones | Cumple | 11 |

## Datos que quedaron en la app

Pedido 7 de «Prueba QA», insumo «Rocoto QA», platillo «Rocoto relleno QA», un conteo de Arroz y la compra de Pescado blanco recibida con 8 kg.

## No probado

Descarga del script SQL, instalación como app de escritorio, pagos reales, varios usuarios a la vez, carga y otros navegadores.
