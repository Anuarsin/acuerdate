// Los bots que leen, votan, publican y responden en las reseñas. Proceso aparte de la API para que nunca la frene.
// La IA (Ollama, la del servidor) mira cada reseña UNA vez: sabe qué es la app, describe la foto y juzga el texto (api/_lector.js). Con eso cada bot decide solo (api/_bots.js),
// cambia lo que siente por quien escribió (api/_alma.js) y a algunos les toca hablar (api/_voz.js, la segunda y última cosa que hace la IA).
import http from 'node:http';
import { sql } from './api/_base.js';
import { preparaResenas, recuenta, recuentaResp, mueve } from './api/_resenas.js';
import { SISTEMA, FORMATO, juzga, pregunta, SISTEMA_RESP, FORMATO_RESP, juzgaResp, preguntaResp } from './api/_lector.js';
import { TOTAL, azar, bot, llegaron, vota, TOTAL_RESP, llegaronResp, votaResp } from './api/_bots.js';
import { opina, lazo, cambio, sortea, ganasDeHablar, rareza, delElenco, pesoDe, elige } from './api/_alma.js';
import { SISTEMA_VOZ, FORMATO_VOZ, pidePublicacion, pideRespuesta, temaLibre, limpiaVoz, seParece, FORMATO_VOTACION, pideVotacion, limpiaVotacion } from './api/_voz.js';

const IA = process.env.OLLAMA_URL || 'http://ollama:11434', CADA = Number(process.env.BOTS_CADA) || 3000;   // cada 3 s, igual que se refresca la pantalla: los votos entran de a uno o dos
const TEXTO = process.env.MODELO_TEXTO || 'qwen2.5:7b-instruct-q4_0', VISION = process.env.MODELO_VISION || 'qwen2.5vl:3b';

// con http y no con fetch: fetch corta a los 5 min sin respuesta, y una foto puede tardar más si la IA está ocupada
const ia = (ruta, datos, espera) => new Promise((ok, mal) => {
  const q = http.request(IA + ruta, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(espera) }, r => {
    let t = ''; r.setEncoding('utf8'); r.on('data', x => { t += x; }); r.on('error', mal);
    r.on('end', () => { if (r.statusCode !== 200) return mal(new Error('IA ' + r.statusCode)); try { ok(JSON.parse(t)); } catch (e) { mal(e); } });
  });
  q.on('error', mal); q.end(JSON.stringify({ stream: false, ...datos }));
});

async function crearBots() {
  const [{ n }] = await sql`SELECT count(*)::int AS n FROM perfiles WHERE bot`;
  if (n >= TOTAL) return;
  const filas = Array.from({ length: TOTAL }, (_, i) => ({ ...bot(i), bot: true }));
  await sql`INSERT INTO perfiles ${sql(filas.map(f => ({ ...f, rasgos: sql.json(f.rasgos) })), 'nombre', 'bio', 'color', 'rasgos', 'bot')} ON CONFLICT DO NOTHING`;
  console.log('Bots creados');
}

// si es una persona: cuánto va a pesar lo que escribió, según lo que ya venía diciendo
async function insiste(que, x) {
  if (x.autor_bot) return {};
  const l = await sql`SELECT texto, creado > now() - interval '1 day' AS hoy FROM (SELECT texto, creado FROM resenas WHERE autor = ${x.autor} AND NOT (${que === 'resena'} AND id >= ${x.id})
    UNION ALL SELECT texto, creado FROM respuestas WHERE autor = ${x.autor} AND NOT (${que === 'respuesta'} AND id >= ${x.id})) t ORDER BY creado DESC LIMIT 25`;
  const repite = l.some(y => seParece(y.texto, x.texto));
  return { repite, peso: +pesoDe(l.filter(y => y.hoy).length, repite).toFixed(3) };
}
async function leer(r) {
  await sql`UPDATE resenas SET intentos = intentos + 1 WHERE id = ${r.id}`;
  let desc = r.foto_desc;
  if (r.foto && desc === null) {
    const [f] = await sql`SELECT mini FROM fotos WHERE id = ${r.foto}`;
    try {
      const o = await ia('/api/generate', { model: VISION, prompt: 'Describe en español, en una o dos frases, qué se ve en esta imagen. Si es una pantalla de una app, di qué muestra y si se ve algún error.', images: [f.mini.toString('base64')], options: { num_predict: 90, temperature: .2 } }, 600000);
      desc = String(o.response || '').trim().slice(0, 500);
    } catch (e) { if (r.intentos < 2) throw e; desc = ''; }   // a la tercera sigue sin la foto
    await sql`UPDATE resenas SET foto_desc = ${desc} WHERE id = ${r.id}`;
  }
  let j;
  try {
    const o = await ia('/api/chat', { model: TEXTO, format: FORMATO, options: { temperature: 0, num_predict: 170 },
      messages: [{ role: 'system', content: SISTEMA }, { role: 'user', content: pregunta(r.texto, desc, r.sobre_nombre) }] }, 300000);
    j = juzga(o.message.content, r.sobre_nombre);
  } catch (e) {
    if (r.intentos < 5) throw e;
    j = { relacion: 'si', porque: '', temas: ['general'], tipo: { idea: 'agregar', queja: 'queja', elogio: 'elogio' }[r.tipo], trato: 'normal', hacia: 'nada', apoyo: 55 };   // la IA no responde: opinión neutra
  }
  Object.assign(j, await insiste('resena', r));
  await sql`UPDATE resenas SET juicio = ${sql.json(j)}, listo = now() WHERE id = ${r.id}`;
  console.log('Leída', String(r.id), j.relacion, j.tipo, j.trato, j.hacia, j.apoyo, j.porque);
  await comentan(r, j);
}

