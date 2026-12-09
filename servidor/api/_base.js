// Base del servidor de cuentas de Acuérdate: base de datos (Neon, solo de esta app), claves y fichas de sesión.
import { neon } from '@neondatabase/serverless';
import crypto from 'node:crypto';

export const sql = neon(process.env.DATABASE_URL);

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
    // frena a quien intente adivinar claves
    await sql`CREATE TABLE IF NOT EXISTS intentos (correo text PRIMARY KEY, n int NOT NULL, desde timestamptz NOT NULL)`;
  })().catch(e => { lista = null; throw e; });
  return lista;
}

export const hashClave = (clave, sal) => crypto.scryptSync(String(clave), sal, 64).toString('hex');
export const nuevaSal = () => crypto.randomBytes(16).toString('hex');
export const iguales = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

const firma = s => crypto.createHmac('sha256', process.env.ACU_SECRETO).update(s).digest('base64url');
// la ficha no vence sola (la app es personal); se invalida al cambiar "sesion" (cerrar sesión en todos lados / borrar cuenta)
export function ficha(c) {
  const cuerpo = Buffer.from(JSON.stringify({ c: c.id, s: c.sesion })).toString('base64url');
  return cuerpo + '.' + firma(cuerpo);
}
export async function quien(req) {
  const t = (req.headers.authorization || '').replace(/^Bearer /, '');
  const [cuerpo, f] = t.split('.');
  if (!cuerpo || !f || !iguales(firma(cuerpo), f)) return null;
  let d; try { d = JSON.parse(Buffer.from(cuerpo, 'base64url').toString()); } catch { return null; }
  await prepara();
  const [c] = await sql`SELECT id, correo, sesion FROM cuentas WHERE id = ${d.c}`;
  return c && c.sesion === d.s ? c : null;
}

export async function cuerpo(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  let t = ''; for await (const c of req) t += c; try { return JSON.parse(t || '{}'); } catch { return {}; }
}
export const responde = (res, codigo, datos) => res.status(codigo).json(datos);
