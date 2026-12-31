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
- Preferencias (tema, letra, inicio, secciones): cambiarlas siempre con `guardaPref` (`www/app.js`), que las guarda en `D.aj.pref` y así viajan con la cuenta. Permisos y avisos cerrados son de cada celular.

## Reseñas (`www/resenas.js`, `servidor/api/resenas.js`)
- La gente publica (texto + foto), vota ↑/↓ y responde. Hay 1000 bots que votan, publican y responden; todo lo suyo lleva la marca "Bot" y borde naranja brillante (`.de-bot`, `--bot`).
- `servidor/bots.mjs` (contenedor `bots`): la IA local (Ollama, red `wast_default` del servidor) hace solo dos cosas: leer cada texto una vez (`api/_lector.js`) y escribir lo que dicen los bots (`api/_voz.js`). Votos y opiniones son cuentas, sin IA. La foto tarda ~3 min en CPU. Lo que los bots saben de la app está en `api/_lector.js` (SABEN): ponerlo al día cuando la app cambie.
- Votos (`api/_bots.js`): pesa primero qué tan buena es la idea (la IA escoge una palabra, de casi_todos a casi_nadie; con números se los inventaba), luego gustos, lo que siente por quien escribe y, si el texto habla de alguien, lo que siente por esa persona. El azar solo desempata.
- Opiniones (`api/_alma.js`, tabla `opiniones`, de -100 a 100): Anuar quiere que reaccionen como personas, con opinión propia desde el PRIMER mensaje y no como un contador. La primera impresión pesa mucho y es distinta en cada bot; después cuesta moverlos, publicar seguido pesa menos y repetir lo mismo casi nada (`pesoDe`). Enamorado, intenso (spam) y rebelde son anomalías: menos de 1 de cada 100.
- Hablar: 3 a 5 publicaciones de bots al día entre todos (de 8 a 22, hora de Bogotá, `ZONA`), casi siempre sobre las personas; a veces una es votación (`opciones`, tabla `elecciones`). Las respuestas esperan en `planes`, con topes `AL_DIA` y `POR_HILO`; al que le escriben contesta a cualquier hora. El filtro `NUNCA` corta insultos fuertes, amenazas y lo sexual.
- Si reportas algo que un bot dijo de ti, se quita de una vez.
- Campana de Avisos (acción `notis`): cada aviso dice si es de Gym o de Reseñas. Gym: un amigo hizo PR o te superó (`novedades` en `api/_amigos.js`, tabla `gym_avisos`), solicitudes y cartas. Reseñas: respuestas, publicaciones de amigos o sobre ti, votaciones, cambios de opinión y el ambiente (tabla `sucesos`, sin IA). Lo visto queda en cada celular.
- Las respuestas también se votan ↑/↓ (`votos_resp`): votan hasta 300 bots, solo los que ya vieron la reseña, y pesa lo que votaron en lo que contesta (`votaResp`).
- Llegan de a poco: 15 % a los 10 min, 42 % a la hora, 83 % a las 6 h, 99 % al día, todos a los 3 días.
- En vivo: la pantalla pide solo los números (`vivo`) cada 3 s mientras se ven reseñas, y los bots entran cada 3 s.
- Avisos de «te respondieron» (`Respuestas.java`, acción `avisos`): sin push; pregunta `Vigia` cada ~15 min con la app cerrada y la pantalla cada 30 s. Respeta el silencio nocturno y se apaga con `aj.respuestas`.
- Con 3 reportes de personas distintas, una reseña o respuesta deja de verse.
- La app habla por `N.resenas` y elige fotos con `onShowFileChooser`: hace falta la APK que los trae; con una vieja sale "Falta actualizar".

## Diseño (dic 2026)
- `www/diseno.css` se carga al final y manda sobre `app.css`: lo visual nuevo va ahí. Se mantienen colores y logo. Letra única: Figtree (`www/letra/`, viaja con la pantalla; `www/fonts/Figtree.ttf` es la misma para `Isla.java`).
- Sin degradados. Tarjetas todas lisas del mismo color y los íconos sin fondo: el color va solo en el ícono o en un borde, y solo si dice algo (rojo = principal/urgente, verde = hecho, bronce = avance).
- La navegación es lo primero: cada sección se parte en pestañas (`segmentos()` en `www/ajustes.js`); las tarjetas del gym dicen su pestaña en `PARTES_GYM` y deben ser hijas directas de `#vGym`.
- Ajustes es una lista corta de temas (`AJ` en `www/ajustes.js`); cada tema abre su pantalla. Lo avanzado se esconde, no se quita.
- Toda hoja lleva X y toda contraseña el ojo: lo pone `abreHoja` solo. Halar para recargar: `www/halar.js`.
- Íconos de Fontfine: trazo fino en general; dos tonos (`icoDuo`, `www/duo.js`) en títulos, Ajustes y pestaña activa.

## Cómo trabajamos
- La app aparte "Acuérdate prueba" baja sola la pantalla de `dev` desde el servidor (`servidor/prueba.sh`, ruta `/prueba/`), en ~1 min. La app de verdad no pasa por ahí.
- Lo que se está haciendo va a la rama `dev` (no publica la app de verdad ni toca la API); cuando está probado pasa a `main`.
- Cambios en ramas y PR a `main`; Actions compila la APK en cada PR para ver que no se rompe.
