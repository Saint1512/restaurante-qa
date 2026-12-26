const crypto = require('node:crypto');
const crearReglas = require('../app/reglas.js');
const base = require('./base.js'), vista = require('./vista.js'), politicas = require('./politicas.js'), correo = require('./correo.js');

const ZONA = 'America/Lima', DIAS = 7, COOKIE = 'sesion';
const adminCorreo = () => String(process.env.ADMIN_CORREO || '').trim().toLowerCase();
const activo = () => !!((process.env.DATABASE_URL || process.env.PRUEBAS_LOCALES) && adminCorreo() && correo.lista());
const sha = t => crypto.createHash('sha256').update(t).digest('hex');
// Los códigos se guardan firmados con un secreto que no está en la base
const firma = (contacto, codigo) => crypto.createHmac('sha256', process.env.DATABASE_URL || 'pruebas').update(contacto + ':' + codigo).digest('hex');
const mal = (m, estado = 400) => Object.assign(new Error(m), { publico: true, estado });

function galleta(req) { return /(?:^|;\s*)sesion=([\w-]{20,})/.exec(req.headers.cookie || '')?.[1]; }
function poner(req, res, valor, seg) {
  const local = /^(127\.0\.0\.1|localhost)(:|$)/.test(req.headers.host || '');
  res.setHeader('Set-Cookie', `${COOKIE}=${valor}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seg}${local ? '' : '; Secure'}`);
}
async function quien(q, req) {
  const g = galleta(req); if (!g) return null;
  return (await q('SELECT usuario FROM sesiones WHERE clave = $1 AND vence > now()', [sha(g)]))[0]?.usuario || null;
}
/** Contexto de una petición: datos, reglas y la persona, si su cuenta sigue activa. */
function contexto(D, uid) {
  const d = uid && D.usuarios[uid], u = d && d.estado === 'activo' ? { id: uid, ...d } : null;
  return { u, R: crearReglas(D, () => u, ZONA) };
}
async function respuesta(q, D, uid, v) {
  const { u, R } = contexto(D, uid);
  return { v: v ?? await base.version(q), yo: u?.id || null, hay: Object.keys(D.usuarios).length > 0, datos: vista(D, R, u) };
}
async function cuerpo(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  let t = typeof req.body === 'string' ? req.body : '';
  if (!t) for await (const x of req) { t += x; if (t.length > 2e5) throw mal('La petición es demasiado grande.', 413); }
  try { return JSON.parse(t || '{}'); } catch { throw mal('La petición no es válida.'); }
}

function ruta(metodo, fn) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const envia = (estado, x) => { res.statusCode = estado; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(x)); };
    try {
      if (req.method !== metodo) throw mal('Método no permitido.', 405);
      if (metodo === 'POST') { // solo desde la propia página
        const o = req.headers.origin; let h = ''; try { h = new URL(o).host; } catch {}
        if (h !== (req.headers['x-forwarded-host'] || req.headers.host)) throw mal('Origen no permitido.', 403);
        if (!/^application\/json/.test(req.headers['content-type'] || '')) throw mal('La petición no es válida.');
      }
      envia(200, await fn(req, res, metodo === 'POST' ? await cuerpo(req) : null));
    } catch (e) {
      if (e?.val || e?.publico) return envia(e.estado || 400, { error: e.message });
      console.error(e); envia(500, { error: 'El servidor no respondió. Intenta de nuevo.' });
    }
  };
}
const encendido = () => { if (!activo()) throw mal('El servidor no está configurado.', 404); };

const estado = ruta('GET', async () => ({ servidor: activo() }));

const datos = ruta('GET', async req => {
  encendido(); const v = Number(new URL(req.url, 'http://x').searchParams.get('v'));
  return base.tx(async q => {
    // La versión se lee antes que los datos: si alguien escribe en medio, la próxima consulta lo trae
    const uid = await quien(q, req), actual = await base.version(q);
    if (v && v === actual) return { v, yo: uid, igual: true };
    return respuesta(q, await base.cargar(q), uid, actual);
  });
});