async function leerResp(x) {
  await sql`UPDATE respuestas SET intentos = intentos + 1 WHERE id = ${x.id}`;
  let j;
  try {
    const o = await ia('/api/chat', { model: TEXTO, format: FORMATO_RESP, options: { temperature: 0, num_predict: 140 },
      messages: [{ role: 'system', content: SISTEMA_RESP }, { role: 'user', content: preguntaResp(x.padre_texto || x.resena_texto, x.texto, x.sobre_nombre) }] }, 300000);
    j = juzgaResp(o.message.content, x.sobre_nombre);
  } catch (e) { if (x.intentos < 5) throw e; j = { postura: 'aparte', porque: '', trato: 'normal', hacia: 'nada', apoyo: 50 }; }
  Object.assign(j, await insiste('respuesta', x));
  await sql`UPDATE respuestas SET juicio = ${sql.json(j)}, listo = now() WHERE id = ${x.id}`;
  console.log('Respuesta leída', String(x.id), j.postura, j.trato, j.hacia, j.apoyo, j.porque);
  await contestan(x, j);
}

// votos: los bots que ya les tocaba llegar. Cada reseña la ven en otro orden y entran en un solo INSERT.
const hoy = () => new Date().toISOString().slice(0, 10);
const sienten = (p, r) => ({ autor: opina(p.id, r.autor, r.autor_bot ? 0 : p.rasgos.animo, p.a_valor === null ? null : { valor: p.a_valor, act: p.a_act }),
  sobre: r.sobre ? opina(p.id, r.sobre, p.rasgos.animo, p.s_valor === null ? null : { valor: p.s_valor, act: p.s_act }) : 0 });
