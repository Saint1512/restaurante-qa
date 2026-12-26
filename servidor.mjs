// Sirve la copia local de la app. Solo escucha en esta computadora.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
createServer(async (req, res) => {
  if (req.url !== '/' && req.url !== '/index.html') return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(await readFile(new URL('./app/index.html', import.meta.url)));
}).listen(4173, '127.0.0.1');