const escribir = ruta('POST', async (req, res, c) => {
  encendido(); const ops = c.ops;
  if (!Array.isArray(ops) || !ops.length || ops.length > 80) throw mal('La petición no es válida.');
  return base.tx(async q => {
    await base.turno(q); // de a una: nadie vende dos veces el mismo insumo
    const uid = await quien(q, req), D = await base.cargar(q), cambios = [];
    for (const o of ops) {
      const { u, R } = contexto(D, uid);
      if (!u) throw mal('Tu sesión terminó. Ingresa de nuevo.', 401);
      if (o?.op === 'borrarTodo') { if (!u.super) throw mal('No tienes permiso para esa acción.', 403); await q('DELETE FROM documentos'); await q('DELETE FROM sesiones'); await q('UPDATE version SET v = v + 1'); poner(req, res, '', 0); return respuesta(q, await base.cargar(q), null); }
      for (const x of politicas(D, R, u, Date.now()).aplicar(o || {})) { if (x.doc) D[x.col][x.id] = x.doc; else delete D[x.col][x.id]; cambios.push(x); }
    }
    await base.guardar(q, cambios);
    return respuesta(q, D, uid);
  });
});

const codigo = ruta('POST', async (req, res, c) => {
  encendido();
  const ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
  const r = await base.tx(async q => {
    await base.turno(q);
    const D = await base.cargar(q), { R } = contexto(D, null), para = String(c.para), contacto = R.contacto('correo', c.contacto);
    let datos = null;
    if (para === 'super') {
      if (Object.keys(D.usuarios).length) throw mal('Ya existe un superusuario.');
      if (contacto !== adminCorreo()) throw mal('Ese correo no está autorizado para crear al superusuario.', 403);
      datos = { rol: 'admin', nombre: R.req(c.datos?.nombre, 'Escribe el nombre.').slice(0, 40), canal: 'correo', contacto, super: true };
    } else if (para === 'registro') {
      if (!Object.keys(D.usuarios).length) throw mal('El restaurante todavía no abre sus registros.');
      datos = politicas(D, R, null, Date.now()).cuentaNueva({ ...c.datos, contacto }, false);
    } else if (para === 'ingresar') { if (!R.L('usuarios').some(u => u.contacto === contacto)) throw mal('No hay una cuenta con ese correo. Puedes crearla.'); }
    else throw mal('La petición no es válida.');
    const a = (await q('SELECT extract(epoch FROM now() - enviado)::float AS s FROM codigos WHERE contacto = $1', [contacto]))[0];
    if (a && a.s < 30) throw mal(`Espera ${Math.ceil(30 - a.s)} segundos para pedir otro código.`, 429);
    await q("DELETE FROM envios WHERE cuando < now() - interval '1 hour'");
    for (const [origen, tope] of [['c:' + contacto, 6], ['i:' + sha(ip), 20], ['todos', 90]]) {
      if (Number((await q('SELECT count(*) AS n FROM envios WHERE origen = $1', [origen]))[0].n) >= tope) throw mal('Se pidieron demasiados códigos. Intenta dentro de una hora.', 429);
      await q('INSERT INTO envios (origen) VALUES ($1)', [origen]);
    }
    const n = String(crypto.randomInt(1e6)).padStart(6, '0');
    await q(`INSERT INTO codigos (contacto, clave, vence, intentos, enviado, para, datos) VALUES ($1, $2, now() + interval '5 minutes', 5, now(), $3, $4::jsonb)
      ON CONFLICT (contacto) DO UPDATE SET clave = EXCLUDED.clave, vence = EXCLUDED.vence, intentos = 5, enviado = now(), para = EXCLUDED.para, datos = EXCLUDED.datos`, [contacto, firma(contacto, n), para, datos && JSON.stringify(datos)]);
    return { contacto, n, nombre: R.cfg().nombre };
  });
  try { await correo.enviarCodigo(r.contacto, r.n, r.nombre); } catch (e) {
    console.error('No se pudo enviar el correo:', e.message);
    await base.tx(q => q('DELETE FROM codigos WHERE contacto = $1', [r.contacto]));
    throw mal('No se pudo enviar el correo. Intenta de nuevo en un momento.', 502);
  }
  return { enviado: r.contacto };
});

