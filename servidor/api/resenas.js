// Reseñas de la app. GET ?foto=<id> → la imagen (el id no se puede adivinar).
// Todo lo demás es POST { a: acción, ... } con la ficha de la cuenta:
//   lista {orden, desde} · ver {id} · votantes {id, valor, desde} · perfil {id?} · nombre {nombre, bio, color}
//   vivo {ids, id?} → solo números, para refrescar cada 3 s (y los últimos votos de la reseña abierta)
//   elegir {id, opcion} → votar en una votación · notis {desde?} → avisos dentro de la app (con desde, solo cuántos)
//   avisos {desde?} → respuestas a lo mío después de esa (sin desde, solo por dónde va)
//   publicar {tipo, texto, foto?, mini?} · votar {id, valor, que?: 'respuesta'} · responder {id, padre?, texto} · borrar {que, id} · reportar {que, id}
import crypto from 'node:crypto';
import { sql, quien, cuerpo, responde } from './_base.js';
import { preparaResenas, recuenta, recuentaResp, mueve } from './_resenas.js';
import { opina, lazo, RAROS } from './_alma.js';
import { avisosGym } from './_amigos.js';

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
  creado: r.creado, leida: !!r.listo, voto: r.voto || 0, autor: persona(r.autor, r.nombre, r.color, r.bot), ...(r.opciones ? { votacion: { opciones: r.opciones.map(o => o.t), votos: r.opciones.map((_, i) => r.cuentas?.[i] || 0), mia: r.mia ?? null } } : {}), ...(r.tono && r.sobre_nombre ? { tono: r.tono, sobre: r.sobre_nombre } : {}) });

const cartas = (yo, donde, orden, salto = 0, n = PAG) => sql`SELECT r.*, p.nombre, p.color, p.bot, s.nombre AS sobre_nombre, v.valor AS voto,
    CASE WHEN r.opciones IS NOT NULL THEN (SELECT json_object_agg(opcion, n) FROM (SELECT opcion, count(*)::int AS n FROM elecciones e WHERE e.resena = r.id GROUP BY 1) q) END AS cuentas,
    (SELECT opcion FROM elecciones e WHERE e.resena = r.id AND e.perfil = ${yo}) AS mia,
    (SELECT count(*)::int FROM respuestas x WHERE x.resena = r.id AND NOT x.oculta) AS nresp
  FROM resenas r JOIN perfiles p ON p.id = r.autor LEFT JOIN perfiles s ON s.id = r.sobre LEFT JOIN votos v ON v.resena = r.id AND v.perfil = ${yo}
  WHERE NOT r.oculta AND ${donde} ORDER BY ${orden}, r.id DESC OFFSET ${salto} LIMIT ${n}`;

const hayResena = async id => { const [r] = id ? await sql`SELECT r.id, r.autor, p.bot FROM resenas r JOIN perfiles p ON p.id = r.autor WHERE r.id = ${id} AND NOT r.oculta` : []; if (!r) throw new Mal('Esa reseña ya no está.', 404); return r; };

// a los bots les importa que voten lo que escriben. antes → valor: cambiar de idea deshace lo anterior
async function sienteVoto(yo, bot, antes, valor) { if (valor !== antes) await mueve(yo.id, [{ de: bot, d: (valor - antes) * 2.5 }]); }

async function votarResp(yo, b) {
  const id = num(b.id), valor = [1, -1, 0].includes(b.valor) ? b.valor : 0;
  const [x] = id ? await sql`SELECT x.id, x.autor, p.bot, v.valor AS antes FROM respuestas x JOIN perfiles p ON p.id = x.autor JOIN resenas r ON r.id = x.resena LEFT JOIN votos_resp v ON v.respuesta = x.id AND v.perfil = ${yo.id} WHERE x.id = ${id} AND NOT x.oculta AND NOT r.oculta` : [];
  if (!x) throw new Mal('Esa respuesta ya no está.', 404);
  await sql`INSERT INTO votos_resp (respuesta, perfil, valor) VALUES (${id}, ${yo.id}, ${valor}) ON CONFLICT (respuesta, perfil) DO UPDATE SET valor = EXCLUDED.valor, creado = now()`;
  await recuentaResp(id);
  if (x.bot) await sienteVoto(yo, x.autor, x.antes || 0, valor);
  const [c] = await sql`SELECT arriba, abajo FROM respuestas WHERE id = ${id}`;
  return { ...c, voto: valor };
}