/** mueve() y, si alguno de los que hablan pasó a ser fan, hater o algo raro, queda para los avisos */
async function cambian(quien, l, ref) {
  await mueve(quien, l, ref);
  const nota = [];
  for (const { p, d } of l) {
    if (!delElenco(p.id) && !rareza(p.id, quien)) continue;
    const previa = p.a_valor === null ? null : { valor: p.a_valor, act: p.a_act }, antes = lazo(p.id, quien, opina(p.id, quien, p.rasgos.animo, previa));
    const ahora = lazo(p.id, quien, opina(p.id, quien, p.rasgos.animo, { valor: (p.a_valor || 0) + d, act: new Date() }));
    if (ahora !== antes && ['fan', 'hater', 'enamorado', 'intenso', 'rebelde'].includes(ahora)) nota.push({ para: quien, tipo: 'lazo', bot: p.id, datos: sql.json({ lazo: ahora }) });
  }
  if (!nota.length) return;
  const [{ n }] = await sql`SELECT count(*)::int AS n FROM sucesos WHERE para = ${quien} AND creado > now() - interval '1 day'`;
  const caben = nota.slice(0, Math.max(0, 5 - n)); if (caben.length) await sql`INSERT INTO sucesos ${sql(caben)}`;
}
const TANDA = 250;   // tope por reseña en cada vuelta, por si el proceso estuvo apagado y se juntaron muchos
async function llegar(r) {
  const faltan = Math.min(llegaron(Date.now() - new Date(r.listo).getTime()) - r.bots, TANDA);
  if (faltan <= 0) return;
  const l = await sql`SELECT p.id, p.rasgos, a.valor AS a_valor, a.act AS a_act, s.valor AS s_valor, s.act AS s_act FROM perfiles p
    LEFT JOIN opiniones a ON a.de = p.id AND a.hacia = ${r.autor} LEFT JOIN opiniones s ON s.de = p.id AND s.hacia = ${r.sobre}
    WHERE p.bot AND p.id <> ${r.autor} AND NOT EXISTS (SELECT 1 FROM votos v WHERE v.resena = ${r.id} AND v.perfil = p.id)
    ORDER BY md5(p.id::text || ':' || ${String(r.id)}::text) LIMIT ${faltan}`;
  const c = { resena: String(r.id), dia: hoy(), largo: r.largo, foto: r.con_foto, arriba: r.arriba, abajo: r.abajo };
  const votos = l.map(p => ({ resena: r.id, perfil: p.id, valor: vota(p.rasgos, r.juicio, { ...c, bot: String(p.id), ...sienten(p, r) }) }));
  if (l.length) await sql`INSERT INTO votos ${sql(votos)} ON CONFLICT DO NOTHING`;
  if (r.opciones) {
    const e = l.filter(p => azar(`${p.id}:${r.id}:urna`) < (p.rasgos.mania === 'callado' ? .2 : p.rasgos.ganas + .1)).map(p => ({ resena: r.id, perfil: p.id, opcion: elige(p.id, String(r.id), r.opciones, sienten(p, r).sobre) }));
    if (e.length) await sql`INSERT INTO elecciones ${sql(e)} ON CONFLICT DO NOTHING`;
  }
  // y lo que leyeron les cambia la opinión de quien lo escribió
  if (!r.autor_bot) await cambian(r.autor, l.map((p, i) => ({ p, de: p.id, d: cambio(p.id, p.rasgos.mania, r.juicio.trato, votos[i].valor, { evento: r.id, peso: r.juicio.peso, valor: p.a_valor || 0, primera: p.a_valor === null }), voto: votos[i].valor })), r.id);
  await sql`UPDATE resenas SET bots = ${l.length < faltan ? TOTAL : r.bots + l.length} WHERE id = ${r.id}`;
  await recuenta(r.id);
}
// a una respuesta solo llegan bots que ya vieron la reseña; si faltan, espera a que la vean más
async function llegarResp(x) {
  const faltan = Math.min(llegaronResp(Date.now() - new Date(x.listo).getTime()) - x.bots, TANDA);
  if (faltan <= 0) return;
  const l = await sql`SELECT p.id, p.rasgos, CASE WHEN ${x.padre}::bigint IS NULL THEN v.valor ELSE coalesce(w.valor, 0) END AS previo, a.valor AS a_valor, a.act AS a_act, s.valor AS s_valor, s.act AS s_act
    FROM votos v JOIN perfiles p ON p.id = v.perfil LEFT JOIN votos_resp w ON w.respuesta = ${x.padre} AND w.perfil = p.id
    LEFT JOIN opiniones a ON a.de = p.id AND a.hacia = ${x.autor} LEFT JOIN opiniones s ON s.de = p.id AND s.hacia = ${x.sobre}
    WHERE v.resena = ${x.resena} AND p.bot AND p.id <> ${x.autor}
    AND NOT EXISTS (SELECT 1 FROM votos_resp w WHERE w.respuesta = ${x.id} AND w.perfil = p.id) ORDER BY md5(p.id::text || ':r' || ${String(x.id)}::text) LIMIT ${faltan}`;
  if (!l.length) return;
  const c = { respuesta: String(x.id), dia: hoy(), arriba: x.arriba, abajo: x.abajo };
  const votos = l.map(p => ({ respuesta: x.id, perfil: p.id, valor: votaResp(p.rasgos, x.juicio, { ...c, bot: String(p.id), previo: p.previo, ...sienten(p, x) }) }));
  await sql`INSERT INTO votos_resp ${sql(votos)} ON CONFLICT DO NOTHING`;
  if (!x.autor_bot) await mueve(x.autor, l.map((p, i) => ({ de: p.id, d: cambio(p.id, p.rasgos.mania, x.juicio.trato, votos[i].valor, { evento: 'r' + x.id, peso: x.juicio.peso, valor: p.a_valor || 0, primera: p.a_valor === null }) * .5 })));
  await sql`UPDATE respuestas SET bots = bots + ${l.length} WHERE id = ${x.id}`;
  await recuentaResp(x.id);
}
async function votar() {
  // solo las que todavía esperan bots: las viejas no cuestan nada
  const activas = await sql`SELECT r.id, r.listo, r.juicio, r.bots, r.arriba, r.abajo, length(r.texto) AS largo, r.foto IS NOT NULL AS con_foto, r.autor, r.sobre, r.opciones, p.bot AS autor_bot
    FROM resenas r JOIN perfiles p ON p.id = r.autor WHERE r.listo IS NOT NULL AND r.bots < ${TOTAL} AND NOT r.oculta`;
  for (const r of activas) try { await llegar(r); } catch (e) { console.error('votos', String(r.id), e.message); }
  const resp = await sql`SELECT x.id, x.resena, x.padre, x.listo, x.juicio, x.bots, x.arriba, x.abajo, x.autor, x.sobre, p.bot AS autor_bot FROM respuestas x JOIN resenas r ON r.id = x.resena JOIN perfiles p ON p.id = x.autor
    WHERE x.listo IS NOT NULL AND x.bots < ${TOTAL_RESP} AND NOT x.oculta AND NOT r.oculta`;
  for (const x of resp) try { await llegarResp(x); } catch (e) { console.error('votos respuesta', String(x.id), e.message); }
}
// lectura: de a una, porque la IA es compartida. Primero lo que escribió la gente
async function leerUna() {
  const [nueva] = await sql`SELECT r.id, r.tipo, r.texto, r.foto, r.foto_desc, r.intentos, r.autor, r.sobre, p.bot AS autor_bot, s.nombre AS sobre_nombre FROM resenas r JOIN perfiles p ON p.id = r.autor LEFT JOIN perfiles s ON s.id = r.sobre
    WHERE r.listo IS NULL AND NOT r.oculta ORDER BY p.bot, r.intentos, r.id LIMIT 1`;
  if (nueva && !nueva.autor_bot) return await leer(nueva), true;
  const [x] = await sql`SELECT x.id, x.texto, x.intentos, x.resena, x.padre, x.autor, x.sobre, p.bot AS autor_bot, s.nombre AS sobre_nombre, r.texto AS resena_texto, r.autor AS r_autor, ra.bot AS r_bot, y.texto AS padre_texto, y.autor AS y_autor, ya.bot AS y_bot
    FROM respuestas x JOIN perfiles p ON p.id = x.autor LEFT JOIN perfiles s ON s.id = x.sobre JOIN resenas r ON r.id = x.resena JOIN perfiles ra ON ra.id = r.autor LEFT JOIN respuestas y ON y.id = x.padre LEFT JOIN perfiles ya ON ya.id = y.autor
    WHERE x.listo IS NULL AND NOT x.oculta AND NOT r.oculta ORDER BY p.bot, x.intentos, x.id LIMIT 1`;
  if (x && (!nueva || !x.autor_bot)) return await leerResp(x), true;
  if (nueva) return await leer(nueva), true;
  return false;
}

