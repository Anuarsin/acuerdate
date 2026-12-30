// Los bots que leen y votan las reseñas. Proceso aparte de la API para que nunca la frene.
// La IA (Ollama, la del servidor) mira cada reseña UNA vez: sabe qué es la app, describe la foto y juzga el texto (api/_lector.js). Con eso cada bot decide solo (api/_bots.js).
import http from 'node:http';
import { sql } from './api/_base.js';
import { preparaResenas, recuenta, recuentaResp } from './api/_resenas.js';
import { SISTEMA, FORMATO, juzga, pregunta, SISTEMA_RESP, FORMATO_RESP, juzgaResp, preguntaResp } from './api/_lector.js';
import { TOTAL, bot, llegaron, vota, TOTAL_RESP, llegaronResp, votaResp } from './api/_bots.js';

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
    const o = await ia('/api/chat', { model: TEXTO, format: FORMATO, options: { temperature: .1, num_predict: 130 },
      messages: [{ role: 'system', content: SISTEMA }, { role: 'user', content: pregunta(r.texto, desc) }] }, 120000);
    j = juzga(o.message.content);
  } catch (e) {
    if (r.intentos < 5) throw e;
    j = { relacion: 'si', porque: '', temas: ['general'], tipo: { idea: 'agregar', queja: 'queja', elogio: 'elogio' }[r.tipo], apoyo: 55 };   // la IA no responde: opinión neutra
  }
  await sql`UPDATE resenas SET juicio = ${sql.json(j)}, listo = now() WHERE id = ${r.id}`;
  console.log('Leída', String(r.id), j.relacion, j.tipo, j.apoyo, j.porque);
}

async function leerResp(x) {
  await sql`UPDATE respuestas SET intentos = intentos + 1 WHERE id = ${x.id}`;
  let j;
  try {
    const o = await ia('/api/chat', { model: TEXTO, format: FORMATO_RESP, options: { temperature: .1, num_predict: 90 },
      messages: [{ role: 'system', content: SISTEMA_RESP }, { role: 'user', content: preguntaResp(x.resena_texto, x.padre_texto, x.texto) }] }, 120000);
    j = juzgaResp(o.message.content);
  } catch (e) { if (x.intentos < 5) throw e; j = { postura: 'aparte', porque: '', apoyo: 50 }; }
  await sql`UPDATE respuestas SET juicio = ${sql.json(j)}, listo = now() WHERE id = ${x.id}`;
  console.log('Respuesta leída', String(x.id), j.postura, j.apoyo, j.porque);
}

// votos: los bots que ya les tocaba llegar. Cada reseña la ven en otro orden y entran en un solo INSERT.
const TANDA = 250;   // tope por reseña en cada vuelta, por si el proceso estuvo apagado y se juntaron muchos
async function llegar(r) {
  const faltan = Math.min(llegaron(Date.now() - new Date(r.listo).getTime()) - r.bots, TANDA);
  if (faltan <= 0) return;
  const l = await sql`SELECT p.id, p.rasgos FROM perfiles p WHERE p.bot AND NOT EXISTS (SELECT 1 FROM votos v WHERE v.resena = ${r.id} AND v.perfil = p.id)
    ORDER BY md5(p.id::text || ':' || ${String(r.id)}::text) LIMIT ${faltan}`;
  const dia = new Date().toISOString().slice(0, 10), c = { resena: String(r.id), dia, largo: r.largo, foto: r.con_foto, arriba: r.arriba, abajo: r.abajo };
  if (l.length) await sql`INSERT INTO votos ${sql(l.map(p => ({ resena: r.id, perfil: p.id, valor: vota(p.rasgos, r.juicio, { ...c, bot: String(p.id) }) })))} ON CONFLICT DO NOTHING`;
  await sql`UPDATE resenas SET bots = ${l.length < faltan ? TOTAL : r.bots + l.length} WHERE id = ${r.id}`;
  await recuenta(r.id);
}
// a una respuesta solo llegan bots que ya vieron la reseña; si faltan, espera a que la vean más
async function llegarResp(x) {
  const faltan = Math.min(llegaronResp(Date.now() - new Date(x.listo).getTime()) - x.bots, TANDA);
  if (faltan <= 0) return;
  const l = await sql`SELECT p.id, p.rasgos, v.valor FROM votos v JOIN perfiles p ON p.id = v.perfil WHERE v.resena = ${x.resena} AND p.bot
    AND NOT EXISTS (SELECT 1 FROM votos_resp w WHERE w.respuesta = ${x.id} AND w.perfil = p.id) ORDER BY md5(p.id::text || ':r' || ${String(x.id)}::text) LIMIT ${faltan}`;
  if (!l.length) return;
  const dia = new Date().toISOString().slice(0, 10), c = { respuesta: String(x.id), dia, arriba: x.arriba, abajo: x.abajo };
  await sql`INSERT INTO votos_resp ${sql(l.map(p => ({ respuesta: x.id, perfil: p.id, valor: votaResp(p.rasgos, x.juicio, { ...c, bot: String(p.id), resena: p.valor }) })))} ON CONFLICT DO NOTHING`;
  await sql`UPDATE respuestas SET bots = bots + ${l.length} WHERE id = ${x.id}`;
  await recuentaResp(x.id);
}
async function votar() {
  // solo las que todavía esperan bots: las viejas no cuestan nada
  const activas = await sql`SELECT id, listo, juicio, bots, arriba, abajo, length(texto) AS largo, foto IS NOT NULL AS con_foto FROM resenas WHERE listo IS NOT NULL AND bots < ${TOTAL} AND NOT oculta`;
  for (const r of activas) try { await llegar(r); } catch (e) { console.error('votos', String(r.id), e.message); }
  const resp = await sql`SELECT x.id, x.resena, x.listo, x.juicio, x.bots, x.arriba, x.abajo FROM respuestas x JOIN resenas r ON r.id = x.resena
    WHERE x.listo IS NOT NULL AND x.bots < ${TOTAL_RESP} AND NOT x.oculta AND NOT r.oculta`;
  for (const x of resp) try { await llegarResp(x); } catch (e) { console.error('votos respuesta', String(x.id), e.message); }
}
// lectura: de a una, porque la IA es compartida
async function leerUna() {
  const [nueva] = await sql`SELECT id, tipo, texto, foto, foto_desc, intentos FROM resenas WHERE listo IS NULL AND NOT oculta ORDER BY intentos, id LIMIT 1`;
  if (nueva) return leer(nueva);
  const [x] = await sql`SELECT x.id, x.texto, x.intentos, r.texto AS resena_texto, y.texto AS padre_texto FROM respuestas x JOIN resenas r ON r.id = x.resena LEFT JOIN respuestas y ON y.id = x.padre
    WHERE x.listo IS NULL AND NOT x.oculta AND NOT r.oculta ORDER BY x.intentos, x.id LIMIT 1`;
  if (x) await leerResp(x);
}
const espera = ms => new Promise(r => setTimeout(r, ms));
async function siempre(que, cada) { for (;;) { try { await que(); } catch (e) { console.error('bots:', e.message); } await espera(cada); } }

for (let listo = false; !listo;) try { await preparaResenas(); await crearBots(); listo = true; } catch (e) { console.error('bots:', e.message); await espera(5000); }
siempre(votar, CADA);
siempre(leerUna, CADA);   // aparte: una foto tarda unos minutos y los votos no esperan
