// Reseñas de la app: tablas y consultas que comparten la API (resenas.js) y los bots (bots.mjs).
// Un perfil es una persona (cuenta) o un bot. Los bots votan, publican y responden según lo que sienten por cada persona (opiniones).
import { sql, prepara } from './_base.js';
import { OLVIDO } from './_alma.js';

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
      // textos de bots: "sobre" es la persona de la que hablan y "tono" lo que sentían por ella al escribir (_alma.js)
      await t`ALTER TABLE resenas ADD COLUMN IF NOT EXISTS sobre bigint REFERENCES perfiles(id) ON DELETE CASCADE, ADD COLUMN IF NOT EXISTS tono text`;
      await t`ALTER TABLE respuestas ADD COLUMN IF NOT EXISTS sobre bigint REFERENCES perfiles(id) ON DELETE CASCADE, ADD COLUMN IF NOT EXISTS tono text`;
      await t`CREATE INDEX IF NOT EXISTS respuestas_creado ON respuestas (creado)`;
      const [{ hay }] = await t`SELECT to_regclass('opiniones') IS NOT NULL AS hay`;
      if (!hay) {
        // valor: lo que se ha ganado (+) o perdido (-) con ese bot · ref y voto: la última reseña que lo hizo cambiar de opinión
        await t`CREATE TABLE opiniones (
          de bigint NOT NULL REFERENCES perfiles(id) ON DELETE CASCADE, hacia bigint NOT NULL REFERENCES perfiles(id) ON DELETE CASCADE,
          valor real NOT NULL, ref bigint REFERENCES resenas(id) ON DELETE SET NULL, voto smallint NOT NULL DEFAULT 0, act timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (de, hacia))`;
        await t`CREATE INDEX opiniones_hacia ON opiniones (hacia)`;
        // empiezan con lo que ya habían votado: no conocen a nadie desde cero
        await t`INSERT INTO opiniones (de, hacia, valor, ref, voto) SELECT v.perfil, r.autor, greatest(-60, least(60, sum(v.valor) * 9)), (array_agg(r.id ORDER BY r.id DESC))[1], (array_agg(v.valor ORDER BY r.id DESC))[1]
          FROM votos v JOIN resenas r ON r.id = v.resena JOIN perfiles p ON p.id = v.perfil JOIN perfiles a ON a.id = r.autor WHERE p.bot AND NOT a.bot AND v.valor <> 0 GROUP BY v.perfil, r.autor`;
      }
      // votaciones: opciones [{ t, gana: fans | haters | todos }]. Se vota aparte de ↑/↓ y se puede cambiar
      await t`ALTER TABLE resenas ADD COLUMN IF NOT EXISTS opciones jsonb`;
      await t`CREATE TABLE IF NOT EXISTS elecciones (
        resena bigint NOT NULL REFERENCES resenas(id) ON DELETE CASCADE, perfil bigint NOT NULL REFERENCES perfiles(id) ON DELETE CASCADE, opcion smallint NOT NULL, PRIMARY KEY (resena, perfil))`;
      // para los avisos: tipo lazo (un bot cambió lo que siente por "para") o ambiente (para nulo: lo ven todos)
      await t`CREATE TABLE IF NOT EXISTS sucesos (
        id bigserial PRIMARY KEY, para bigint REFERENCES perfiles(id) ON DELETE CASCADE, tipo text NOT NULL, bot bigint REFERENCES perfiles(id) ON DELETE CASCADE, datos jsonb NOT NULL, creado timestamptz NOT NULL DEFAULT now())`;
      await t`CREATE INDEX IF NOT EXISTS sucesos_para ON sucesos (para, creado)`;
      // lo que los bots van a decir y cuándo.
      await t`CREATE TABLE IF NOT EXISTS planes (
        id bigserial PRIMARY KEY, bot bigint NOT NULL REFERENCES perfiles(id) ON DELETE CASCADE, resena bigint NOT NULL REFERENCES resenas(id) ON DELETE CASCADE,
        padre bigint REFERENCES respuestas(id) ON DELETE CASCADE, sobre bigint REFERENCES perfiles(id) ON DELETE CASCADE, directo boolean NOT NULL DEFAULT false,
        cuando timestamptz NOT NULL, intentos int NOT NULL DEFAULT 0)`;
    });
  })().catch(e => { lista = null; throw e; });
  return lista;
}

export const recuenta = id => sql`UPDATE resenas r SET arriba = v.a, abajo = v.b, vistas = v.n
  FROM (SELECT count(*) FILTER (WHERE valor = 1)::int AS a, count(*) FILTER (WHERE valor = -1)::int AS b, count(*)::int AS n FROM votos WHERE resena = ${id}) v WHERE r.id = ${id}`;
export const recuentaResp = id => sql`UPDATE respuestas r SET arriba = v.a, abajo = v.b
  FROM (SELECT count(*) FILTER (WHERE valor = 1)::int AS a, count(*) FILTER (WHERE valor = -1)::int AS b FROM votos_resp WHERE respuesta = ${id}) v WHERE r.id = ${id}`;

/** cambia lo que varios bots sienten por alguien. l: [{ de, d, voto }] */
export async function mueve(hacia, l, ref = null) {
  l = l.filter(x => String(x.de) !== String(hacia)); if (!l.length) return;
  await sql`INSERT INTO opiniones (de, hacia, valor, ref, voto) SELECT x.de, ${hacia}::bigint, x.d, ${ref}::bigint, x.voto
    FROM unnest(${l.map(x => String(x.de))}::bigint[], ${l.map(x => x.d)}::real[], ${l.map(x => x.voto || 0)}::smallint[]) AS x(de, d, voto)
    ON CONFLICT (de, hacia) DO UPDATE SET valor = greatest(-100, least(100, opiniones.valor * power(${OLVIDO}::float8, extract(epoch FROM now() - opiniones.act)::float8 / 86400) + EXCLUDED.valor)),
      ref = coalesce(EXCLUDED.ref, opiniones.ref), voto = CASE WHEN EXCLUDED.ref IS NULL THEN opiniones.voto ELSE EXCLUDED.voto END, act = now()`;
}