const verificar = ruta('POST', async (req, res, c) => {
  encendido(); const contacto = String(c.contacto || '').trim().toLowerCase(), dado = String(c.codigo || '').trim();
  // El intento se descuenta en su propia transacción, para que un error posterior no lo devuelva
  const f = await base.tx(async q => (await q('UPDATE codigos SET intentos = intentos - 1 WHERE contacto = $1 AND vence > now() AND intentos > 0 RETURNING clave, intentos, para, datos', [contacto]))[0]);
  if (!f) throw mal('El código venció o superaste los 5 intentos. Pide uno nuevo.');
  if (!crypto.timingSafeEqual(Buffer.from(f.clave), Buffer.from(firma(contacto, dado)))) throw mal(f.intentos ? `Código incorrecto. Te ${f.intentos === 1 ? 'queda 1 intento' : `quedan ${f.intentos} intentos`}.` : 'Superaste los 5 intentos. Pide un código nuevo.');
  return base.tx(async q => {
    await base.turno(q);
    if (!(await q('DELETE FROM codigos WHERE contacto = $1 AND clave = $2 RETURNING 1 AS x', [contacto, f.clave])).length) throw mal('Ese código ya se usó.');
    const D = await base.cargar(q), { R } = contexto(D, null);
    let id = Object.keys(D.usuarios).find(k => D.usuarios[k].contacto === contacto);
    if (f.para !== 'ingresar') {
      let doc;
      if (f.para === 'super') { if (Object.keys(D.usuarios).length) throw mal('Ya existe un superusuario.'); doc = { ...f.datos, estado: 'activo', ts: Date.now() }; }
      else { const v = politicas(D, R, null, Date.now()).cuentaNueva(f.datos, false); doc = { ...v, super: false, estado: v.rol === 'cocinero' ? 'pendiente' : 'activo', ts: Date.now() }; }
      id = crypto.randomBytes(9).toString('base64url').replace(/^[^A-Za-z0-9]/, 'x'); D.usuarios[id] = doc; await base.guardar(q, [{ col: 'usuarios', id, doc }]);
    }
    const u = D.usuarios[id]; if (!u) throw mal('No hay una cuenta con ese correo.');
    const no = { pendiente: ['Tu cuenta espera aprobación', 'Un administrador debe aprobarla. Cuando lo haga, ingresa con este mismo contacto.'], rechazado: ['Tu cuenta fue rechazada', 'Motivo: ' + u.motivo], suspendido: ['Tu cuenta está suspendida', 'Motivo: ' + u.motivo] }[u.estado];
    if (no) return { aviso: no };
    const s = crypto.randomBytes(32).toString('base64url');
    await q('DELETE FROM sesiones WHERE vence < now()');
    await q(`INSERT INTO sesiones (clave, usuario, vence) VALUES ($1, $2, now() + interval '${DIAS} days')`, [sha(s), id]);
    poner(req, res, s, DIAS * 86400);
    return respuesta(q, D, id);
  });
});

const salir = ruta('POST', async (req, res) => {
  encendido(); const g = galleta(req); poner(req, res, '', 0);
  return base.tx(async q => { if (g) await q('DELETE FROM sesiones WHERE clave = $1', [sha(g)]); const v = await base.version(q); return respuesta(q, await base.cargar(q), null, v); });
});

module.exports = { estado, datos, escribir, codigo, verificar, salir };
