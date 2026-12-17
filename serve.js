import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const types = { html: 'text/html', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml' };
const port = Number(process.env.PORT || 4173);

createServer(async (req, res) => {
  const path = req.url.split('?')[0];
  const file = path === '/' ? 'index.html' : path.slice(1);
  if (/^(?:(?:index|lab)\.html|style\.css|assets\/[\w-]+\.svg|src\/[\w-]+\.js)$/.test(file)) {
    try {
      const data = await readFile(new URL(file, import.meta.url));
      res.writeHead(200, { 'Content-Type': types[file.split('.').at(-1)] + '; charset=utf-8' });
      res.end(data);
      return;
    } catch {}
  }
  res.writeHead(404).end();
}).listen(port, '127.0.0.1', () => console.log('Play at http://127.0.0.1:' + port));
