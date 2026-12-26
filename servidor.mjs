// Sirve la copia local de la app en modo demostración. Solo escucha en esta computadora.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
const TIPOS = { 'index.html': 'text/html', 'reglas.js': 'text/javascript' };
createServer(async (req, res) => {
  const archivo = new URL(req.url, 'http://x').pathname.slice(1) || 'index.html';
  if (!TIPOS[archivo]) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': TIPOS[archivo] + '; charset=utf-8' });
  res.end(await readFile(new URL('./app/' + archivo, import.meta.url)));
}).listen(4173, '127.0.0.1');