// ---------- hablar ----------
const ZONA = process.env.ZONA || 'America/Bogota';
const AL_DIA = 45, POR_HILO = 10, MIN = 6e4;   // respuestas de bots al día en toda la app, y seguidas en una reseña sin que escriba una persona
const azarEntre = (a, b) => a + Math.random() * (b - a);
const largo = (a, b) => a * (b / a) ** Math.random();   // minutos: casi siempre pronto, a veces mucho después
function hora(t = Date.now()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(t).map(x => [x.type, x.value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, h: +p.hour + p.minute / 60 };
}
// de 11 de la noche a 7 los bots no hablan entre ellos: queda para la mañana. A quien les escribió le contestan a cualquier hora
function deDia(t) { const { h } = hora(t); return h >= 7 && h < 23 ? t : t + ((h >= 23 ? 31 - h : 7 - h) * 60 + azarEntre(0, 90)) * MIN; }
const planea = (bot, resena, padre, sobre, min, directo = false) => { const t = Date.now() + min * MIN;
  return sql`INSERT INTO planes (bot, resena, padre, sobre, directo, cuando) VALUES (${bot}, ${resena}, ${padre}, ${sobre}, ${directo}, ${new Date(directo ? t : deDia(t))})`; };

/** todos los bots con lo que sienten por esa persona */
async function publico(sobre) {
  const l = await sql`SELECT p.id, p.nombre, p.bio, p.rasgos, o.valor, o.act FROM perfiles p LEFT JOIN opiniones o ON o.de = p.id AND o.hacia = ${sobre} WHERE p.bot`;
  return l.map(p => { const op = sobre ? opina(p.id, sobre, p.rasgos.animo, p.valor === null ? null : p) : 0; return { ...p, id: String(p.id), op, lazo: lazo(p.id, sobre, op) }; });
}
// alguien publicó: unos cuantos comentan, los más metidos primero
async function comentan(r, j) {
  const sobre = r.autor_bot ? r.sobre : r.autor, n = j.tipo === 'spam' ? 1 : r.autor_bot ? 1 + Math.floor(Math.random() * 3) : 2 + Math.floor(Math.random() * 3);
  const l = (await publico(sobre)).filter(b => b.id !== String(r.autor));
  let min = r.autor_bot ? azarEntre(5, 40) : azarEntre(1, 6);
  for (const b of sortea(l, x => ganasDeHablar(x, j.temas), n)) {
    await planea(b.id, r.id, null, sobre, min);
    if (b.lazo === 'intenso') for (let i = 1, k = 1 + Math.floor(Math.random() * 2); i <= k; i++) await planea(b.id, r.id, null, sobre, min + i * azarEntre(1.5, 4));   // este no se aguanta
    min += largo(6, 150);
  }
}
// alguien respondió: contesta el bot al que le hablaron y a veces se mete otro
async function contestan(x, j) {
  const aQuien = x.padre ? x.y_autor : x.r_autor, aBot = x.padre ? x.y_bot : x.r_bot;
  if (!x.autor_bot) {
    if (aBot) {
      const [{ rasgos, valor }] = await sql`SELECT p.rasgos, o.valor FROM perfiles p LEFT JOIN opiniones o ON o.de = p.id AND o.hacia = ${x.autor} WHERE p.id = ${aQuien}`;   // que le hablen a uno pesa mucho más que leer algo
      await mueve(x.autor, [{ de: aQuien, d: cambio(aQuien, rasgos.mania, j.trato, { apoya: 1, contradice: -1 }[j.postura] || 0, { evento: 'a' + x.id, peso: j.peso, valor: valor || 0, primera: valor === null }) * 2 }]);
      if (Math.random() < .92) await planea(aQuien, x.resena, x.id, x.autor, azarEntre(.5, 4), true);
    }
    if (Math.random() < (aBot ? .4 : .7)) {
      const l = (await publico(x.autor)).filter(b => b.id !== String(aQuien));
      const [b] = sortea(l, y => ganasDeHablar(y), 1); await planea(b.id, x.resena, x.id, x.autor, largo(3, 90));
    }
    return;
  }
  // entre bots: se hacen amigos o enemigos, y la pelea se va apagando sola
  if (aBot && String(aQuien) !== String(x.autor)) { const d = { apoya: 14, contradice: -14 }[j.postura] || 0; if (d) { await mueve(x.autor, [{ de: aQuien, d }]); await mueve(aQuien, [{ de: x.autor, d }]); } }
  const [{ n }] = await sql`SELECT count(*)::int AS n FROM respuestas x JOIN perfiles p ON p.id = x.autor WHERE x.resena = ${x.resena} AND p.bot AND x.creado > now() - interval '12 hours'`;
  if (!x.sobre || Math.random() > .6 * .86 ** n) return;
  if (aBot && String(aQuien) !== String(x.autor) && Math.random() < .55) return planea(aQuien, x.resena, x.id, x.sobre, largo(3, 60));
  const l = (await publico(x.sobre)).filter(b => b.id !== String(x.autor)), mio = { favor: 1, contra: -1 }[j.hacia] || 0;
  const [b] = sortea(l, y => ganasDeHablar(y) * (mio * y.op < 0 ? 2.5 : 1), 1);   // más fácil que salte alguien del otro bando
  await planea(b.id, x.resena, x.id, x.sobre, largo(4, 90));
}

async function dice(pide, bot, max, previos, votacion) {
  const o = await ia('/api/chat', { model: TEXTO, format: votacion ? FORMATO_VOTACION : FORMATO_VOZ, options: { temperature: .85, top_p: .92, repeat_penalty: 1.08, num_predict: votacion ? 190 : 130 }, messages: [{ role: 'system', content: SISTEMA_VOZ }, { role: 'user', content: pide }] }, 300000);
  return votacion ? limpiaVotacion(o.message.content, bot, previos) : limpiaVoz(o.message.content, bot, max, previos);
}
async function quienHabla(id, sobre) {
  const [p] = await sql`SELECT p.id, p.nombre, p.bio, p.rasgos, o.valor, o.act, o.voto, r.texto FROM perfiles p LEFT JOIN opiniones o ON o.de = p.id AND o.hacia = ${sobre} LEFT JOIN resenas r ON r.id = o.ref AND NOT r.oculta WHERE p.id = ${id}`;
  const op = sobre ? opina(p.id, sobre, p.rasgos.animo, p.valor === null ? null : p) : 0;
  return { ...p, id: String(p.id), op, lazo: lazo(p.id, sobre, op), motivo: p.texto && p.voto ? `te ${p.voto > 0 ? 'gustó' : 'cayó mal'} cuando publicó «${p.texto.replace(/\s+/g, ' ').slice(0, 90)}».` : '' };
}
const yaDicho = async n => (await sql`(SELECT x.texto, x.creado FROM respuestas x JOIN perfiles p ON p.id = x.autor WHERE p.bot ORDER BY x.id DESC LIMIT ${n}) UNION ALL (SELECT r.texto, r.creado FROM resenas r JOIN perfiles p ON p.id = r.autor WHERE p.bot ORDER BY r.id DESC LIMIT ${n})`).map(x => x.texto);

/** ¿todavía cabe esa respuesta? Las que contestan a una persona casi siempre */
async function cabe(p) {
  const [{ dia, hilo, suyas }] = await sql`SELECT count(*)::int AS dia, count(*) FILTER (WHERE x.resena = ${p.resena} AND x.id > (SELECT coalesce(max(y.id), 0) FROM respuestas y JOIN perfiles q ON q.id = y.autor WHERE y.resena = ${p.resena} AND NOT q.bot))::int AS hilo,
    count(*) FILTER (WHERE x.resena = ${p.resena} AND x.autor = ${p.bot})::int AS suyas FROM respuestas x JOIN perfiles b ON b.id = x.autor WHERE b.bot AND x.creado > now() - interval '1 day'`;
  if (p.directo) return dia < AL_DIA * 2 && suyas < 12;
  return dia < AL_DIA && hilo < POR_HILO && suyas < (rareza(p.bot, p.sobre) === 'intenso' ? 6 : 3);
}
async function responder(p) {
  await sql`UPDATE planes SET intentos = intentos + 1, cuando = now() + interval '1 minute' WHERE id = ${p.id}`;
  const fuera = () => sql`DELETE FROM planes WHERE id = ${p.id}`;
  const [r] = await sql`SELECT r.*, a.nombre, a.bot FROM resenas r JOIN perfiles a ON a.id = r.autor WHERE r.id = ${p.resena}`;
  if (!r || r.oculta || p.intentos >= 4 || !await cabe(p)) return fuera();
  const todas = await sql`SELECT x.id, x.padre, x.texto, x.autor, x.juicio, x.oculta, a.nombre, a.bot FROM respuestas x JOIN perfiles a ON a.id = x.autor WHERE x.resena = ${r.id} ORDER BY x.id`;
  const por = new Map(todas.map(x => [String(x.id), x])), rama = [];
  for (let x = p.padre && por.get(String(p.padre)); x; x = x.padre && por.get(String(x.padre))) { if (x.oculta) return fuera(); rama.unshift(x); }
  if (p.padre && !rama.length) return fuera();
  const hilo = [r, ...rama.slice(-4)].map(x => ({ nombre: x.nombre, texto: x === r && x.foto_desc ? `${x.texto} (puso una imagen: ${x.foto_desc.slice(0, 160)})` : x.texto, bot: x.bot, yo: String(x.autor) === String(p.bot), hacia: x.juicio?.hacia, repite: x.juicio?.repite }));
  const b = await quienHabla(p.bot, p.sobre), ult = rama[rama.length - 1] || r;
  const [sobre] = p.sobre ? await sql`SELECT id, nombre FROM perfiles WHERE id = ${p.sobre}` : [];
  if (ult.bot) { const [o] = await sql`SELECT valor, act FROM opiniones WHERE de = ${p.bot} AND hacia = ${ult.autor}`; b.conBot = opina(p.bot, ult.autor, 0, o); }
  const hermanas = todas.filter(x => x.bot && !x.oculta && String(x.padre || '') === String(p.padre || '')).map(x => x.texto).slice(-4);
  const texto = await dice(pideRespuesta(b, sobre, hilo, hermanas), b, 240, [...hilo.map(x => x.texto), ...await yaDicho(40)]);
  // pudo borrarse mientras pensaba
  await sql`INSERT INTO respuestas (resena, autor, padre, texto, sobre, tono) SELECT r.id, ${b.id}, ${p.padre}, ${texto}, ${p.sobre}, ${sobre ? b.lazo : null} FROM resenas r
    WHERE r.id = ${r.id} AND NOT r.oculta AND (${p.padre}::bigint IS NULL OR EXISTS (SELECT 1 FROM respuestas WHERE id = ${p.padre} AND NOT oculta))`;
  await fuera();
  console.log('Respondió', b.nombre, b.lazo, b.op, '→', texto);
}

// publicaciones: de 3 a 5 al día, repartidas entre las 8 y las 10 de la noche. Las horas de cada día salen de su fecha
const horasDe = dia => { const n = 3 + Math.floor(azar(`pub:${dia}`) * 3); return Array.from({ length: n }, (_, i) => 8 + (i + azar(`pub:${dia}:${i}`)) * 14 / n); };
async function publicar() {
  const { dia, h } = hora(), van = horasDe(dia).filter(x => x <= h).length;
  if (!van) return;
  const [{ n, reciente }] = await sql`SELECT count(*) FILTER (WHERE r.creado > ${new Date(Date.now() - h * 36e5)})::int AS n, coalesce(max(r.creado) > now() - interval '50 minutes', false) AS reciente FROM resenas r JOIN perfiles p ON p.id = r.autor WHERE p.bot AND r.creado > now() - interval '2 days'`;
  if (n >= van || reciente) return;   // si el proceso estuvo apagado no salen todas de golpe
  const gente = await sql`SELECT p.id, p.nombre, extract(epoch FROM now() - max(t.creado))::float8 / 86400 AS dias FROM perfiles p
    JOIN (SELECT autor, creado FROM resenas WHERE NOT oculta UNION ALL SELECT autor, creado FROM respuestas WHERE NOT oculta) t ON t.autor = p.id WHERE NOT p.bot GROUP BY p.id`;
  const activa = gente.filter(p => p.dias < 45);
  if (!activa.length) return;   // sin nadie de quien hablar no publican solos
  let sobre = null, rival = null;
  if (Math.random() > .06) {
    [sobre] = sortea(activa, p => Math.exp(-p.dias / 4) + .04, 1);
    sobre.dias = Math.floor(sobre.dias);
    sobre.ultimas = await sql`SELECT texto, arriba, abajo FROM (SELECT id, texto, arriba, abajo, creado FROM resenas WHERE autor = ${sobre.id} AND NOT oculta UNION ALL SELECT id, texto, arriba, abajo, creado FROM respuestas WHERE autor = ${sobre.id} AND NOT oculta) t ORDER BY creado DESC LIMIT 4`;
  }
  const l = await publico(sobre?.id ?? null);
  const ya = new Set((await sql`SELECT r.autor FROM resenas r JOIN perfiles p ON p.id = r.autor WHERE p.bot AND r.creado > now() - interval '3 days'`).map(x => String(x.autor)));   // que no publique siempre el mismo
  const [quien] = sortea(l.filter(b => !ya.has(b.id)), b => sobre ? ganasDeHablar(b) * (.3 + Math.abs(b.op) / 40) : ganasDeHablar(b), 1);
  const b = await quienHabla(quien.id, sobre?.id ?? null);
  if (sobre && Math.abs(b.op) >= 15 && Math.random() < .3) [rival] = sortea(l.filter(x => delElenco(x.id) && x.op * b.op < 0 && Math.abs(x.op) >= 15), x => Math.abs(x.op), 1);
  // más o menos una al día es una votación (cuenta dentro de las 3 a 5)
  const [{ hubo }] = await sql`SELECT EXISTS (SELECT 1 FROM resenas WHERE opciones IS NOT NULL AND creado > now() - interval '18 hours') AS hubo`, votacion = !hubo && Math.random() < .45;
  const dicho = await dice(votacion ? pideVotacion(b, sobre, temaLibre()) : pidePublicacion(b, sobre, rival, temaLibre()), b, 320, await yaDicho(60), votacion);
  const { texto, opciones } = votacion ? dicho : { texto: dicho, opciones: null };
  const tipo = !sobre || Math.abs(b.op) < 15 ? 'idea' : b.op > 0 ? 'elogio' : 'queja';
  await sql`INSERT INTO resenas (autor, tipo, texto, sobre, tono, opciones) VALUES (${b.id}, ${tipo}, ${texto}, ${sobre?.id ?? null}, ${sobre ? b.lazo : null}, ${opciones && sql.json(opciones)})`;
  console.log('Publicó', b.nombre, b.lazo, b.op, '→', texto);
}

// cómo está el ambiente: sale de los votos y las opiniones de verdad, sin IA. Cada 5 horas, de día
async function ambiente() {
  const { h } = hora(); if (h < 8 || h > 22.5) return;
  const [ult] = await sql`SELECT datos, creado > now() - interval '5 hours' AS fresco FROM sucesos WHERE tipo = 'ambiente' ORDER BY id DESC LIMIT 1`; if (ult?.fresco) return;
  const gente = await sql`SELECT p.id, p.nombre FROM perfiles p WHERE NOT p.bot AND (EXISTS (SELECT 1 FROM resenas r WHERE r.autor = p.id AND NOT r.oculta AND r.creado > now() - interval '14 days') OR EXISTS (SELECT 1 FROM respuestas x WHERE x.autor = p.id AND NOT x.oculta AND x.creado > now() - interval '14 days')) LIMIT 40`;
  if (!gente.length) return;
  const [{ hoy: escritos, pelea }] = await sql`SELECT count(*) FILTER (WHERE NOT p.bot)::int AS hoy, count(*) FILTER (WHERE p.bot AND t.postura = 'contradice')::int AS pelea FROM (SELECT autor, creado, NULL AS postura FROM resenas UNION ALL SELECT autor, creado, juicio->>'postura' FROM respuestas) t JOIN perfiles p ON p.id = t.autor WHERE t.creado > now() - interval '1 day'`;
  const antes = ult?.datos.medias || {}, medias = {}, dice = [];
  for (const g of gente) {
    const l = await publico(g.id), n = f => l.filter(f).length, fans = n(b => b.op >= 45), haters = n(b => b.op <= -45), media = l.reduce((a, b) => a + b.op, 0) / l.length, d = media - (antes[g.id] ?? media);
    medias[g.id] = +media.toFixed(2); const x = { sobre: String(g.id) };
    if (d <= -2.5) dice.push([-d * 3, 'tenso', `Se siente tensión con ${g.nombre}: está perdiendo apoyo entre los bots.`, x]);
    if (d >= 2.5) dice.push([d * 3, 'animado', `${g.nombre} viene en subida: cada vez le cae mejor a más bots.`, x]);
    if (haters > 40 && haters > fans * 1.5) dice.push([5 + haters / 40, 'tenso', `Hay molestia con ${g.nombre}: ${haters} haters contra ${fans} fans.`, x]);
    else if (fans > 40 && fans > haters * 1.5) dice.push([4 + fans / 50, 'animado', `Los bots están del lado de ${g.nombre}: ${fans} fans y ${haters} haters.`, x]);
    else if (fans > 25 && haters > 25) dice.push([6, 'dividido', `${g.nombre} tiene a los bots divididos: ${fans} fans y ${haters} haters.`, x]);
  }
  if (pelea >= 5) dice.push([4 + pelea / 2, 'tenso', `Los bots andan peleados entre ellos: ${pelea} encontronazos desde ayer.`, {}]);
  if (!escritos) dice.push([3, 'callado', 'Silencio total: nadie ha escrito desde ayer y los bots se aburren.', {}]);
  dice.push([1, 'tranquilo', 'Ambiente tranquilo: nadie está peleando con nadie, por ahora.', {}]);
  const otra = dice.filter(x => x[2] !== ult?.datos.texto).sort((a, b) => b[0] - a[0])[0]; if (!otra) return;
  await sql`INSERT INTO sucesos (tipo, datos) VALUES ('ambiente', ${sql.json({ estado: otra[1], texto: otra[2], ...otra[3], medias })})`;
  await sql`DELETE FROM sucesos WHERE creado < now() - interval '60 days'`;
}
async function hablar() {
  const [p] = await sql`SELECT * FROM planes WHERE cuando <= now() ORDER BY directo DESC, cuando LIMIT 1`;
  if (p) return responder(p);
  if (Date.now() - ultimoIntento > 2 * MIN) { ultimoIntento = Date.now(); await publicar(); }
}
let ultimoIntento = 0;
// una sola cosa a la vez con la IA: leer va antes que hablar
const pensar = async () => { if (!await leerUna()) await hablar(); };
// la primera vez comentan lo último que ya había publicado la gente
async function estreno() {
  const [{ ya }] = await sql`SELECT EXISTS (SELECT 1 FROM planes) OR EXISTS (SELECT 1 FROM resenas r JOIN perfiles p ON p.id = r.autor WHERE p.bot) OR EXISTS (SELECT 1 FROM respuestas x JOIN perfiles p ON p.id = x.autor WHERE p.bot) AS ya`;
  if (ya) return;
  for (const r of await sql`SELECT r.id, r.autor, r.sobre, r.juicio, false AS autor_bot FROM resenas r WHERE r.listo IS NOT NULL AND NOT r.oculta AND r.creado > now() - interval '10 days' ORDER BY r.id DESC LIMIT 3`) await comentan(r, r.juicio);
}
const espera = ms => new Promise(r => setTimeout(r, ms));
async function siempre(que, cada) { for (;;) { try { await que(); } catch (e) { console.error('bots:', e.message); } await espera(cada); } }

for (let listo = false; !listo;) try { await preparaResenas(); await crearBots(); await estreno(); listo = true; } catch (e) { console.error('bots:', e.message); await espera(5000); }
siempre(votar, CADA);
siempre(pensar, CADA);
siempre(ambiente, 10 * MIN);   // aparte: una foto tarda unos minutos y los votos no esperan
