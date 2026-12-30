// Servidor propio (sin Vercel): sirve /api/<nombre> con los mismos archivos de api/ y la página de public/.
// Les da a los handlers lo que tenían en Vercel: req.query, req.body, res.status().json().
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const RUTAS = {
  cuenta: () => import('./api/cuenta.js'),
  datos: () => import('./api/datos.js'),
  dispositivos: () => import('./api/dispositivos.js'),
  resenas: () => import('./api/resenas.js'),
};
const MAX = 5 * 1024 * 1024; // tope del cuerpo de una petición

function prepara(res) {
  res.status = c => { res.statusCode = c; return res; };
  res.json = d => {
    if (!res.headersSent) res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(d));
    return res;
  };
}

async function leeCuerpo(req) {
  let n = 0; const partes = [];
  for await (const c of req) { n += c.length; if (n > MAX) throw Object.assign(new Error('grande'), { codigo: 413 }); partes.push(c); }
  const t = Buffer.concat(partes).toString('utf8');
  try { return JSON.parse(t || '{}'); } catch { return {}; }
}

http.createServer(async (req, res) => {
  prepara(res);
  const url = new URL(req.url, 'http://x');
  const m = url.pathname.match(/^\/api\/([a-z]+)\/?$/);
  try {
    if (m) {
      const ruta = RUTAS[m[1]];
      if (!ruta) return res.status(404).json({ error: 'No existe' });
      res.setHeader('Cache-Control', 'no-store');
      req.query = Object.fromEntries(url.searchParams);
      if (req.method === 'POST' || req.method === 'PUT') req.body = await leeCuerpo(req);
      const { default: handler } = await ruta();
      return await handler(req, res);
    }
    // temporal: actualizaciones de la app de prueba (las deja prueba.sh)
    const p = url.pathname.match(/^\/prueba\/([\w-]+(?:\/[\w-]+)*\.\w+)$/);
    if (p && (req.method === 'GET' || req.method === 'HEAD')) {
      const f = path.join(aqui, 'prueba', 'actual', p[1]), d = await stat(f).catch(() => null);
      if (!d || !d.isFile()) return res.status(404).json({ error: 'No existe' });
      res.setHeader('Content-Type', f.endsWith('.apk') ? 'application/vnd.android.package-archive' : 'application/octet-stream');
      res.setHeader('Content-Length', d.size); res.setHeader('Cache-Control', 'no-store');
      if (req.method === 'HEAD') return res.end();
      return createReadStream(f).on('error', () => res.destroy()).pipe(res);
    }
    if (url.pathname === '/' || url.pathname === '/index.html') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.end(await readFile(path.join(aqui, 'public', 'index.html')));
    }
    res.status(404).json({ error: 'No existe' });
  } catch (e) {
    if (!res.headersSent) res.status(e.codigo || 500).json({ error: e.codigo === 413 ? 'Demasiado grande' : 'Error del servidor' });
    if (!e.codigo) console.error(e);
  }
}).listen(Number(process.env.PORT) || 8100, () => console.log('Acuérdate API lista'));
