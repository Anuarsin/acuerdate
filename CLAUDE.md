# Acuérdate: notas para la IA

App Android de recordatorios (+ gym, mente, logros). Carpetas: `android/` (Java nativo), `www/` (pantalla en WebView), `nube/` (lo que bajan los celulares), `servidor/` (API de cuentas), `fuente/` (armadores y datos). Ver LEEME.txt.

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

## Cómo trabajamos
- Cambios en ramas y PR a `main`; Actions compila la APK en cada PR para ver que no se rompe.
