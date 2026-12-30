# Acuérdate: notas para la IA

App Android de recordatorios (+ gym, mente, logros). Carpetas: `android/` (Java nativo), `www/` (pantalla en WebView), `nube/` (lo que bajan los celulares), `servidor/` (API de cuentas), `fuente/` (armadores y datos). Ver LEEME.txt.

## PENDIENTE para el Claude de Anuarsin: Actions no arranca en este repo (nota de Kevin, 30-dic-2026)
- Qué pasa: desde el 30-dic (18:38 UTC) toda compilación se queda en "Queued" y nunca recibe máquina. La última que salió bien fue el 27-dic. Por eso las reseñas (PR #30 y #31, ya en `main`) no han llegado a la app: `nube/` sigue en web 46 / apk 17.
- No es el código: el mismo commit (`feae521`) en `kevvj/acuerdate` arrancó en segundos y armó la APK en 26 s. Todo apunta a algo de la cuenta o de los ajustes del repo; GitHub no muestra el motivo.
- Qué revisar con la cuenta de Anuarsin (Kevin no tiene permiso): avisos o correos de GitHub, Settings > Billing de la cuenta, Settings > Actions del repo, y si se cambió algo ahí entre el 27 y el 30-dic.
- Al arreglarlo: si la compilación #68 no arranca sola, cancelarla y correr `gh workflow run apk.yml --ref main` (arma APK y pantalla juntas). No publicar a mano ni tocar `nube/`.
- Listo cuando `nube/version.json` tenga apk 18 y web 47 o más. Entonces borrar esta sección y contar aquí o en el PR #31 qué era.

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
- Llegan de a poco: 15 % a los 10 min, 42 % a la hora, 83 % a las 6 h, 99 % al día, todos a los 3 días.
- En vivo: la pantalla pide solo los números (`vivo`) cada 3 s mientras se ven reseñas, y los bots entran cada 3 s.
- Con 3 reportes de personas distintas, una reseña o respuesta deja de verse.
- La app habla por `N.resenas` y elige fotos con `onShowFileChooser`: hace falta la APK que los trae; con una vieja sale "Falta actualizar".

## Cómo trabajamos
- Cambios en ramas y PR a `main`; Actions compila la APK en cada PR para ver que no se rompe.
