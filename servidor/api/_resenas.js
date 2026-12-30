// Reseñas de la app: tablas y consultas que comparten la API (resenas.js) y los bots (bots.mjs).
// Un perfil es una persona (cuenta) o un bot. Los bots solo votan: nunca escriben reseñas ni respuestas.
import { sql, prepara } from './_base.js';

let lista = null;
export function preparaResenas() {
  if (!lista) lista = (async () => {
    await prepara();
    await sql.begin(async t => {
      await t`SELECT pg_advisory_xact_lock(7340021)`;   // la API y los bots arrancan a la vez
      await t`CREATE TABLE IF NOT EXISTS perfiles (
        id bigserial PRIMARY KEY, cuenta bigint UNIQUE REFERENCES cuentas(id) ON DELETE CASCADE, bot boolean NOT NULL DEFAULT false,
        nombre text NOT NULL, bio text NOT NULL DEFAULT '', color int NOT NULL DEFAULT 0, rasgos jsonb, creado timestamptz NOT NULL DEFAULT now())`;
      await t`CREATE UNIQUE INDEX IF NOT EXISTS perfiles_nombre ON perfiles (lower(nombre))`;
      await t`CREATE TABLE IF NOT EXISTS resenas (
        id bigserial PRIMARY KEY, autor bigint NOT NULL REFERENCES perfiles(id) ON DELETE CASCADE, tipo text NOT NULL, texto text NOT NULL,
        foto text, foto_desc text, juicio jsonb, intentos int NOT NULL DEFAULT 0, listo timestamptz, oculta boolean NOT NULL DEFAULT false,
        arriba int NOT NULL DEFAULT 0, abajo int NOT NULL DEFAULT 0, vistas int NOT NULL DEFAULT 0, bots int NOT NULL DEFAULT 0, creado timestamptz NOT NULL DEFAULT now())`;
      await t`CREATE INDEX IF NOT EXISTS resenas_autor ON resenas (autor)`;
      // la foto va aparte para no cargarla al listar; "mini" es la copia pequeña que mira la IA
      await t`CREATE TABLE IF NOT EXISTS fotos (
        id text PRIMARY KEY, resena bigint NOT NULL REFERENCES resenas(id) ON DELETE CASCADE, datos bytea NOT NULL, mini bytea NOT NULL)`;
      // valor: 1 arriba, -1 abajo, 0 la vio y no votó
      await t`CREATE TABLE IF NOT EXISTS votos (
        resena bigint NOT NULL REFERENCES resenas(id) ON DELETE CASCADE, perfil bigint NOT NULL REFERENCES perfiles(id) ON DELETE CASCADE,
        valor smallint NOT NULL, creado timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (resena, perfil))`;
      await t`CREATE INDEX IF NOT EXISTS votos_perfil ON votos (perfil)`;
      await t`CREATE TABLE IF NOT EXISTS respuestas (
        id bigserial PRIMARY KEY, resena bigint NOT NULL REFERENCES resenas(id) ON DELETE CASCADE, autor bigint NOT NULL REFERENCES perfiles(id) ON DELETE CASCADE,
        padre bigint REFERENCES respuestas(id) ON DELETE CASCADE, texto text NOT NULL, oculta boolean NOT NULL DEFAULT false, creado timestamptz NOT NULL DEFAULT now())`;
      await t`ALTER TABLE respuestas ADD COLUMN IF NOT EXISTS arriba int NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS abajo int NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS bots int NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS juicio jsonb, ADD COLUMN IF NOT EXISTS intentos int NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS listo timestamptz`;
      await t`CREATE TABLE IF NOT EXISTS votos_resp (
        respuesta bigint NOT NULL REFERENCES respuestas(id) ON DELETE CASCADE, perfil bigint NOT NULL REFERENCES perfiles(id) ON DELETE CASCADE,
        valor smallint NOT NULL, creado timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (respuesta, perfil))`;
      await t`CREATE INDEX IF NOT EXISTS votos_resp_perfil ON votos_resp (perfil)`;
      await t`CREATE INDEX IF NOT EXISTS respuestas_resena ON respuestas (resena)`;
      await t`CREATE INDEX IF NOT EXISTS respuestas_autor ON respuestas (autor)`;
      await t`CREATE TABLE IF NOT EXISTS reportes (
        que text NOT NULL, id bigint NOT NULL, perfil bigint NOT NULL REFERENCES perfiles(id) ON DELETE CASCADE, creado timestamptz DEFAULT now(), PRIMARY KEY (que, id, perfil))`;
    });
  })().catch(e => { lista = null; throw e; });
  return lista;
}

export const recuenta = id => sql`UPDATE resenas r SET arriba = v.a, abajo = v.b, vistas = v.n
  FROM (SELECT count(*) FILTER (WHERE valor = 1)::int AS a, count(*) FILTER (WHERE valor = -1)::int AS b, count(*)::int AS n FROM votos WHERE resena = ${id}) v WHERE r.id = ${id}`;
export const recuentaResp = id => sql`UPDATE respuestas r SET arriba = v.a, abajo = v.b
  FROM (SELECT count(*) FILTER (WHERE valor = 1)::int AS a, count(*) FILTER (WHERE valor = -1)::int AS b FROM votos_resp WHERE respuesta = ${id}) v WHERE r.id = ${id}`;
