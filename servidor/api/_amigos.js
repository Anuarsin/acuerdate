// Amigos y rankings del gym. La app no tiene un puente propio para esto (y no queremos pedir un APK nuevo),
// así que viaja por el de "celulares": POST dispositivos { accion: 'confianza', id: 'amigos:{json}' } hace la acción
// y el GET dispositivos que la app pide justo después trae { amigos: {...} }.
// Cada uno publica solo un resumen (alias, puntajes, mejores marcas, constancia); nunca se comparte el resto de sus datos.
import crypto from 'node:crypto';
import { sql } from './_base.js';

let lista = null;
export function preparaAmigos() {
  if (!lista) lista = (async () => {
    await sql`CREATE TABLE IF NOT EXISTS gym_pub (
      cuenta bigint PRIMARY KEY REFERENCES cuentas(id) ON DELETE CASCADE, alias text NOT NULL, codigo text UNIQUE NOT NULL,
      stats jsonb NOT NULL DEFAULT '{}'::jsonb, act timestamptz DEFAULT now(), aviso text)`;
    await sql`CREATE TABLE IF NOT EXISTS amistades (
      de bigint REFERENCES cuentas(id) ON DELETE CASCADE, para bigint REFERENCES cuentas(id) ON DELETE CASCADE,
      ok boolean NOT NULL DEFAULT false, creado timestamptz DEFAULT now(), PRIMARY KEY (de, para))`;
    // intercambios de cartas del álbum: quien ofrece aparta sus cartas en su celular hasta que el otro responda
    await sql`CREATE TABLE IF NOT EXISTS cambios (
      id bigserial PRIMARY KEY, ref text NOT NULL, de bigint REFERENCES cuentas(id) ON DELETE CASCADE, para bigint REFERENCES cuentas(id) ON DELETE CASCADE,
      doy jsonb NOT NULL, pido jsonb NOT NULL, estado text NOT NULL DEFAULT 'pend', creado timestamptz DEFAULT now(), resuelto timestamptz)`;
    // avisos del gym (campana de la app): que = marca (nueva mejor marca), supero (te pasó en un ejercicio) o ranking (te pasó en el total)
    await sql`CREATE TABLE IF NOT EXISTS gym_avisos (
      id bigserial PRIMARY KEY, para bigint NOT NULL REFERENCES cuentas(id) ON DELETE CASCADE, de bigint NOT NULL REFERENCES cuentas(id) ON DELETE CASCADE,
      que text NOT NULL, ej text NOT NULL DEFAULT '', datos jsonb NOT NULL DEFAULT '{}'::jsonb, creado timestamptz NOT NULL DEFAULT now())`;
    await sql`CREATE INDEX IF NOT EXISTS gym_avisos_para ON gym_avisos (para, creado)`;
  })().catch(e => { lista = null; throw e; });
  return lista;
}
const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const nuevoCodigo = () => { const b = crypto.randomBytes(6); let s = ''; for (let i = 0; i < 6; i++) s += LETRAS[b[i] % 32]; return s; };
const avisa = (yo, t) => sql`UPDATE gym_pub SET aviso = ${t} WHERE cuenta = ${yo}`;
const limpiaAlias = a => String(a || '').replace(/[<>]/g, '').trim().slice(0, 24);

