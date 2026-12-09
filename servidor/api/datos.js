// GET                              → { docs: { clave: { datos, act } } }
// POST { docs: { clave: { datos, act } } } → guarda cada uno si es más nuevo que el de la nube; { guardados: [...], viejos: [...] }
import { sql, quien, cuerpo, responde } from './_base.js';

const CLAVES = ['datos', 'gym', 'pasos'];

export default async function handler(req, res) {
  try {
    const c = await quien(req); if (!c) return responde(res, 401, { error: 'Vuelve a entrar a tu cuenta.' });
    if (req.method === 'GET') {
      const filas = await sql`SELECT clave, datos, act FROM documentos WHERE cuenta = ${c.id}`;
      return responde(res, 200, { correo: c.correo, docs: Object.fromEntries(filas.map(f => [f.clave, { datos: f.datos, act: Number(f.act) }])) });
    }
    if (req.method !== 'POST') return responde(res, 405, { error: 'Método no permitido' });
    const b = await cuerpo(req), guardados = [], viejos = [];
    for (const [clave, d] of Object.entries(b.docs || {})) {
      if (!CLAVES.includes(clave) || !d || typeof d.datos !== 'object' || !Number.isFinite(d.act)) continue;
      const r = await sql`INSERT INTO documentos (cuenta, clave, datos, act) VALUES (${c.id}, ${clave}, ${JSON.stringify(d.datos)}::jsonb, ${d.act})
        ON CONFLICT (cuenta, clave) DO UPDATE SET datos = EXCLUDED.datos, act = EXCLUDED.act WHERE documentos.act < EXCLUDED.act RETURNING clave`;
      (r.length ? guardados : viejos).push(clave);
    }
    return responde(res, 200, { guardados, viejos });
  } catch (e) { console.error(e); return responde(res, 500, { error: 'El servidor tuvo un problema. Intenta otra vez.' }); }
}
