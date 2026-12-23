/* 本機預覽用的靜態檔伺服器：node serve.mjs */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const root = new URL('./', import.meta.url);
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
};

createServer(async (req, res) => {
  const path = decodeURIComponent(req.url.split('?')[0]);
  const name = path === '/' ? 'index.html' : path.replace(/^\//, '');
  if (name.includes('..')) { res.writeHead(400).end('bad request'); return; }
  const ext = name.slice(name.lastIndexOf('.'));
  try {
    const body = await readFile(new URL(name, root));
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
}).listen(8777, () => console.log('http://localhost:8777'));
