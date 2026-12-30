# Acuérdate: notas para la IA

App Android de recordatorios (+ gym, mente, logros). Carpetas: `android/` (Java nativo), `www/` (pantalla en WebView), `nube/` (lo que bajan los celulares), `servidor/` (API de cuentas), `fuente/` (armadores y datos). Ver LEEME.txt.

## PENDIENTE: publicar las reseñas (nota de Kevin, 30-dic-2026, corregida)
- Actions está en cola por una falla de GitHub, no por la cuenta de Anuarsin ni por el código. GitHub confirmó a las 20:53 UTC que también afecta a las máquinas normales (`ubuntu-latest`) y que se recupera de a poco: https://www.githubstatus.com
- La primera versión de esta nota culpaba a la cuenta porque el mismo commit sí compiló en `kevvj/acuerdate`; eso solo muestra que el retraso no les pega a todos los repos por igual. No hay que tocar Billing ni ajustes.
- Qué hacer: esperar la compilación en cola (52839825992). No cancelarla ni lanzar otras: arma APK y pantalla juntas. No publicar a mano ni tocar `nube/`.
- Solo si GitHub da la falla por resuelta y sigue en cola: cancelarla, correr `gh workflow run apk.yml --ref main` y, si tampoco arranca, ahí sí mirar la cuenta.
- Listo cuando `nube/version.json` tenga apk 18 y web 47 o más. Entonces borrar esta sección.

## Cómo se publica (todo automático desde `main`)
- Cada push a `main` que toque la app es una **versión nueva**. Actions (`.github/workflows/apk.yml`) la publica sola en `nube/`; no hace falta correr `fuente/publicar.py`.
- Las versiones son **números** en `nube/version.json`, y solo suben:
  - cambia `www/` → `web` +1. La app baja la pantalla nueva y se recarga sin cerrarse.
  - cambia `android/` (o fotos de `www/gym/img`, cartas, letras, `fuente/apk.py`) → `apk` +1 (versionCode). Actions arma la APK firmada, la deja en `nube/` y en Releases; la app la baja por detrás mientras se usa (barrita arriba, `files/apk/`) y la instala la próxima vez que se abre o al volver tras 2 min fuera; se instala sin confirmar (Android 12+, desde la 2.ª vez) y se vuelve a abrir. Al abrir no espera a internet; los cambios de `www/` entran solos sin cerrar la app, cuando la persona lleva 3 s quieta (o al salir).
  - cambia otra cosa (`servidor/`, docs) → no sube ningún número.
- La app solo actualiza si el número del servidor es **mayor** que el suyo. Nunca bajar ni repetir números, ni editar `nube/` a mano en el mismo push (si el push trae `nube/`, Actions no publica).
- La firma de la APK sale de los secretos `ACU_KEYSTORE_B64` y `ACU_CLAVE`. Con otra llave, la APK no se instala encima.

## Servidor (cuentas y sincronización)
- API: `https://acuerdate.duckdns.org/api/` (`android/.../Cuenta.java`). Código en `servidor/` (Node + Postgres en Docker).
- Se despliega solo: el servidor revisa `main` cada 2 min y reconstruye si cambió `servidor/`.
- Ya no se usan Vercel ni Neon.

## Reseñas (`www/resenas.js`, `servidor/api/resenas.js`)
- La gente publica (texto + foto), vota ↑/↓ y responde. Los 1000 bots SOLO votan: nunca escriben, y siempre llevan la marca "Bot".
- `servidor/bots.mjs` (contenedor `bots`): la IA local (Ollama, red `wast_default` del servidor) lee cada reseña una sola vez: describe la foto (~3 min en CPU) y saca tema, tipo y apoyo. Con eso cada bot decide según sus gustos (`api/_bots.js`), sin IA. Pedirle votos persona por persona sale lento e ilógico (probado). Lo que los bots saben de la app está en `api/_lector.js` (SABEN): ponerlo al día cuando la app cambie. Fuera de tema, casi todos ignoran.
- Las respuestas también se votan ↑/↓ (`votos_resp`). La IA dice si la respuesta apoya, contradice o va aparte de la reseña; votan hasta 300 bots, solo los que ya vieron la reseña, y pesa lo que votaron en ella (`votaResp`). Los bots siguen sin escribir.
- Llegan de a poco: 15 % a los 10 min, 42 % a la hora, 83 % a las 6 h, 99 % al día, todos a los 3 días.
- En vivo: la pantalla pide solo los números (`vivo`) cada 3 s mientras se ven reseñas, y los bots entran cada 3 s.
- Con 3 reportes de personas distintas, una reseña o respuesta deja de verse.
- La app habla por `N.resenas` y elige fotos con `onShowFileChooser`: hace falta la APK que los trae; con una vieja sale "Falta actualizar".

## Diseño (dic 2026)
- `www/diseno.css` se carga al final y manda sobre `app.css`: lo visual nuevo va ahí. Se mantienen colores y logo. Letra única: Figtree (`www/letra/`, viaja con la pantalla; `www/fonts/` solo la usa `Isla.java`).
- Sin degradados. Tarjetas todas lisas del mismo color y los íconos sin fondo: el color va solo en el ícono o en un borde, y solo si dice algo (rojo = principal/urgente, verde = hecho, bronce = avance).
- La navegación es lo primero: cada sección se parte en pestañas (`segmentos()` en `www/ajustes.js`); las tarjetas del gym dicen su pestaña en `PARTES_GYM` y deben ser hijas directas de `#vGym`.
- Ajustes es una lista corta de temas (`AJ` en `www/ajustes.js`); cada tema abre su pantalla. Lo avanzado se esconde, no se quita.
- Toda hoja lleva X y toda contraseña el ojo: lo pone `abreHoja` solo. Halar para recargar: `www/halar.js`.
- Íconos de Fontfine: trazo fino en general; dos tonos (`icoDuo`, `www/duo.js`) en títulos, Ajustes y pestaña activa.

## Cómo trabajamos
- Temporal, mientras GitHub Actions falla: la app aparte "Acuérdate prueba" baja sola la pantalla de `dev` desde el servidor (`servidor/prueba.sh`, ruta `/prueba/`), en ~1 min. La app de verdad no pasa por ahí.
- Lo que se está haciendo va a la rama `dev` (no publica la app de verdad ni toca la API); cuando está probado pasa a `main`.
- Cambios en ramas y PR a `main`; Actions compila la APK en cada PR para ver que no se rompe.
