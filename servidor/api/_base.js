// Base del servidor de cuentas de Acuérdate: base de datos (Postgres propio, solo de esta app), claves y fichas de sesión.
import postgres from 'postgres';
import crypto from 'node:crypto';

// los JSON llegan ya como texto (JSON.stringify): se pasan tal cual para no codificarlos dos veces
const json = { to: 3802, from: [114, 3802], serialize: x => typeof x === 'string' ? x : JSON.stringify(x), parse: JSON.parse };
export const sql = postgres(process.env.DATABASE_URL, { max: 10, idle_timeout: 60, onnotice: () => {}, types: { json } });

let lista = null;
export function prepara() {
  if (!lista) lista = (async () => {
    await sql`CREATE TABLE IF NOT EXISTS cuentas (
      id bigserial PRIMARY KEY, correo text UNIQUE NOT NULL, sal text NOT NULL, hash text NOT NULL,
      sesion int NOT NULL DEFAULT 1, creado timestamptz DEFAULT now())`;
    // cada cuenta guarda 3 documentos: datos (tareas, ajustes, puntos), gym y pasos
    await sql`CREATE TABLE IF NOT EXISTS documentos (
      cuenta bigint REFERENCES cuentas(id) ON DELETE CASCADE, clave text NOT NULL, datos jsonb NOT NULL,
      act bigint NOT NULL, PRIMARY KEY (cuenta, clave))`;
    await sql`ALTER TABLE cuentas ADD COLUMN IF NOT EXISTS rsal text`;
    await sql`ALTER TABLE cuentas ADD COLUMN IF NOT EXISTS rhash text`;
    // celulares con sesión abierta; "confianza" = recordar este celular (sin confianza la sesión dura 24 h)
    await sql`CREATE TABLE IF NOT EXISTS dispositivos (
      cuenta bigint REFERENCES cuentas(id) ON DELETE CASCADE, id text NOT NULL, nombre text, confianza boolean NOT NULL DEFAULT true,
      creado timestamptz DEFAULT now(), ultimo timestamptz DEFAULT now(), PRIMARY KEY (cuenta, id))`;
    // frena a quien intente adivinar claves
    await sql`CREATE TABLE IF NOT EXISTS intentos (correo text PRIMARY KEY, n int NOT NULL, desde timestamptz NOT NULL)`;
  })().catch(e => { lista = null; throw e; });
  return lista;
}

export const hashClave = (clave, sal) => crypto.scryptSync(String(clave), sal, 64).toString('hex');
export const nuevaSal = () => crypto.randomBytes(16).toString('hex');
export const iguales = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

const firma = s => crypto.createHmac('sha256', process.env.ACU_SECRETO).update(s).digest('base64url');
// la ficha de un celular de confianza no vence; la de uno sin confianza dura 24 h.
// Deja de servir si se quita el celular, si se cambia la clave o si se borra la cuenta.
export const DIA = 864e5;
export function ficha(c, disp, confianza) {
  const cuerpo = Buffer.from(JSON.stringify({ c: String(c.id), s: c.sesion, d: disp, ...(confianza ? {} : { exp: Date.now() + DIA }) })).toString('base64url');
  return cuerpo + '.' + firma(cuerpo);
}
// registra el celular (o lo pone al día) y devuelve la ficha
export async function abrirSesion(c, b) {
  const disp = String(b.dispositivo || '').slice(0, 64) || crypto.randomUUID(), conf = b.confianza !== false;
  const nombre = String(b.nombre || 'Celular').slice(0, 60);
  await sql`INSERT INTO dispositivos (cuenta, id, nombre, confianza) VALUES (${c.id}, ${disp}, ${nombre}, ${conf})
    ON CONFLICT (cuenta, id) DO UPDATE SET nombre = EXCLUDED.nombre, confianza = EXCLUDED.confianza, ultimo = now()`;
  return { token: ficha(c, disp, conf), dispositivo: disp, confianza: conf };
}
// código de rescate: 16 letras fáciles de copiar (sin 0/O ni 1/I), se guarda solo su huella
const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function nuevoRescate() {
  const b = crypto.randomBytes(16); let s = '';
  for (let i = 0; i < 16; i++) s += LETRAS[b[i] % 32];
  const codigo = s.match(/.{4}/g).join('-'), rsal = nuevaSal();
  return { codigo, rsal, rhash: hashClave(codigo, rsal) };
}
export const limpiaCodigo = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/(.{4})(?=.)/g, '$1-');
export async function quien(req) {
  const t = (req.headers.authorization || '').replace(/^Bearer /, '');
  const [cuerpo, f] = t.split('.');
  if (!cuerpo || !f || !iguales(firma(cuerpo), f)) return null;
  let d; try { d = JSON.parse(Buffer.from(cuerpo, 'base64url').toString()); } catch { return null; }
  if (d.exp && d.exp < Date.now()) return null;
  await prepara();
  const [c] = await sql`SELECT c.id, c.correo, c.sesion, d.id AS disp, d.confianza FROM cuentas c JOIN dispositivos d ON d.cuenta = c.id AND d.id = ${d.d || ''} WHERE c.id = ${d.c}`;
  if (!c || c.sesion !== d.s || (!c.confianza && !d.exp)) return null;   // si le quitaron la confianza, la ficha sin vencimiento deja de servir
  sql`UPDATE dispositivos SET ultimo = now() WHERE cuenta = ${c.id} AND id = ${c.disp} AND ultimo < now() - interval '10 minutes'`.catch(() => {});
  return c;
}

export async function cuerpo(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  let t = ''; for await (const c of req) t += c; try { return JSON.parse(t || '{}'); } catch { return {}; }
}
export const responde = (res, codigo, datos) => res.status(codigo).json(datos);
