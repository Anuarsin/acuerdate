// POST {accion: 'crear' | 'entrar', correo, clave}  → { token, correo }
// POST {accion: 'salirTodo' | 'borrar', clave} con la ficha → cierra la sesión en todos los celulares / borra la cuenta y sus datos
import { sql, prepara, hashClave, nuevaSal, iguales, ficha, quien, cuerpo, responde } from './_base.js';

const correoOk = c => /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(c) && c.length <= 120;

export default async function handler(req, res) {
  if (req.method !== 'POST') return responde(res, 405, { error: 'Método no permitido' });
  try {
    await prepara();
    const b = await cuerpo(req), accion = String(b.accion || ''), clave = String(b.clave || '');
    if (accion === 'salirTodo' || accion === 'borrar') {
      const c = await quien(req); if (!c) return responde(res, 401, { error: 'Vuelve a entrar a tu cuenta.' });
      const [u] = await sql`SELECT * FROM cuentas WHERE id = ${c.id}`;
      if (!iguales(hashClave(clave, u.sal), u.hash)) return responde(res, 401, { error: 'La clave no es correcta.' });
      if (accion === 'borrar') await sql`DELETE FROM cuentas WHERE id = ${c.id}`;
      else await sql`UPDATE cuentas SET sesion = sesion + 1 WHERE id = ${c.id}`;
      return responde(res, 200, { ok: true });
    }
    const correo = String(b.correo || '').trim().toLowerCase();
    if (!correoOk(correo)) return responde(res, 400, { error: 'Escribe un correo válido.' });
    if (accion === 'crear') {
      if (clave.length < 6) return responde(res, 400, { error: 'La clave necesita al menos 6 caracteres.' });
      const sal = nuevaSal();
      const [c] = await sql`INSERT INTO cuentas (correo, sal, hash) VALUES (${correo}, ${sal}, ${hashClave(clave, sal)})
        ON CONFLICT (correo) DO NOTHING RETURNING id, sesion`;
      if (!c) return responde(res, 409, { error: 'Ese correo ya tiene cuenta. Toca "Ya tengo cuenta".' });
      return responde(res, 200, { token: ficha(c), correo });
    }
    if (accion === 'entrar') {
      const [i] = await sql`SELECT n, desde FROM intentos WHERE correo = ${correo}`;
      if (i && i.n >= 8 && Date.now() - new Date(i.desde).getTime() < 15 * 60000)
        return responde(res, 429, { error: 'Demasiados intentos. Espera 15 minutos.' });
      const [u] = await sql`SELECT * FROM cuentas WHERE correo = ${correo}`;
      if (!u || !iguales(hashClave(clave, u.sal), u.hash)) {
        await sql`INSERT INTO intentos (correo, n, desde) VALUES (${correo}, 1, now())
          ON CONFLICT (correo) DO UPDATE SET n = CASE WHEN now() - intentos.desde > interval '15 minutes' THEN 1 ELSE intentos.n + 1 END,
            desde = CASE WHEN now() - intentos.desde > interval '15 minutes' THEN now() ELSE intentos.desde END`;
        return responde(res, 401, { error: 'Correo o clave incorrectos.' });
      }
      await sql`DELETE FROM intentos WHERE correo = ${correo}`;
      return responde(res, 200, { token: ficha(u), correo });
    }
    return responde(res, 400, { error: 'Acción desconocida' });
  } catch (e) { console.error(e); return responde(res, 500, { error: 'El servidor tuvo un problema. Intenta otra vez.' }); }
}
