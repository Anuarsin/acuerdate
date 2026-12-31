// Reseñas de la app. GET ?foto=<id> → la imagen (el id no se puede adivinar).
// Todo lo demás es POST { a: acción, ... } con la ficha de la cuenta:
//   lista {orden, desde} · ver {id} · votantes {id, valor, desde} · perfil {id?} · nombre {nombre, bio, color}
//   vivo {ids, id?} → solo números, para refrescar cada 3 s (y los últimos votos de la reseña abierta)
//   avisos {desde?} → respuestas a lo mío después de esa (sin desde, solo por dónde va)
//   publicar {tipo, texto, foto?, mini?} · votar {id, valor, que?: 'respuesta'} · responder {id, padre?, texto} · borrar {que, id} · reportar {que, id}
import crypto from 'node:crypto';
import { sql, quien, cuerpo, responde } from './_base.js';
import { preparaResenas, recuenta, recuentaResp } from './_resenas.js';

const TIPOS = ['idea', 'queja', 'elogio'], PAG = 20, PAGV = 60, REPORTES = 3;
const num = x => /^\d{1,15}$/.test(String(x ?? '')) ? String(x) : null;
const limpio = (t, n) => String(t ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, n);
const desde = x => Math.min(Math.max(parseInt(x, 10) || 0, 0), 100000);
class Mal extends Error { constructor(t, codigo = 400) { super(t); this.codigo = codigo; } }

function jpeg(b64, max) {
  const b = Buffer.from(String(b64 || ''), 'base64');
  if (b.length < 100 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) throw new Mal('Esa imagen no se pudo leer.');
  if (b.length > max) throw new Mal('La imagen pesa demasiado.');
  return b;
}
const persona = (id, nombre, color, bot) => ({ id: String(id), nombre, color, bot });
const carta = r => ({ id: String(r.id), tipo: r.tipo, texto: r.texto, foto: r.foto, arriba: r.arriba, abajo: r.abajo, vistas: r.vistas, respuestas: r.nresp,
  creado: r.creado, leida: !!r.listo, voto: r.voto || 0, autor: persona(r.autor, r.nombre, r.color, false) });

const cartas = (yo, donde, orden, salto = 0, n = PAG) => sql`SELECT r.*, p.nombre, p.color, v.valor AS voto,
    (SELECT count(*)::int FROM respuestas x WHERE x.resena = r.id AND NOT x.oculta) AS nresp
  FROM resenas r JOIN perfiles p ON p.id = r.autor LEFT JOIN votos v ON v.resena = r.id AND v.perfil = ${yo}
  WHERE NOT r.oculta AND ${donde} ORDER BY ${orden}, r.id DESC OFFSET ${salto} LIMIT ${n}`;

const hayResena = async id => { const [r] = id ? await sql`SELECT id, autor FROM resenas WHERE id = ${id} AND NOT oculta` : []; if (!r) throw new Mal('Esa reseña ya no está.', 404); return r; };

async function votarResp(yo, b) {
  const id = num(b.id), valor = [1, -1, 0].includes(b.valor) ? b.valor : 0;
  const [x] = id ? await sql`SELECT x.id, x.autor FROM respuestas x JOIN resenas r ON r.id = x.resena WHERE x.id = ${id} AND NOT x.oculta AND NOT r.oculta` : [];
  if (!x) throw new Mal('Esa respuesta ya no está.', 404);
  await sql`INSERT INTO votos_resp (respuesta, perfil, valor) VALUES (${id}, ${yo.id}, ${valor}) ON CONFLICT (respuesta, perfil) DO UPDATE SET valor = EXCLUDED.valor, creado = now()`;
  await recuentaResp(id);
  const [c] = await sql`SELECT arriba, abajo FROM respuestas WHERE id = ${id}`;
  return { ...c, voto: valor };
}

