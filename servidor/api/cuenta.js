// POST {accion: 'crear' | 'entrar', correo, clave, dispositivo, nombre, confianza} → { token, correo, dispositivo, rescate? }
// POST {accion: 'recuperar', correo, codigo, clave (nueva), dispositivo, nombre, confianza} → cambia la clave con el código de rescate
// Con la ficha:
// POST {accion: 'rescate', clave}  → código de rescate nuevo (el anterior deja de servir)
// POST {accion: 'salirTodo', clave} → cierra la sesión en todos los celulares
// POST {accion: 'borrar', clave}   → borra la cuenta y todo lo guardado
import { sql, prepara, hashClave, nuevaSal, iguales, ficha, abrirSesion, nuevoRescate, limpiaCodigo, quien, cuerpo, responde } from './_base.js';

const correoOk = c => /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(c) && c.length <= 120;

async function frenado(correo) {
  const [i] = await sql`SELECT n, desde FROM intentos WHERE correo = ${correo}`;
  return i && i.n >= 8 && Date.now() - new Date(i.desde).getTime() < 15 * 60000;
}
const fallo = correo => sql`INSERT INTO intentos (correo, n, desde) VALUES (${correo}, 1, now())
  ON CONFLICT (correo) DO UPDATE SET n = CASE WHEN now() - intentos.desde > interval '15 minutes' THEN 1 ELSE intentos.n + 1 END,
    desde = CASE WHEN now() - intentos.desde > interval '15 minutes' THEN now() ELSE intentos.desde END`;

export default async function handler(req, res) {
  if (req.method !== 'POST') return responde(res, 405, { error: 'Método no permitido' });
  try {
    await prepara();
    const b = await cuerpo(req), accion = String(b.accion || ''), clave = String(b.clave || '');

    if (['salirTodo', 'borrar', 'rescate'].includes(accion)) {
      const c = await quien(req); if (!c) return responde(res, 401, { error: 'Vuelve a entrar a tu cuenta.' });
      const [u] = await sql`SELECT * FROM cuentas WHERE id = ${c.id}`;
      if (!iguales(hashClave(clave, u.sal), u.hash)) return responde(res, 401, { error: 'La clave no es correcta.' });
      if (accion === 'borrar') { await sql`DELETE FROM cuentas WHERE id = ${c.id}`; return responde(res, 200, { ok: true }); }
      if (accion === 'salirTodo') { await sql`UPDATE cuentas SET sesion = sesion + 1 WHERE id = ${c.id}`; await sql`DELETE FROM dispositivos WHERE cuenta = ${c.id}`; return responde(res, 200, { ok: true }); }
      const r = nuevoRescate();
      await sql`UPDATE cuentas SET rsal = ${r.rsal}, rhash = ${r.rhash} WHERE id = ${c.id}`;
      return responde(res, 200, { rescate: r.codigo });
    }

    const correo = String(b.correo || '').trim().toLowerCase();
    if (!correoOk(correo)) return responde(res, 400, { error: 'Escribe un correo válido.' });

    if (accion === 'crear') {
      if (clave.length < 6) return responde(res, 400, { error: 'La clave necesita al menos 6 caracteres.' });
      const sal = nuevaSal(), r = nuevoRescate();
      const [c] = await sql`INSERT INTO cuentas (correo, sal, hash, rsal, rhash) VALUES (${correo}, ${sal}, ${hashClave(clave, sal)}, ${r.rsal}, ${r.rhash})
        ON CONFLICT (correo) DO NOTHING RETURNING id, sesion`;
      if (!c) return responde(res, 409, { error: 'Ese correo ya tiene cuenta. Toca "Ya tengo cuenta".' });
      return responde(res, 200, { ...(await abrirSesion(c, b)), correo, rescate: r.codigo });
    }

    if (accion === 'entrar' || accion === 'recuperar') {
      if (await frenado(correo)) return responde(res, 429, { error: 'Demasiados intentos. Espera 15 minutos.' });
      const [u] = await sql`SELECT * FROM cuentas WHERE correo = ${correo}`;
      if (accion === 'entrar') {
        if (!u || !iguales(hashClave(clave, u.sal), u.hash)) { await fallo(correo); return responde(res, 401, { error: 'Correo o clave incorrectos.' }); }
        await sql`DELETE FROM intentos WHERE correo = ${correo}`;
        return responde(res, 200, { ...(await abrirSesion(u, b)), correo });
      }
      // recuperar: el código de rescate vale una sola vez; se cambia la clave, se cierran las otras sesiones y se da un código nuevo
      const codigo = limpiaCodigo(b.codigo);
      if (!u || !u.rhash || !iguales(hashClave(codigo, u.rsal), u.rhash)) { await fallo(correo); return responde(res, 401, { error: 'Ese código de rescate no corresponde a este correo.' }); }
      if (clave.length < 6) return responde(res, 400, { error: 'La clave nueva necesita al menos 6 caracteres.' });
      const sal = nuevaSal(), r = nuevoRescate();
      const [c] = await sql`UPDATE cuentas SET sal = ${sal}, hash = ${hashClave(clave, sal)}, rsal = ${r.rsal}, rhash = ${r.rhash}, sesion = sesion + 1
        WHERE id = ${u.id} RETURNING id, sesion`;
      await sql`DELETE FROM dispositivos WHERE cuenta = ${u.id}`;
      await sql`DELETE FROM intentos WHERE correo = ${correo}`;
      return responde(res, 200, { ...(await abrirSesion(c, b)), correo, rescate: r.codigo });
    }
    return responde(res, 400, { error: 'Acción desconocida' });
  } catch (e) { console.error(e); return responde(res, 500, { error: 'El servidor tuvo un problema. Intenta otra vez.' }); }
}
