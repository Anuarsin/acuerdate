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
  })().catch(e => { lista = null; throw e; });
  return lista;
}
const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const nuevoCodigo = () => { const b = crypto.randomBytes(6); let s = ''; for (let i = 0; i < 6; i++) s += LETRAS[b[i] % 32]; return s; };
const avisa = (yo, t) => sql`UPDATE gym_pub SET aviso = ${t} WHERE cuenta = ${yo}`;
const limpiaAlias = a => String(a || '').replace(/[<>]/g, '').trim().slice(0, 24);

export async function accionAmigos(yo, texto) {
  await preparaAmigos();
  let a; try { a = JSON.parse(texto); } catch { return; }
  if (a.a === 'yo') {
    const alias = limpiaAlias(a.alias) || 'Atleta', stats = JSON.stringify(a.stats && typeof a.stats === 'object' ? a.stats : {}).slice(0, 8000);
    for (let i = 0; i < 5; i++) {
      try {
        await sql`INSERT INTO gym_pub (cuenta, alias, codigo, stats) VALUES (${yo}, ${alias}, ${nuevoCodigo()}, ${stats}::jsonb)
          ON CONFLICT (cuenta) DO UPDATE SET alias = EXCLUDED.alias, stats = EXCLUDED.stats, act = now()`;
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
  const s = x => ({ ...x, id: String(x.id) });
  return { yo: { alias: mio.alias, codigo: mio.codigo, id: String(yo) }, aviso: mio.aviso || '', amigos: amigos.map(s), recibidas: recibidas.map(s), enviadas: enviadas.map(s) };
}
