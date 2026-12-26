# Sistema de restaurante: pruebas QA

Pruebas automatizadas con Playwright y TypeScript para una app de restaurante con cuatro perfiles: administrador, proveedor, cocinero y cliente. Cada prueba comprueba la pantalla y, cuando corresponde, también los datos con SQL.

## Ejecutar

Requisito: Node.js 20 o superior.

En Windows, doble clic en `ejecutar-pruebas.bat`. La primera vez descarga las dependencias y el navegador. O bien, desde una terminal:

```bash
npm install
npx playwright install chromium
npm test              # todas las pruebas
npm run test:ver      # con el navegador a la vista
npm run reporte       # último reporte HTML
npm run servidor      # app completa con servidor en http://127.0.0.1:4174
```

## Estructura

| Carpeta | Contenido |
|---|---|
| `app/` | La aplicación: `index.html` y `reglas.js`, las reglas que comparten navegador y servidor |
| `api/`, `servidor/` | Servidor para Vercel: ingreso, permisos, lectura y escritura en Postgres |
| `tests/` | Casos CP-01 a CP-81, agrupados por módulo |
| `paginas/` | Acciones reutilizables de la app (Page Object) |
| `utilidades/` | Preparación de datos y consultas SQL |
| `base/` | Base SQLite de ejemplo, script y consultas |
| `evidencias/` | Capturas de la ejecución manual en Chrome |

## Demostración y servidor

| | Demostración (GitHub Pages) | Con servidor (Vercel configurado) |
|---|---|---|
| Datos | En el navegador de cada visitante | En Postgres, compartidos entre equipos |
| Código de ingreso | Simulado, en pantalla | Llega por correo |
| Permisos | En el navegador | Los valida el servidor en cada cambio |
| Tarjeta | Simulada | No disponible |

Para encenderlo, sigue [CONFIGURAR-SERVIDOR.md](CONFIGURAR-SERVIDOR.md). El servidor recalcula precios, descuentos y stock, atiende las escrituras de a una y envía a cada persona solo los datos de su trabajo. Los mensajes privados no los lee ni el superusuario desde la app; quien administra la base sí podría verlos.

`npm run servidor` usa un Postgres embebido y no envía correos: los códigos se consultan en `/pruebas/correo?para=tu@correo`. El correo del superusuario local es `duena@example.com`.

## Cuentas y permisos

| Rol | Cómo se crea | Acceso inicial |
|---|---|---|
| Cliente | Se registra con correo o WhatsApp | Carta, pedidos y vales |
| Cocinero | Se registra, pero un administrador debe aprobarlo; si lo deniega, la cuenta queda rechazada | Cocina, inventario, mermas, propuestas de receta y consultas a proveedores |
| Proveedor | Se registra con RUC, razón social, nombre comercial y categorías de productos | Sus solicitudes, alertas y consultas de stock |
| Administrador | Lo crea el superusuario | Gestión; no puede crear otros administradores salvo permiso expreso |
| Superusuario | Primera cuenta del sistema | Todo |

Se ingresa con un código de 6 dígitos, sin contraseña. **En la demostración los códigos son simulados y aparecen en pantalla.** Con servidor llegan por correo. El RUC se valida por formato y dígito verificador, sin consultar a SUNAT.

## Recetas, proveedores y chat

1. El cocinero propone una receta con los insumos del almacén. Si falta alguno, lo agrega con su categoría.
2. Cada insumo que falta se consulta automáticamente a los proveedores de esa categoría, que responden si lo tienen y a qué precio.
3. El administrador registra el insumo desde la respuesta y la receta se completa sola.
4. El administrador aprueba o deniega la receta. Solo las aprobadas llegan a la carta; una denegada se puede corregir y reenviar.

Los proveedores reciben además alertas cuando un insumo de sus categorías baja del mínimo. El chat es de a dos, entre cocineros, proveedores y administradores; dos proveedores no pueden escribirse. Las alertas y mensajes se ven dentro de la app: no se envían por correo ni WhatsApp.

## Publicación

- **GitHub Pages:** en cada cambio a `main`, GitHub Actions ejecuta las pruebas y, solo si todas pasan, publica la app y el reporte en `/reporte/`. Se activa en Settings, Pages, Source: GitHub Actions.
- **Vercel:** al importar el repositorio, `vercel.json` ya indica que se publica la carpeta `app`.

## Alcance

- Cada prueba parte de datos de ejemplo limpios y no toca la app publicada.
- Las pruebas del servidor (CP-65 a CP-81) usan varios navegadores a la vez y también llaman directo a la API para intentar saltarse los permisos.
- La versión privada, con base de datos, se verificó a mano en Chrome (ver `REPORTE-PRUEBAS.md`).
- La pasarela de tarjeta es simulada. No se mueve dinero.
- No se cubre: carga, entrega real de correos ni navegadores distintos de Chromium.

## Defectos encontrados

Las pruebas detectaron cinco defectos (DEF-01 a DEF-05), ya corregidos. CP-21, CP-22, CP-23, CP-28 y CP-29 quedan como regresión. El detalle y el retest están en `REPORTE-PRUEBAS.md`.
