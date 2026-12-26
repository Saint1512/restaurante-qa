/* Servidor completo en tu computadora, para pruebas: Postgres embebido en memoria y correos que no salen.
   Con PRUEBAS_PG=postgres://... usa un PostgreSQL instalado (¡borra sus tablas!).
   No se publica: los atajos /pruebas/* solo existen aquí. */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { PGlite } from '@electric-sql/pglite';
const require = createRequire(import.meta.url);
process.env.PRUEBAS_LOCALES = '1';
process.env.ADMIN_CORREO = 'duena@example.com';
const PG = process.env.PRUEBAS_PG; delete process.env.DATABASE_URL; if (PG) process.env.DATABASE_URL = PG;
const base = require('./servidor/base.js'), correo = require('./servidor/correo.js'), rutas = require('./servidor/rutas.js');

const buzon = {}; let db;
async function reiniciar() {
  for (const k in buzon) delete buzon[k];
  if (PG) {
    const { Client } = require('pg'); await db?.end(); db = new Client(PG); await db.connect();
    await db.query('DROP TABLE IF EXISTS documentos, version, sesiones, codigos, envios'); return base.usarConexion(null);
  }
  await db?.close(); db = new PGlite(); await db.waitReady;
  base.usarConexion({ tx: fn => db.transaction(t => fn(async (sql, p) => (await t.query(sql, p)).rows)) });
}
correo.usarCartero(async m => { if (m.para.startsWith('falla@')) throw new Error('rechazado'); buzon[m.para] = m; });
await reiniciar();

const ATAJOS = {
  '/pruebas/reiniciar': async () => { await reiniciar(); return {}; },
  '/pruebas/correo': async u => buzon[u.searchParams.get('para')] || {},
  '/pruebas/sql': async u => (await db.query(u.searchParams.get('q'))).rows,
};
// Las mismas cabeceras de seguridad que tendrá el sitio publicado
const CABECERAS = Object.fromEntries(JSON.parse(await readFile(new URL('./vercel.json', import.meta.url), 'utf8')).headers[0].headers.map(h => [h.key, h.value]));
const ESTATICOS = { '/': 'index.html', '/index.html': 'index.html', '/reglas.js': 'reglas.js' };
createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  try {
    if (ATAJOS[u.pathname]) return res.end(JSON.stringify(await ATAJOS[u.pathname](u)));
    const r = /^\/api\/(\w+)$/.exec(u.pathname)?.[1];
    if (r && Object.hasOwn(rutas, r)) return await rutas[r](req, res);
    const f = ESTATICOS[u.pathname]; if (!f) return res.writeHead(404).end();
    res.writeHead(200, { ...CABECERAS, 'content-type': (f.endsWith('.js') ? 'text/javascript' : 'text/html') + '; charset=utf-8' });
    res.end(await readFile(new URL('./app/' + f, import.meta.url)));
  } catch (e) { console.error(e); res.writeHead(500).end(); }
}).listen(4174, '127.0.0.1', () => console.log('http://127.0.0.1:4174'));