// ---------- lo que sienten los bots ----------
const porque = o => o.texto && o.voto ? { ref: String(o.ref), voto: o.voto, texto: o.texto.slice(0, 90) } : undefined;
const cuanto = new Map();   // el perfil abierto se refresca cada 3 s: se guarda 10 s para no contar mil bots cada vez
/** qué piensan los 1000 bots de una persona: cuántos en cada bando y los que más se hacen notar */
async function opinan(id) {
  const ya = cuanto.get(String(id)); if (ya && ya.hasta > Date.now()) return ya.r;
  const l = (await sql`SELECT p.id, p.nombre, p.color, p.rasgos, o.valor, o.act, o.voto, o.ref, r.texto FROM perfiles p LEFT JOIN opiniones o ON o.de = p.id AND o.hacia = ${id}
    LEFT JOIN resenas r ON r.id = o.ref AND NOT r.oculta WHERE p.bot`).map(p => { const op = opina(p.id, id, p.rasgos.animo, p.valor === null ? null : p); return { ...p, op, lazo: lazo(p.id, id, op) }; });
  const bandos = { fan: 0, agrado: 0, neutro: 0, desagrado: 0, hater: 0 };
  l.forEach(b => { bandos[b.lazo in bandos ? b.lazo : b.op > 0 ? 'fan' : 'hater']++; });
  l.sort((a, b) => b.op - a.op || a.id - b.id);
  const dest = [...new Set([...l.filter(b => RAROS.includes(b.lazo)), ...l.slice(0, 2), ...l.slice(-2).reverse()])].filter(b => Math.abs(b.op) >= 15).slice(0, 7);
  const r = { bandos, destacados: dest.map(b => ({ ...persona(b.id, b.nombre, b.color, true), lazo: b.lazo, op: b.op, porque: porque(b) })) };
  if (cuanto.size > 500) cuanto.clear();
  cuanto.set(String(id), { r, hasta: Date.now() + 10e3 }); return r;
}
/** qué siente un bot por la gente (primero yo) y con qué bots se lleva bien o mal */
async function siente(p, yo) {
  const l = (await sql`SELECT o.*, q.nombre, q.color, q.bot, r.texto FROM opiniones o JOIN perfiles q ON q.id = o.hacia LEFT JOIN resenas r ON r.id = o.ref AND NOT r.oculta WHERE o.de = ${p.id}`)
    .map(o => { const op = opina(p.id, o.hacia, o.bot ? 0 : p.rasgos.animo, o); return { ...persona(o.hacia, o.nombre, o.color, o.bot), lazo: lazo(p.id, o.hacia, op), op, porque: porque(o) }; });
  if (yo && !l.some(x => x.id === String(yo.id))) { const op = opina(p.id, yo.id, p.rasgos.animo); l.push({ ...persona(yo.id, yo.nombre, yo.color, false), lazo: lazo(p.id, yo.id, op), op }); }
  const fuerza = (a, b) => Math.abs(b.op) - Math.abs(a.op), soy = x => !!yo && x.id === String(yo.id);
  return { siente: l.filter(x => !x.bot).sort((a, b) => soy(b) - soy(a) || fuerza(a, b)).slice(0, 40), bots: l.filter(x => x.bot && Math.abs(x.op) >= 8).sort(fuerza).slice(0, 6) };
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
    const resp = await sql`SELECT x.id, x.padre, x.texto, x.creado, x.autor, x.arriba, x.abajo, x.tono, s.nombre AS sobre, v.valor AS voto, p.nombre, p.color, p.bot FROM respuestas x JOIN perfiles p ON p.id = x.autor LEFT JOIN perfiles s ON s.id = x.sobre
      LEFT JOIN votos_resp v ON v.respuesta = x.id AND v.perfil = ${yo?.id ?? null}
      WHERE x.resena = ${r.id} AND NOT x.oculta ORDER BY x.id LIMIT 300`;
    return { resena: carta(c), respuestas: resp.map(x => ({ id: String(x.id), padre: x.padre && String(x.padre), texto: x.texto, creado: x.creado, arriba: x.arriba, abajo: x.abajo, voto: x.voto || 0, autor: persona(x.autor, x.nombre, x.color, x.bot), ...(x.tono && x.sobre ? { tono: x.tono, sobre: x.sobre } : {}) })) };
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
    const [[dio], [recibio], [hizo], suyas, votadas, dijo, ...animos] = await Promise.all([
      sql`SELECT count(*) FILTER (WHERE valor = 1)::int AS arriba, count(*) FILTER (WHERE valor = -1)::int AS abajo, count(*) FILTER (WHERE valor = 0)::int AS nada
        FROM votos v JOIN resenas r ON r.id = v.resena WHERE v.perfil = ${p.id} AND NOT r.oculta`,
      sql`SELECT count(*) FILTER (WHERE v.valor = 1 AND q.bot)::int AS bots_arriba, count(*) FILTER (WHERE v.valor = -1 AND q.bot)::int AS bots_abajo,
          count(*) FILTER (WHERE v.valor = 1 AND NOT q.bot)::int AS gente_arriba, count(*) FILTER (WHERE v.valor = -1 AND NOT q.bot)::int AS gente_abajo
        FROM resenas r JOIN votos v ON v.resena = r.id JOIN perfiles q ON q.id = v.perfil WHERE r.autor = ${p.id} AND NOT r.oculta`,
      sql`SELECT (SELECT count(*)::int FROM resenas WHERE autor = ${p.id} AND NOT oculta) AS resenas, (SELECT count(*)::int FROM respuestas WHERE autor = ${p.id} AND NOT oculta) AS respuestas`,
      cartas(yo?.id ?? null, sql`r.autor = ${p.id}`, sql`r.id DESC`),
      sql`SELECT r.id, r.texto, v.valor FROM votos v JOIN resenas r ON r.id = v.resena WHERE v.perfil = ${p.id} AND v.valor <> 0 AND NOT r.oculta ORDER BY v.creado DESC, r.id DESC LIMIT 15`,
      sql`SELECT x.resena, x.texto, x.creado, x.arriba, x.abajo, a.nombre AS a_quien, a.id AS a_id FROM respuestas x JOIN resenas r ON r.id = x.resena LEFT JOIN respuestas y ON y.id = x.padre JOIN perfiles a ON a.id = coalesce(y.autor, r.autor)
        WHERE x.autor = ${p.id} AND NOT x.oculta AND NOT r.oculta ORDER BY x.id DESC LIMIT 20`, p.bot ? siente(p, yo) : opinan(p.id)]);
    return { perfil: { ...persona(p.id, p.nombre, p.color, p.bot), bio: p.bio, creado: p.creado, soyYo: !!yo && String(yo.id) === String(p.id), gustos: p.rasgos?.temas || [] },
      ...animos[0], dio, recibio, hizo, resenas: suyas.map(carta), dijo: dijo.map(x => ({ resena: String(x.resena), texto: x.texto.slice(0, 240), creado: x.creado, arriba: x.arriba, abajo: x.abajo, aQuien: x.a_quien, aMi: !!yo && String(x.a_id) === String(yo.id) })), votadas: votadas.map(v => ({ id: String(v.id), texto: v.texto.slice(0, 120), valor: v.valor })) };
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
    const [antes] = r.bot ? await sql`SELECT valor FROM votos WHERE resena = ${r.id} AND perfil = ${yo.id}` : [];
    // se puede votar lo propio; al quitarlo se borra, para que uno no salga entre los que la ignoraron
    if (!valor && String(r.autor) === String(yo.id)) await sql`DELETE FROM votos WHERE resena = ${r.id} AND perfil = ${yo.id}`;
    else await sql`INSERT INTO votos (resena, perfil, valor) VALUES (${r.id}, ${yo.id}, ${valor}) ON CONFLICT (resena, perfil) DO UPDATE SET valor = EXCLUDED.valor, creado = now()`;
    await recuenta(r.id);
    if (r.bot) await sienteVoto(yo, r.autor, antes?.valor || 0, valor);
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
  async elegir(yo, b) {
    const id = num(b.id), [r] = id ? await sql`SELECT jsonb_array_length(opciones) AS n FROM resenas WHERE id = ${id} AND NOT oculta AND opciones IS NOT NULL` : [];
    if (!r) throw new Mal('Esa votación ya no está.', 404);
    if (!Number.isInteger(b.opcion) || b.opcion < 0 || b.opcion >= r.n) throw new Mal('Escoge una opción.');
    await sql`INSERT INTO elecciones (resena, perfil, opcion) VALUES (${id}, ${yo.id}, ${b.opcion}) ON CONFLICT (resena, perfil) DO UPDATE SET opcion = EXCLUDED.opcion`;
    const [c] = await cartas(yo.id, sql`r.id = ${id}`, sql`r.id`, 0, 1);
    return { resena: carta(c) };
  },
  // avisos dentro de la app. Con "desde" solo dice cuántos hay nuevos
  async notis(yo, b, cuenta) {
    const d = b.desde && !isNaN(Date.parse(b.desde)) ? new Date(b.desde) : new Date(0), id = yo?.id ?? null;
    const amigos = async () => { try { return (await sql`SELECT p.id FROM amistades a JOIN perfiles p ON p.cuenta = a.para WHERE a.de = ${cuenta} AND a.ok`).map(x => String(x.id)); } catch (e) { if (e.code === '42P01') return []; throw e; } };   // nadie ha abierto Amigos todavía
    const suyos = await amigos(), quien = x => persona(x.autor, x.nombre, x.color, x.bot);
    const [gym, resp, pubs, suc] = await Promise.all([
      avisosGym(cuenta, d),
      id ? sql`SELECT x.resena, x.texto, x.creado, x.autor, p.nombre, p.color, p.bot, a.autor IS NOT DISTINCT FROM ${id}::bigint AS mia FROM respuestas x JOIN resenas r ON r.id = x.resena JOIN perfiles p ON p.id = x.autor LEFT JOIN respuestas a ON a.id = x.padre
        WHERE x.autor <> ${id} AND NOT x.oculta AND NOT r.oculta AND x.creado > ${d} AND (r.autor = ${id} OR a.autor = ${id}) ORDER BY x.id DESC LIMIT 40` : [],
      sql`SELECT r.id AS resena, r.texto, r.creado, r.autor, r.opciones IS NOT NULL AS votacion, r.sobre IS NOT DISTINCT FROM ${id}::bigint AS de_mi, p.nombre, p.color, p.bot FROM resenas r JOIN perfiles p ON p.id = r.autor
        WHERE NOT r.oculta AND r.autor IS DISTINCT FROM ${id}::bigint AND r.creado > ${d} AND ((r.sobre IS NOT NULL AND r.sobre = ${id}) OR r.opciones IS NOT NULL OR r.autor = ANY(${suyos}::bigint[])) ORDER BY r.id DESC LIMIT 30`,
      sql`SELECT s.id, s.tipo, s.datos, s.creado, s.bot AS autor, p.nombre, p.color, p.bot FROM sucesos s LEFT JOIN perfiles p ON p.id = s.bot WHERE (s.para = ${id} OR s.para IS NULL) AND s.creado > ${d} ORDER BY s.id DESC LIMIT 30`]);
    if (b.desde) return { nuevas: gym.length + resp.length + pubs.length + suc.length };
    const l = [...gym, ...resp.map(x => ({ que: x.mia ? 'comentario' : 'resena', resena: String(x.resena), quien: quien(x), texto: x.texto.slice(0, 160), creado: x.creado })),
      ...pubs.map(x => ({ que: x.votacion ? 'votacion' : x.de_mi ? 'sobre_mi' : 'amigo', resena: String(x.resena), quien: quien(x), texto: x.texto.slice(0, 160), creado: x.creado })),
      ...suc.map(x => x.tipo === 'lazo' ? { que: 'lazo', lazo: x.datos.lazo, quien: quien(x), creado: x.creado } : { que: 'ambiente', estado: x.datos.estado, texto: x.datos.texto, sobre: x.datos.sobre, creado: x.creado })];
    return { ahora: new Date(), ambiente: l.find(x => x.que === 'ambiente') || null, notis: l.sort((a, c) => new Date(c.creado) - new Date(a.creado)).slice(0, 60) };
  },
  async borrar(yo, b) {
    const id = num(b.id); if (!id) throw new Mal('No existe.', 404);
    if (b.que === 'respuesta') await sql`DELETE FROM respuestas WHERE id = ${id} AND autor = ${yo.id}`;
    else await sql`DELETE FROM resenas WHERE id = ${id} AND autor = ${yo.id}`;
    return { ok: true };
  },
  // con 3 reportes de personas distintas deja de verse; si un bot habla de mí, basta con el mío
  async reportar(yo, b) {
    const id = num(b.id), que = b.que === 'respuesta' ? 'respuesta' : 'resena'; if (!id) throw new Mal('No existe.', 404);
    await sql`INSERT INTO reportes (que, id, perfil) VALUES (${que}, ${id}, ${yo.id}) ON CONFLICT DO NOTHING`;
    const [{ n }] = await sql`SELECT count(*)::int AS n FROM reportes WHERE que = ${que} AND id = ${id}`;
    const [mio] = await (que === 'resena' ? sql`SELECT 1 FROM resenas r JOIN perfiles p ON p.id = r.autor WHERE r.id = ${id} AND p.bot AND r.sobre = ${yo.id}` : sql`SELECT 1 FROM respuestas r JOIN perfiles p ON p.id = r.autor WHERE r.id = ${id} AND p.bot AND r.sobre = ${yo.id}`);
    if (n >= REPORTES || mio) await (que === 'resena' ? sql`UPDATE resenas SET oculta = true WHERE id = ${id}` : sql`UPDATE respuestas SET oculta = true WHERE id = ${id}`);
    return { ok: true, quitada: !!mio };
  },
};
const LIBRES = ['notis', 'lista', 'ver', 'vivo', 'avisos', 'votantes', 'perfil', 'nombre'];   // las demás piden haber elegido nombre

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
