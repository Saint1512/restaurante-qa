/* Envío de códigos por correo. Funciona con cualquier servidor SMTP (Gmail, Resend, Brevo...). */
let cartero = null;
const usarCartero = f => { cartero = f; };
const lista = () => !!cartero || !!(process.env.SMTP_USUARIO && process.env.SMTP_CLAVE);
async function enviarCodigo(para, codigo, nombre) {
  const m = { para, asunto: `${codigo} es tu código de ${nombre}`, texto: `Tu código para ingresar a ${nombre} es ${codigo}.\n\nVence en 5 minutos. Si no lo pediste, ignora este correo: nadie puede entrar sin el código.` };
  if (cartero) return cartero({ ...m, codigo });
  const puerto = Number(process.env.SMTP_PUERTO || 465);
  const t = require('nodemailer').createTransport({ host: process.env.SMTP_SERVIDOR || 'smtp.gmail.com', port: puerto, secure: puerto === 465, requireTLS: puerto !== 465, auth: { user: process.env.SMTP_USUARIO, pass: process.env.SMTP_CLAVE }, connectionTimeout: 8000, socketTimeout: 10000 });
  await t.sendMail({ from: { name: nombre, address: process.env.SMTP_REMITENTE || process.env.SMTP_USUARIO }, to: para, subject: m.asunto, text: m.texto });
}
module.exports = { enviarCodigo, usarCartero, lista };
