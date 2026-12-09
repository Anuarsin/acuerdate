// GET → { este, lista: [{ id, nombre, confianza, creado, ultimo }] }
// POST { accion: 'quitar', id } → ese celular queda fuera (tiene que volver a entrar)
// POST { accion: 'confianza', id, confianza } → recordar o no ese celular
import { sql, quien, cuerpo, responde, ficha } from './_base.js';

export default async function handler(req, res) {
  try {
    const c = await quien(req); if (!c) return responde(res, 401, { error: 'Vuelve a entrar a tu cuenta.' });
    if (req.method === 'GET') {
      const lista = await sql`SELECT id, nombre, confianza, creado, ultimo FROM dispositivos WHERE cuenta = ${c.id} ORDER BY ultimo DESC`;
      return responde(res, 200, { este: c.disp, lista });
    }
    if (req.method !== 'POST') return responde(res, 405, { error: 'Método no permitido' });
    const b = await cuerpo(req), id = String(b.id || '');
    if (b.accion === 'quitar') { await sql`DELETE FROM dispositivos WHERE cuenta = ${c.id} AND id = ${id}`; return responde(res, 200, { ok: true }); }
    if (b.accion === 'confianza') {
      const conf = !!b.confianza;
      await sql`UPDATE dispositivos SET confianza = ${conf} WHERE cuenta = ${c.id} AND id = ${id}`;
      // si es este mismo celular, se le da una ficha nueva acorde (con o sin vencimiento)
      return responde(res, 200, { ok: true, ...(id === c.disp ? { token: ficha(c, id, conf) } : {}) });
    }
    return responde(res, 400, { error: 'Acción desconocida' });
  } catch (e) { console.error(e); return responde(res, 500, { error: 'El servidor tuvo un problema. Intenta otra vez.' }); }
}
