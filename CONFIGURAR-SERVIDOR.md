# Encender el servidor en Vercel

Mientras falte un dato de esta lista, el sitio funciona como demostración. Nada se rompe si lo haces por partes.

1. **Base de datos.** En Vercel, abre el proyecto `restaurante-qa`, pestaña Storage, y crea una base **Neon** (Postgres) con el plan gratuito. Región recomendada: Washington, D.C. (US East), junto a las funciones. Conéctala al proyecto: Vercel agrega `DATABASE_URL`.
2. **Correo que envía los códigos.** Con Gmail: activa la verificación en dos pasos y crea una contraseña de aplicación en <https://myaccount.google.com/apppasswords>. Conviene una cuenta de Gmail solo para esto.
3. **Variables.** En Settings, Environment Variables, agrega para Production:

| Variable | Valor |
|---|---|
| `ADMIN_CORREO` | Tu correo. Es el único que puede crear al superusuario |
| `SMTP_USUARIO` | La cuenta de Gmail que envía |
| `SMTP_CLAVE` | La contraseña de aplicación, marcada como Sensitive |

4. **Volver a publicar.** Deployments, menú del último despliegue, Redeploy.
5. Entra al sitio, pulsa **Crear superusuario** y usa el correo de `ADMIN_CORREO`.

No escribas estas claves en el código, en GitHub ni en un chat.

Con otro proveedor de correo, agrega `SMTP_SERVIDOR`, `SMTP_PUERTO` y `SMTP_REMITENTE`.

## Límites

- El plan Hobby de Vercel es para uso personal, no comercial. Para operar un restaurante real hace falta un plan de pago.
- Las pantallas se actualizan cada 4 segundos, o cada 30 si nadie las usa. No hay notificaciones con la página cerrada.
- Se envían como máximo 90 códigos por hora en total, 6 por correo y 20 por conexión.
- No hay envío por WhatsApp ni cobro con tarjeta. Yape y Plin se verifican a mano.