// con peso se comparan kilos; sin peso (flexiones, dominadas), repeticiones
const bien = (n, max) => Number.isFinite(n) && n > 0 && n < max ? n : 0;
/** alguien subió su resumen: qué cambió frente a cada amigo. Solo usa lo que los amigos ya ven en el ranking */
export function novedades(antes, ahora, suyo) {
  const l = [];
  if (!antes?.l || !Object.keys(antes.l).length) return l;   // primera vez: no se avisa de todo lo viejo
  for (const k of Object.keys(ahora.l || {})) {
    if (!/^[\w-]{1,40}$/.test(k)) continue;
    const u = bien(ahora.l[k]?.kg, 1000) ? 'kg' : 'r', max = u === 'kg' ? 1000 : 500, m = x => u === 'r' && bien(x?.kg, 1000) ? 0 : bien(x?.[u], max);
    const a = m(antes.l[k]), n = m(ahora.l[k]), s = m(suyo?.l?.[k]), r = u === 'kg' ? bien(ahora.l[k].r, 500) : 0; if (n <= a) continue;
    if (s && a <= s && n > s) l.push({ que: 'supero', ej: k, datos: { u, n, r, antes: a, tuyo: s } });
    else if (a) l.push({ que: 'marca', ej: k, datos: { u, n, r, antes: a, ...(s ? { tuyo: s } : {}) } });
  }
  const t = x => Number(x?.t) || 0;
  if (t(suyo) && t(antes) <= t(suyo) && t(ahora) > t(suyo)) l.push({ que: 'ranking', ej: '', datos: { t: t(ahora), tuyo: t(suyo) } });
  return l.sort((a, b) => (a.que === 'marca') - (b.que === 'marca')).slice(0, 3);
}
async function avisaAmigos(yo, antes, ahora) {
  const amigos = await sql`SELECT p.cuenta, p.stats FROM amistades a JOIN gym_pub p ON p.cuenta = a.para WHERE a.de = ${yo} AND a.ok`;
  for (const f of amigos) for (const n of novedades(antes, ahora, f.stats)) {
    // la misma noticia no se repite en 3 días, salvo que la marca suba (al corregir una serie se vuelve a publicar)
    await sql`INSERT INTO gym_avisos (para, de, que, ej, datos) SELECT ${f.cuenta}, ${yo}, ${n.que}, ${n.ej}, ${JSON.stringify(n.datos)}::jsonb
      WHERE NOT EXISTS (SELECT 1 FROM gym_avisos WHERE para = ${f.cuenta} AND de = ${yo} AND que = ${n.que} AND ej = ${n.ej} AND creado > now() - interval '3 days' AND (que = 'ranking' OR (datos->>'n')::real >= ${n.datos.n ?? 0}))`;
  }
}
/** avisos del gym de una cuenta desde una fecha */
export async function avisosGym(cuenta, d) {
  await preparaAmigos();
  const [a, s, c] = await Promise.all([
    sql`SELECT v.que, v.ej, v.datos, v.creado, p.alias FROM gym_avisos v JOIN gym_pub p ON p.cuenta = v.de JOIN amistades m ON m.de = v.para AND m.para = v.de AND m.ok WHERE v.para = ${cuenta} AND v.creado > ${d} ORDER BY v.id DESC LIMIT 30`,
    sql`SELECT p.alias, a.creado FROM amistades a JOIN gym_pub p ON p.cuenta = a.de WHERE a.para = ${cuenta} AND NOT a.ok AND a.creado > ${d} LIMIT 20`,
    sql`SELECT p.alias, c.creado FROM cambios c JOIN gym_pub p ON p.cuenta = c.de WHERE c.para = ${cuenta} AND c.estado = 'pend' AND c.creado > ${d} ORDER BY c.id DESC LIMIT 20`]);
  return [...a.map(x => ({ de: 'gym', que: x.que, ej: x.ej, datos: x.datos, alias: x.alias, creado: x.creado })), ...s.map(x => ({ de: 'gym', que: 'solicitud', alias: x.alias, creado: x.creado })), ...c.map(x => ({ de: 'gym', que: 'cartas', alias: x.alias, creado: x.creado }))];
}