const ACCIONES = {
  async lista(yo, b) {
    const orden = b.orden === 'top' ? sql`(r.arriba - r.abajo) DESC` : b.orden === 'debate' ? sql`(least(r.arriba, r.abajo) + 5 * (SELECT count(*) FROM respuestas x WHERE x.resena = r.id AND NOT x.oculta)) DESC` : sql`r.id DESC`;
    const l = await cartas(yo?.id ?? null, b.orden === 'mias' ? sql`r.autor = ${yo?.id ?? null}` : sql`true`, orden, desde(b.desde), PAG + 1);
    return { yo: yo && persona(yo.id, yo.nombre, yo.color, false), sugerido: yo ? undefined : b._alias, resenas: l.slice(0, PAG).map(carta), mas: l.length > PAG };
  },
  async ver(yo, b) {
    const r = await hayResena(num(b.id));
    if (yo && String(r.autor) !== String(yo.id)) {
      const n = await sql`INSERT INTO votos (resena, perfil, valor) VALUES (${r.id}, ${yo.id}, 0) ON CONFLICT DO NOTHING RETURNING 1`;
      if (n.length) await recuenta(r.id);
    }
    const [c] = await cartas(yo?.id ?? null, sql`r.id = ${r.id}`, sql`r.id`, 0, 1);
    const resp = await sql`SELECT x.id, x.padre, x.texto, x.creado, x.autor, x.arriba, x.abajo, v.valor AS voto, p.nombre, p.color FROM respuestas x JOIN perfiles p ON p.id = x.autor
      LEFT JOIN votos_resp v ON v.respuesta = x.id AND v.perfil = ${yo?.id ?? null}
      WHERE x.resena = ${r.id} AND NOT x.oculta ORDER BY x.id LIMIT 300`;
    return { resena: carta(c), respuestas: resp.map(x => ({ id: String(x.id), padre: x.padre && String(x.padre), texto: x.texto, creado: x.creado, arriba: x.arriba, abajo: x.abajo, voto: x.voto || 0, autor: persona(x.autor, x.nombre, x.color, false) })) };
  },
  async vivo(yo, b) {
    const ids = (Array.isArray(b.ids) ? b.ids : []).map(num).filter(Boolean).slice(0, 40), id = num(b.id);
    const l = ids.length ? await sql`SELECT r.id, r.arriba, r.abajo, r.vistas, r.listo IS NOT NULL AS leida,
        (SELECT count(*)::int FROM respuestas x WHERE x.resena = r.id AND NOT x.oculta) AS respuestas FROM resenas r WHERE r.id = ANY(${ids}::bigint[]) AND NOT r.oculta` : [];
    const u = id && l.some(r => String(r.id) === id) ? await sql`SELECT p.id, p.nombre, p.color, p.bot, v.valor FROM votos v JOIN perfiles p ON p.id = v.perfil
      WHERE v.resena = ${id} AND v.valor <> 0 ORDER BY v.creado DESC, p.id DESC LIMIT 5` : [];
    const resp = id && l.some(r => String(r.id) === id) ? await sql`SELECT id, arriba, abajo FROM respuestas WHERE resena = ${id} AND NOT oculta ORDER BY id LIMIT 300` : [];
    return { resenas: l.map(r => ({ ...r, id: String(r.id) })), respuestas: resp.map(x => ({ ...x, id: String(x.id) })), ultimos: u.map(p => ({ ...persona(p.id, p.nombre, p.color, p.bot), valor: p.valor })) };
  },
  async avisos(yo, b) {
    const d = num(b.desde), [{ ultima }] = await sql`SELECT coalesce(max(id), 0)::text AS ultima FROM respuestas`;
    const l = yo && d ? await sql`SELECT x.resena, x.texto, p.nombre, a.autor IS NOT DISTINCT FROM ${yo.id}::bigint AS mia
      FROM respuestas x JOIN resenas r ON r.id = x.resena JOIN perfiles p ON p.id = x.autor LEFT JOIN respuestas a ON a.id = x.padre
      WHERE x.id > ${d} AND x.id <= ${ultima} AND x.autor <> ${yo.id} AND NOT x.oculta AND NOT r.oculta AND (r.autor = ${yo.id} OR a.autor = ${yo.id}) ORDER BY x.id DESC LIMIT 20` : [];
    return { ultima, nuevas: l.reverse().map(x => ({ resena: String(x.resena), nombre: x.nombre, texto: x.texto.slice(0, 200), mia: x.mia })) };
  },
  async votantes(yo, b) {
    const r = await hayResena(num(b.id)), valor = [1, -1, 0].includes(b.valor) ? b.valor : 1;
    const l = await sql`SELECT p.id, p.nombre, p.color, p.bot, p.bio FROM votos v JOIN perfiles p ON p.id = v.perfil
      WHERE v.resena = ${r.id} AND v.valor = ${valor} ORDER BY p.bot, v.creado DESC, md5(p.id::text) OFFSET ${desde(b.desde)} LIMIT ${PAGV + 1}`;
    return { gente: l.slice(0, PAGV).map(p => ({ ...persona(p.id, p.nombre, p.color, p.bot), bio: p.bio })), mas: l.length > PAGV };
  },
  async perfil(yo, b) {
    const id = b.id ? num(b.id) : yo?.id;
    const [p] = id ? await sql`SELECT * FROM perfiles WHERE id = ${id}` : [];
    if (!p) throw new Mal('Ese perfil ya no está.', 404);
    const [[dio], [recibio], [hizo], suyas, votadas] = await Promise.all([
      sql`SELECT count(*) FILTER (WHERE valor = 1)::int AS arriba, count(*) FILTER (WHERE valor = -1)::int AS abajo, count(*) FILTER (WHERE valor = 0)::int AS nada
        FROM votos v JOIN resenas r ON r.id = v.resena WHERE v.perfil = ${p.id} AND NOT r.oculta`,
      sql`SELECT count(*) FILTER (WHERE v.valor = 1 AND q.bot)::int AS bots_arriba, count(*) FILTER (WHERE v.valor = -1 AND q.bot)::int AS bots_abajo,
          count(*) FILTER (WHERE v.valor = 1 AND NOT q.bot)::int AS gente_arriba, count(*) FILTER (WHERE v.valor = -1 AND NOT q.bot)::int AS gente_abajo
        FROM resenas r JOIN votos v ON v.resena = r.id JOIN perfiles q ON q.id = v.perfil WHERE r.autor = ${p.id} AND NOT r.oculta`,
      sql`SELECT (SELECT count(*)::int FROM resenas WHERE autor = ${p.id} AND NOT oculta) AS resenas, (SELECT count(*)::int FROM respuestas WHERE autor = ${p.id} AND NOT oculta) AS respuestas`,
      p.bot ? [] : cartas(yo?.id ?? null, sql`r.autor = ${p.id}`, sql`r.id DESC`),
      sql`SELECT r.id, r.texto, v.valor FROM votos v JOIN resenas r ON r.id = v.resena WHERE v.perfil = ${p.id} AND v.valor <> 0 AND NOT r.oculta ORDER BY v.creado DESC, r.id DESC LIMIT 15`]);
    return { perfil: { ...persona(p.id, p.nombre, p.color, p.bot), bio: p.bio, creado: p.creado, soyYo: !!yo && String(yo.id) === String(p.id), gustos: p.rasgos?.temas || [] },
      dio, recibio, hizo, resenas: suyas.map(carta), votadas: votadas.map(v => ({ id: String(v.id), texto: v.texto.slice(0, 120), valor: v.valor })) };
  },
  async nombre(yo, b, cuenta) {
    const nombre = limpio(b.nombre, 24).replace(/[<>\n]/g, ''), bio = limpio(b.bio, 140), color = Math.min(Math.max(parseInt(b.color, 10) || 0, 0), 7);
    if (nombre.length < 2) throw new Mal('El nombre necesita al menos 2 letras.');
    try {
      const [p] = await sql`INSERT INTO perfiles (cuenta, nombre, bio, color) VALUES (${cuenta}, ${nombre}, ${bio}, ${color})
        ON CONFLICT (cuenta) DO UPDATE SET nombre = EXCLUDED.nombre, bio = EXCLUDED.bio, color = EXCLUDED.color RETURNING *`;
      return { yo: persona(p.id, p.nombre, p.color, false) };
    } catch (e) { if (e.code === '23505') throw new Mal('Ese nombre ya lo usa alguien. Prueba con otro.', 409); throw e; }
  },
  async publicar(yo, b) {
    const texto = limpio(b.texto, 1000), tipo = TIPOS.includes(b.tipo) ? b.tipo : 'idea';
    if (texto.length < 4) throw new Mal('Escribe un poco más.');
    const [{ n }] = await sql`SELECT count(*)::int AS n FROM resenas WHERE autor = ${yo.id} AND creado > now() - interval '1 day'`;
    if (n >= 10) throw new Mal('Puedes publicar 10 reseñas al día. Sigue mañana.', 429);
    const foto = b.foto ? { id: crypto.randomUUID(), datos: jpeg(b.foto, 900e3), mini: jpeg(b.mini, 150e3) } : null;
    const id = await sql.begin(async t => {
      const [r] = await t`INSERT INTO resenas (autor, tipo, texto, foto) VALUES (${yo.id}, ${tipo}, ${texto}, ${foto?.id ?? null}) RETURNING id`;
      if (foto) await t`INSERT INTO fotos (id, resena, datos, mini) VALUES (${foto.id}, ${r.id}, ${foto.datos}, ${foto.mini})`;
      return r.id;
    });
    return { id: String(id) };
  },
  async votar(yo, b) {
    if (b.que === 'respuesta') return votarResp(yo, b);
    const r = await hayResena(num(b.id)), valor = [1, -1, 0].includes(b.valor) ? b.valor : 0;
    // se puede votar lo propio; al quitarlo se borra, para que uno no salga entre los que la ignoraron
    if (!valor && String(r.autor) === String(yo.id)) await sql`DELETE FROM votos WHERE resena = ${r.id} AND perfil = ${yo.id}`;
    else await sql`INSERT INTO votos (resena, perfil, valor) VALUES (${r.id}, ${yo.id}, ${valor}) ON CONFLICT (resena, perfil) DO UPDATE SET valor = EXCLUDED.valor, creado = now()`;
    await recuenta(r.id);
    const [c] = await sql`SELECT arriba, abajo, vistas FROM resenas WHERE id = ${r.id}`;
    return { ...c, voto: valor };
  },
  async responder(yo, b) {
    const r = await hayResena(num(b.id)), texto = limpio(b.texto, 500);
    if (!texto) throw new Mal('Escribe tu respuesta.');
    const [{ n }] = await sql`SELECT count(*)::int AS n FROM respuestas WHERE autor = ${yo.id} AND creado > now() - interval '1 hour'`;
    if (n >= 40) throw new Mal('Vas muy rápido. Espera un rato.', 429);
    const padre = num(b.padre);
    if (padre && !(await sql`SELECT 1 FROM respuestas WHERE id = ${padre} AND resena = ${r.id} AND NOT oculta`).length) throw new Mal('Ese comentario ya no está.', 404);
    await sql`INSERT INTO respuestas (resena, autor, padre, texto) VALUES (${r.id}, ${yo.id}, ${padre}, ${texto})`;
    return ACCIONES.ver(yo, b);
  },
  async borrar(yo, b) {
    const id = num(b.id); if (!id) throw new Mal('No existe.', 404);
    if (b.que === 'respuesta') await sql`DELETE FROM respuestas WHERE id = ${id} AND autor = ${yo.id}`;
    else await sql`DELETE FROM resenas WHERE id = ${id} AND autor = ${yo.id}`;
    return { ok: true };
  },
  // con 3 reportes de personas distintas deja de verse
  async reportar(yo, b) {
    const id = num(b.id), que = b.que === 'respuesta' ? 'respuesta' : 'resena'; if (!id) throw new Mal('No existe.', 404);
    await sql`INSERT INTO reportes (que, id, perfil) VALUES (${que}, ${id}, ${yo.id}) ON CONFLICT DO NOTHING`;
    const [{ n }] = await sql`SELECT count(*)::int AS n FROM reportes WHERE que = ${que} AND id = ${id}`;
    if (n >= REPORTES) await (que === 'resena' ? sql`UPDATE resenas SET oculta = true WHERE id = ${id}` : sql`UPDATE respuestas SET oculta = true WHERE id = ${id}`);
    return { ok: true };
  },
};
const LIBRES = ['lista', 'ver', 'vivo', 'avisos', 'votantes', 'perfil', 'nombre'];   // las demás piden haber elegido nombre

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const id = String(req.query.foto || '');
      if (!/^[0-9a-f-]{36}$/.test(id)) return responde(res, 404, { error: 'No existe' });
      await preparaResenas();
      const [f] = await sql`SELECT f.datos FROM fotos f JOIN resenas r ON r.id = f.resena WHERE f.id = ${id} AND NOT r.oculta`;
      if (!f) return responde(res, 404, { error: 'No existe' });
      res.setHeader('Content-Type', 'image/jpeg'); res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
      return res.end(f.datos);
    }
    if (req.method !== 'POST') return responde(res, 405, { error: 'Método no permitido' });
    const c = await quien(req); if (!c) return responde(res, 401, { error: 'Vuelve a entrar a tu cuenta.' });
    await preparaResenas();
    const b = await cuerpo(req), accion = Object.hasOwn(ACCIONES, b.a) ? ACCIONES[b.a] : null;
    if (!accion) return responde(res, 400, { error: 'Acción desconocida' });
    const [yo] = await sql`SELECT * FROM perfiles WHERE cuenta = ${c.id}`;
    if (!yo && !LIBRES.includes(b.a)) return responde(res, 409, { error: 'Primero elige tu nombre.' });
    if (!yo && b.a === 'lista') { try { b._alias = (await sql`SELECT alias FROM gym_pub WHERE cuenta = ${c.id}`)[0]?.alias; } catch { b._alias = undefined; } }
    return responde(res, 200, await accion(yo, b, c.id));
  } catch (e) {
    if (e instanceof Mal) return responde(res, e.codigo, { error: e.message });
    console.error(e); return responde(res, 500, { error: 'El servidor tuvo un problema. Intenta otra vez.' });
  }
}
