/* Acceso a Postgres. Cada registro es un documento JSONB; las escrituras van de a una, en transacción. */
const ESQUEMA = `
CREATE TABLE IF NOT EXISTS documentos (col text NOT NULL, id text NOT NULL, datos jsonb NOT NULL, cambiado timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (col, id));
CREATE TABLE IF NOT EXISTS version (uno boolean PRIMARY KEY DEFAULT true CHECK (uno), v bigint NOT NULL);
INSERT INTO version (v) VALUES (1) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS sesiones (clave text PRIMARY KEY, usuario text NOT NULL, vence timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS codigos (contacto text PRIMARY KEY, clave text NOT NULL, vence timestamptz NOT NULL, intentos int NOT NULL, enviado timestamptz NOT NULL, para text NOT NULL, datos jsonb);
CREATE TABLE IF NOT EXISTS envios (origen text NOT NULL, cuando timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS envios_origen ON envios (origen, cuando);
`;
const COLS = ['insumos', 'platillos', 'pedidos', 'conteos', 'ajustes', 'compras', 'config', 'usuarios', 'vales', 'consultas', 'mensajes', 'leidos'];

let conexion = null, lista = null;

/** Las pruebas entregan aquí un Postgres embebido; en producción se usa DATABASE_URL. */
function usarConexion(c) { conexion = c; lista = null; }

function conectar() {
  if (conexion) return conexion;
  const { Pool } = require('pg');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 3, idleTimeoutMillis: 10000 });
  pool.on('error', e => console.error('Conexión inactiva perdida:', e.message));
  return conexion = {
    crear: sql => pool.query(sql),
    async tx(fn) {
      const c = await pool.connect();
      try {
        await c.query('BEGIN');
        const r = await fn(async (sql, p) => (await c.query(sql, p)).rows);
        await c.query('COMMIT');
        return r;
      } catch (e) {
        await c.query('ROLLBACK').catch(() => {});
        throw e;
      } finally { c.release(); }
    },
  };
}

async function tx(fn) {
  const c = conectar();
  lista ??= c.tx(async q => { // un solo creador a la vez
    await q('SELECT pg_advisory_xact_lock(7001)');
    for (const s of ESQUEMA.split(';\n').filter(x => x.trim())) await q(s);
  }).catch(e => { lista = null; throw e; });
  await lista;
  return c.tx(fn);
}

// Sin prototipo: un id como «constructor» no encuentra nada heredado
const vacio = () => Object.fromEntries(COLS.map(c => [c, Object.create(null)]));
async function cargar(q) {
  const D = vacio();
  for (const f of await q('SELECT col, id, datos FROM documentos')) if (D[f.col]) D[f.col][f.id] = f.datos;
  return D;
}
const version = async q => Number((await q('SELECT v FROM version'))[0].v);
async function guardar(q, cambios) {
  for (const { col, id, doc } of cambios)
    if (doc) await q('INSERT INTO documentos (col, id, datos) VALUES ($1, $2, $3::jsonb) ON CONFLICT (col, id) DO UPDATE SET datos = EXCLUDED.datos, cambiado = now()', [col, id, JSON.stringify(doc)]);
    else await q('DELETE FROM documentos WHERE col = $1 AND id = $2', [col, id]);
  await q('UPDATE version SET v = v + 1');
}
const turno = q => q('SELECT pg_advisory_xact_lock(7002)');

module.exports = { COLS, tx, cargar, guardar, version, turno, usarConexion };