export async function accionAmigos(yo, texto) {
  await preparaAmigos();
  let a; try { a = JSON.parse(texto); } catch { return; }
  if (a.a === 'yo') {
    const alias = limpiaAlias(a.alias) || 'Atleta', stats = JSON.stringify(a.stats && typeof a.stats === 'object' ? a.stats : {});
    if (stats.length > 30000) return;
    const [previo] = await sql`SELECT stats FROM gym_pub WHERE cuenta = ${yo}`;
    for (let i = 0; i < 5; i++) {
      try {
        await sql`INSERT INTO gym_pub (cuenta, alias, codigo, stats) VALUES (${yo}, ${alias}, ${nuevoCodigo()}, ${stats}::jsonb)
          ON CONFLICT (cuenta) DO UPDATE SET alias = EXCLUDED.alias, stats = EXCLUDED.stats, act = now()`;
        if (previo) await avisaAmigos(yo, previo.stats, JSON.parse(stats)).catch(e => console.error('avisos del gym', e.message));   // un aviso nunca impide guardar
        return;
      } catch (e) { if (!String(e.message).includes('codigo')) throw e; }   // código repetido: se intenta con otro
    }
  }
  const [mio] = await sql`SELECT cuenta FROM gym_pub WHERE cuenta = ${yo}`;
  if (!mio) return;
  if (a.a === 'agregar') {
    const cod = String(a.codigo || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const [otro] = await sql`SELECT cuenta, alias FROM gym_pub WHERE codigo = ${cod}`;
    if (!otro) return avisa(yo, 'No encontré a nadie con el código ' + cod + '. Revísalo.');
    if (String(otro.cuenta) === String(yo)) return avisa(yo, 'Ese es tu propio código.');
    const [ya] = await sql`SELECT ok FROM amistades WHERE de = ${yo} AND para = ${otro.cuenta}`;
    if (ya) return avisa(yo, ya.ok ? otro.alias + ' ya es tu amigo.' : 'Ya le enviaste la solicitud a ' + otro.alias + '.');
    const [alReves] = await sql`SELECT ok FROM amistades WHERE de = ${otro.cuenta} AND para = ${yo}`;
    if (alReves) {   // él ya te había invitado: quedan como amigos
      await sql`UPDATE amistades SET ok = true WHERE de = ${otro.cuenta} AND para = ${yo}`;
      await sql`INSERT INTO amistades (de, para, ok) VALUES (${yo}, ${otro.cuenta}, true) ON CONFLICT DO NOTHING`;
      return avisa(yo, '¡Ahora tú y ' + otro.alias + ' son amigos!');
    }
    const [{ n }] = await sql`SELECT count(*)::int AS n FROM amistades WHERE de = ${yo}`;
    if (n >= 100) return avisa(yo, 'Llegaste al máximo de 100 amigos.');
    await sql`INSERT INTO amistades (de, para) VALUES (${yo}, ${otro.cuenta})`;
    return avisa(yo, 'Solicitud enviada a ' + otro.alias + '. Cuando la acepte, aparece en tu ranking.');
  }
  const lista = v => (Array.isArray(v) ? v : []).map(x => String(x).replace(/[^a-z0-9]/gi, '').slice(0, 16)).filter(Boolean).slice(0, 10);
  if (a.a === 'oferta') {
    const para = String(a.para || '').replace(/\D/g, ''), doy = lista(a.doy), pido = lista(a.pido), ref = String(a.ref || '').slice(0, 24);
    const [amigo] = await sql`SELECT 1 FROM amistades WHERE de = ${yo} AND para = ${para} AND ok`;
    if (!amigo || !ref || (!doy.length && !pido.length)) return avisa(yo, 'No se pudo enviar el intercambio.');
    await sql`INSERT INTO cambios (ref, de, para, doy, pido) VALUES (${ref}, ${yo}, ${para}, ${JSON.stringify(doy)}::jsonb, ${JSON.stringify(pido)}::jsonb)`;
    return avisa(yo, 'Intercambio enviado. Tus cartas quedan apartadas hasta que responda.');
  }
  if (a.a === 'responder' || a.a === 'cancelar') {
    const cid = String(a.id || '').replace(/\D/g, ''); if (!cid) return;
    if (a.a === 'cancelar') await sql`UPDATE cambios SET estado = 'cancel', resuelto = now() WHERE id = ${cid} AND de = ${yo} AND estado = 'pend'`;
    else await sql`UPDATE cambios SET estado = ${a.ok ? 'ok' : 'no'}, resuelto = now() WHERE id = ${cid} AND para = ${yo} AND estado = 'pend'`;
    return;
  }
  const id = String(a.id || '').replace(/\D/g, '');
  if (!id) return;
  if (a.a === 'aceptar') {
    const r = await sql`UPDATE amistades SET ok = true WHERE de = ${id} AND para = ${yo} RETURNING de`;
    if (r.length) await sql`INSERT INTO amistades (de, para, ok) VALUES (${yo}, ${id}, true) ON CONFLICT (de, para) DO UPDATE SET ok = true`;
    return;
  }
  if (a.a === 'quitar') { await sql`DELETE FROM amistades WHERE (de = ${yo} AND para = ${id}) OR (de = ${id} AND para = ${yo})`; return; }
}

export async function estadoAmigos(yo) {
  await preparaAmigos();
  const [mio] = await sql`SELECT alias, codigo, aviso FROM gym_pub WHERE cuenta = ${yo}`;
  if (!mio) return { yo: null };
  if (mio.aviso) await sql`UPDATE gym_pub SET aviso = NULL WHERE cuenta = ${yo}`;
  const amigos = await sql`SELECT p.cuenta AS id, p.alias, p.stats, p.act FROM amistades a JOIN gym_pub p ON p.cuenta = a.para
    WHERE a.de = ${yo} AND a.ok ORDER BY p.alias`;
  const recibidas = await sql`SELECT p.cuenta AS id, p.alias FROM amistades a JOIN gym_pub p ON p.cuenta = a.de
    WHERE a.para = ${yo} AND NOT a.ok`;
  const enviadas = await sql`SELECT p.cuenta AS id, p.alias FROM amistades a JOIN gym_pub p ON p.cuenta = a.para
    WHERE a.de = ${yo} AND NOT a.ok`;
  const cambios = await sql`SELECT c.id, c.ref, c.de, c.para, c.doy, c.pido, c.estado, c.creado, pd.alias AS alias_de, pp.alias AS alias_para
    FROM cambios c LEFT JOIN gym_pub pd ON pd.cuenta = c.de LEFT JOIN gym_pub pp ON pp.cuenta = c.para
    WHERE (c.de = ${yo} OR c.para = ${yo}) AND (c.estado = 'pend' OR c.resuelto > now() - interval '60 days') ORDER BY c.id DESC LIMIT 60`;
  const s = x => ({ ...x, id: String(x.id) });
  return { yo: { alias: mio.alias, codigo: mio.codigo, id: String(yo) }, aviso: mio.aviso || '', amigos: amigos.map(s), recibidas: recibidas.map(s), enviadas: enviadas.map(s),
    cambios: cambios.map(c => ({ ...c, id: String(c.id), de: String(c.de), para: String(c.para) })) };
}
