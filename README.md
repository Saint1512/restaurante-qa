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
```

## Estructura

| Carpeta | Contenido |
|---|---|
| `app/` | Copia local de la aplicación que se prueba |
| `tests/` | Casos CP-01 a CP-52, agrupados por módulo |
| `paginas/` | Acciones reutilizables de la app (Page Object) |
| `utilidades/` | Preparación de datos y consultas SQL |
| `base/` | Base SQLite de ejemplo, script y consultas |
| `evidencias/` | Capturas de la ejecución manual en Chrome |

## Cuentas y permisos

| Rol | Cómo se crea | Acceso inicial |
|---|---|---|
| Cliente | Se registra con correo o WhatsApp | Carta, pedidos y vales |
| Cocinero | Se registra, pero un administrador debe aprobarlo; si lo deniega, la cuenta queda rechazada | Cocina, recetas, inventario y mermas |
| Proveedor | Se registra con RUC, razón social y nombre comercial | Solo sus solicitudes de compra |
| Administrador | Lo crea el superusuario | Gestión; no puede crear otros administradores salvo permiso expreso |
| Superusuario | Primera cuenta del sistema | Todo |

Se ingresa con un código de 6 dígitos, sin contraseña. **Los códigos son simulados: aparecen en pantalla y no se envía ningún correo ni WhatsApp.** El RUC se valida por formato y dígito verificador, sin consultar a SUNAT.

## Publicación

- **GitHub Pages:** en cada cambio a `main`, GitHub Actions ejecuta las pruebas y, solo si todas pasan, publica la app y el reporte en `/reporte/`. Se activa en Settings, Pages, Source: GitHub Actions.
- **Vercel:** al importar el repositorio, `vercel.json` ya indica que se publica la carpeta `app`.

## Alcance

- Cada prueba parte de datos de ejemplo limpios y no toca la app publicada.
- El sitio público guarda los datos solo en el navegador de cada visitante: no hay servidor ni datos compartidos.
- La versión privada, con base de datos, se verificó a mano en Chrome (ver `REPORTE-PRUEBAS.md`).
- La pasarela de tarjeta es simulada. No se mueve dinero.
- No se cubre: carga, seguridad de accesos (los permisos se aplican en el navegador, no en un servidor) ni navegadores distintos de Chromium.

## Defectos encontrados

Las pruebas detectaron cinco defectos (DEF-01 a DEF-05), ya corregidos. CP-21, CP-22, CP-23, CP-28 y CP-29 quedan como regresión. El detalle y el retest están en `REPORTE-PRUEBAS.md`.
