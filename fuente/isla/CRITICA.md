# Crítica de la isla (revisión hostil)

Material probado: `www/isla.*`, `isla-demo.html`, `Isla.java`, Motor y Pantalla. Pruebas propias en `fuente/isla/critica/`:
- `banco.html`: un celular de cualquier ancho con una **barra de herramientas real** (flecha atrás en x 4–52 dp). El iframe imita la ventana de Android.
- `ver.py`: 22 capturas de casos feos (`c01`–`c22`).
- `toques2.py`: 16 pruebas de toques, de las que fallan 9.
- `sinmov.py`: mide la confirmación con movimiento reducido.
- `amp-*.png` y `z-*.png`: recortes ampliados.

`python fuente/apk.py 10` **compila**. El primer intento dio un `WinError 5` pasajero y el segundo terminó bien.

Veredicto: **NO aprobado**. Hay 2 BLOCKER, 7 MAJOR y 18 MINOR.

---

## BLOCKER

### B1. La pastilla cerrada se estaciona encima del botón atrás/menú de cualquier app, sin límite de tiempo
- **Dónde:**
  - `Isla.java:218` pone la pastilla en x = 8 e y = barra + 4.
  - Mide 96–124 × 34 dp, así que ocupa x 8–104 e y barra+4…barra+38.
  - En casi toda app Android, la flecha atrás o el menú ☰ de la barra superior está en x 4–52 e y barra+4…barra+52.
- **Evidencia:**
  - `critica/c14-toolbar-mini.png`: tapa la flecha y el principio del título "Chat con Marta".
  - En `toques2.py` #1, un clic en la flecha atrás (28, 64) **abrió la isla** en vez de volver.
  - En `toques2.py` #11, la pastilla sigue ahí 27 s después, con `modo=mini`. No tiene cierre propio: solo se va con `salir()` cuando `tareas` queda vacía.
  - `tareas` son **todas** las vencidas (`Isla.java:108`), incluso las de hace días. Si tienes una tarea vieja atrasada, después de la primera alarma la pastilla tapa la flecha atrás de todas tus apps por horas.
  - La demo lo esconde: `isla-demo.html` deja 66 px vacíos arriba (`.app { padding: 66px … }`), así que la pastilla no tapa nada.
- **Por qué importa:** no puedes volver atrás ni abrir el menú en WhatsApp, Chrome o Ajustes mientras haya algo vencido. Es peor que la burbuja.
- **Arreglo:**
  1. Centrar la isla bajo la cámara (x = centro del recorte − w/2). Arriba al centro solo suele haber título, no botones, y además es lo que hace que parezca una isla.
  2. La pastilla cerrada se esconde sola a los 10–15 s. La próxima insistencia de Motor la vuelve a traer, y mientras tanto queda la notificación callada.
  3. Contar en la pastilla solo lo que avisó en este episodio, no lo vencido de días anteriores.

### B2. Zona muerta: la parte transparente de la ventana se come los toques
- **Dónde:**
  - La ventana abierta pide `M+W+26 × M+H+40` (`isla.js:226`), que el ancho de pantalla recorta a **393 × 177**, y la isla mide 369 × 129.
  - Cerrada pide 132 × 72 para una pastilla de 102 × 34 (`isla.js:227`).
  - Al nacer, la ventana mide 120 × 72 con `alpha = 0` (`Isla.java:176,188`): **invisible y tocable** hasta `listo()`, que puede tardar 1.5 s.
  - En `isla.js:418`, un clic fuera de `#isla` hace `return` sin más. `ACTION_OUTSIDE` solo llega para toques fuera del rectángulo.
- **Evidencia:**
  - `toques2.py` #1b: un toque 10 dp bajo la pastilla no llega a la app ni hace nada.
  - `toques2.py` #2: un toque 20 dp bajo la isla abierta no la cierra ni pasa a la app.
  - `c15-toolbar-abierta.png`: el rectángulo punteado tapa todo el ancho de la barra y media fila de la lista.
  - NOTAS dice "lo de fuera pasa a la app de abajo", y es falso. El brief (§0.3) pedía "keep the window tight".
- **Por qué importa:**
  - Con cada aviso, unos 32 dp bajo la isla, en todo el ancho, ignoran tus toques sin explicación durante 6 s.
  - Durante la confirmación (1.65 s, cápsula de 210–244 dp) siguen bloqueados los 393 × 177 dp.
  - Mientras está cerrada se bloquean 132 × 72 dp.
- **Arreglo:**
  - En reposo, la ventana mide exactamente la forma: cerrada 102 × 34, abierta W × H y confirmación cw × 56. El margen extra solo durante el resorte.
  - La sombra se dibuja dentro, o se usa `setElevation` nativo en la raíz.
  - Después de la confirmación, achicar la ventana a la cápsula.
  - Crear la ventana con `FLAG_NOT_TOUCHABLE` mientras `alpha = 0`, y quitarla en `listo()`.

---

## MAJOR

### M1. Se abre con la tarea equivocada: primero lo viejo, no lo que acaba de sonar
- **Dónde:** `isla.js:150` ordena por importante y luego por `cuando` ascendente. `llega()` muestra `tareas[0]` (`isla.js:248,470,473`).
- **Evidencia:** `capturas/05-abierta-3.png` muestra "Llamar a mamá · hace 22 min". "Sacar la basura" (hace 40 s), que fue la que sonó, queda escondida en "+2 más". Con una tarea de ayer, la isla se abre con "Era para las 9:00 a.m. · hace 1 día".
- **Por qué importa:** suena por A y te muestra B, así que el aviso no sirve.
- **Arreglo:** Motor pasa `ultimo: primero.id` en `estado()`. JS lo pone primero en `llega()` y deja el resto en el orden actual.

### M2. El botón del medio dice "En eso" en 360 dp, el ancho por defecto de los Galaxy S
- **Dónde:** `isla.js:189-190` y la grilla `auto minmax(0,1fr) auto`.
- **Evidencia:**
  - `c01-360-abierta.png` y `c03-360-largo-imp-3.png` dicen "En eso". Salta directo de "Ya lo estoy haciendo" a "En eso", porque "Lo estoy haciendo" tampoco cabe en 133 px.
  - Con letra al 130 %, en curso dice "**Sigo**" (`c10`).
  - En 393 cabe con **0 px** de sobra (`hacSW 166 = hacCW 166`). Cualquier diferencia de métrica del WebView lo voltea.
- **Por qué importa:** "En eso" y "Sigo" no se entienden. Es la acción principal de la app.
- **Arreglo:** usar una etiqueta corta que siempre quepa ("Ya empecé" / "Sigo en eso"), o achicar "Hecho" a un ícono ✓ de 52 dp con `aria-label`. No degradar el texto a algo sin sentido.

### M3. "Hecho" no se puede deshacer
- **Dónde:** `confirmar()` en `isla.js:301`. Durante `confirma` los toques se ignoran (`isla.js:420`).
- **Evidencia:**
  - "Hecho" es el botón blanco, el más grande y el primero de la fila, justo donde empieza el gesto de deslizar.
  - La app ya tiene "Deshacer" (`app.js:469-490`) y Motor tiene `quitarPremio` (`Motor.java:358`).
- **Por qué importa:** un toque sin querer saca una tarea no repetida de pendientes, y no se puede revertir desde la isla.
- **Arreglo:** la cápsula muestra "Deshacer" a la derecha durante 4 s. Agregar `accion(id,"deshacer")` en el puente: restaurar el JSON previo y llamar a `quitarPremio`.

### M4. Con movimiento reducido, la confirmación dura 0.25 s
- **Dónde:** `espera = ms => … quieto() ? Math.min(ms, 400) : ms` (`isla.js:230`) aplicado a `espera(1650)` (`isla.js:314`).
- **Evidencia:** según `sinmov.py`, con `sinmov` la cápsula es legible de 160 a **415 ms**. Sin él, de 353 a 1653 ms.
- **Por qué importa:** quien tiene las animaciones desactivadas (accesibilidad, Xiaomi, opciones de desarrollador) nunca alcanza a leer "Te aviso a las 4:07 p.m.".
- **Arreglo:** el tope de `espera` no debe aplicarse a los tiempos de lectura. Usar `setTimeout(…, 1650)` fijo en `confirmar`, o incluso 2000 ms.

### M5. La acción bloquea el hilo de JS antes de animar
- **Dónde:** `actuar()` llama a `N.accion` de forma síncrona (`isla.js:408`) **antes** de `confirmar()`.
- **Evidencia:** en Java, `Motor.accion` hace todo esto dentro de `synchronized(Datos.class)`, mientras el JS espera:
  - lee el JSON (`Datos.leer`)
  - lo guarda (`Datos.guardar`)
  - cancela la notificación
  - llama a `reprogramar`, que lee otra vez, hace IPC con AlarmManager y repasa las notificaciones
  - llama a `Isla.refrescar`, que vuelve a leer en `estado()`

  Además, si una alarma tiene el candado, también espera a que la suelte. La medición de "0 cuadros perdidos" no pasa por este camino.
- **Por qué importa:** el toque en "Hecho" es el momento clave, y el botón se congela en `scale(.96)` justo ahí.
- **Arreglo:**
  1. `confirmar(tipo, puntos(t).g, t)` primero.
  2. `requestAnimationFrame(() => setTimeout(() => N.accion(...)))`.
  3. Corregir los puntos con `refresca` o un callback `puntosReales(g)`.

  En Java, la acción puede ir a un `Executor`.

### M6. La sombra queda recortada en recto por el borde de la ventana: el "PNG mal recortado"
- **Evidencia:**
  - `critica/amp-01-cerrada.png` (diferencia ×25): hay un rectángulo duro a la derecha y abajo de la pastilla. Abajo pasa de 241 a 244 en un píxel, en línea recta.
  - `critica/c06b-url.png` / `amp-c06b-url.png`: si `llega()` repinta la **misma** tarea con un título más alto, H pasa de 129 a 152. La forma crece, pero `isla.js:473-475` nunca llama a `ventanaAbierta()`, y la sombra oscura se corta en una línea horizontal a 17 dp bajo la isla.
  - En el pico del rebote (h = 132) también se corta en reposo abierto.
- **Por qué importa:** es exactamente la queja del usuario.
- **Arreglo:**
  - Darle a la ventana un margen de al menos `offset + blur + rebote` (unos 48 dp abajo y 24 a los lados) solo mientras anima. Ver B2.
  - En `llega` y `refresca`, cuando cambia H, llamar a `ventanaAbierta()` antes de `mover`.
  - O reemplazar la sombra CSS por una de 2 capas más corta (`0 6px 16px -6px`).

### M7. El respaldo por tiempo abre la pantalla completa mientras usas el celular
- **Dónde:** `ESPERA_LISTO = 1500` y `tarde` → `respaldo()` → `Pantalla` (`Isla.java:52,206,210,293`).
- **Evidencia:** cada episodio crea un WebView nuevo (0.3–0.6 s en frío, según las propias NOTAS). A eso se suma `isla.html` vía `Nube.servir` y Bricolage.ttf de **408 KB**, más hasta 700 ms de espera de letras (`isla.js:567-570`). Todo eso tiene que entrar en 1.5 s. En un celular modesto, o con el renderer recién matado, se pasa.
- **Por qué importa:** lo que la isla debía evitar, que te saquen de la app, pasa justo en los celulares lentos. Además, si `listo` llega tarde se ignora y el sonido ya sonó.
- **Arreglo:**
  - Subir a 3 s.
  - El respaldo debe ser republicar la notificación en `CANAL_AVISO` (heads-up), no `Pantalla`.
  - Precargar o calentar el WebView una vez por proceso.

---

## MINOR

1. **El rebote casi toca el borde de la pantalla.** En el pico, el borde derecho queda en **391.4 de 393** y en **356.7 de 360** (`toques2.py` #9: `mw` 383.4 y 348.7). Los 8 dp de aire desaparecen y la sombra la recorta la pantalla. Arreglo: ζ del ancho a 0.78, o W = ancho − 32.
2. **La fila de arriba pierde el dato útil.** "Importante · Era para las 4:53 p…." (`c03`), "Importante · Empezaste a las…" (`c19`) y "hace 1…" con letra al 130 % (`c10`): en 360 se pierde el "hace X". Arreglo: con importante o +N, usar la forma corta "Importante · hace 5 min".
3. **Interlineado al 130 %.** `setTextZoom` agranda la letra pero no el `line-height: 23px`: el título queda en 24.7/23 y las líneas se tocan (`z-c09-titulo.png`). Arreglo: `line-height: 1.2` sin unidades.
4. **`refresca` no repinta una tarea editada.** Si cambias el título en la app, la isla abierta sigue mostrando el viejo (`toques2.py` #12; `isla.js:153,487`). Arreglo: llamar a `pintar()` o `cambiarEnVivo()` si cambió `t`, `imp` o `empezo`.
5. **La "×" de la fila de Luego parece "descartar"**, pero solo vuelve (`isla.html:43`). Arreglo: un ícono ‹ con "Volver", o "Cancelar".
6. **La pastilla cerrada es ambigua.** "5 min" no dice si falta o ya pasó, y en curso dice "12 min" en gris. Además mide 34 dp de alto, menos que 44, y los toques en el margen de la ventana se ignoran. Arreglo: "hace 5 min" o "+5 min", y un área de toque de 44 dp alrededor (ver B2).
7. **Tocar la pastilla no da respuesta visible.** No tiene estado `:active`, y antes de moverse espera un viaje ida y vuelta a Java (`await ventanaAbierta()`, `isla.js:272`). En la PC son 49 ms; en el celular no está medido. Arreglo: `scale(.96)` al apoyar el dedo, y empezar el resorte en paralelo con la ventana ya grande.
8. **Deslizar hacia abajo desde un botón lo activa con el ratón** (`toques2.py` #8: marcó Hecho). En táctil, Chrome probablemente cancela el toque, pero no está probado en el celular. Arreglo: si |dy| > 8 en cualquier dirección, `suprimirClic`.
9. **Textos.**
   - "Terminado. Bien ahí" es jerga rioplatense o chilena.
   - "Listo · Lo quité de tus pendientes" es falso para las repetidas: Motor solo salta esa vez (`Motor.java:297`).
   - Lo vencido de días anteriores no lleva fecha ("Era para las 9:00 a.m. · hace 2 días"), cuando Motor sí la pone ("del 7 de dic").
10. **El simulador no se comporta como el celular.**
    - `accion` devuelve `g+1`: la vista previa dice "+24" y la confirmación "+25 puntos" (`c22`, `capturas/12-confirma-hecho.png`).
    - `tamano` responde en 16 ms.
    - La demo manda `fuera()` con cualquier toque en la app, y en Android no llega para toques dentro de la ventana.
    - Tiene como mucho 3 tareas y ninguna vieja.
    - La app de la demo no tiene nada arriba.

    Las pruebas en verde ocultan B1, B2 y M1.
11. **API 28–29 ignora el recorte de la cámara.** `colocar()` corre antes de `addView` (`Isla.java:190`) y lee `raiz.getRootWindowInsets()`, que todavía es null (`:236`). Con la cámara arriba a la izquierda, la isla queda encima.
12. **Carrera al cerrar.** JS llama a `N.cerrar()` y Java encola `quitarYa`. Si en ese momento una alarma ya encoló `llegar()`, la isla nueva aparece y se destruye: suena, pero no muestra nada (`Isla.java:71,356`). Arreglo: un contador de episodio, o que `cerrar` no quite la ventana si hay `porLlegar` o vencidas nuevas.
13. **La vibración ignora el modo silencio.** `Vibrator.vibrate` sin `AudioAttributes` (`Isla.java:371`) vibra 2.4 s aunque el celular esté en silencio. Ya pasaba con Burbuja. Arreglo: usar `USAGE_NOTIFICATION` y no vibrar con `RINGER_MODE_SILENT`.
14. **TalkBack lo anuncia dos veces:** `announceForAccessibility` (`Isla.java:274`) más `role="alert"` / `aria-live="assertive"`. Dejar uno de los dos.
15. **De lado y al girar.**
    - `tamano` limita el alto a la mitad de la pantalla (unos 196 dp de lado), así que un título de 2 líneas al 130 % queda cortado.
    - Al girar con la isla abierta cambia `--W` pero `F.w` no: el contenido y la forma quedan de anchos distintos.
16. **El WebView vive mientras exista la pastilla cerrada,** que puede ser por horas (ver B1). Son decenas de MB más un `setInterval` de 30 s.
17. **El reloj de "Luego" se lee como "!" cerca de las 6:00** (`z-reloj.png`, 5:59 p.m.), porque las manecillas quedan alineadas.
18. **El hilo sobresale de la columna.** Su borde izquierdo está en x 19.7, contra 22 de los botones y 23.3 de la "T" del título (`05-abierta-3`).

---

## Lo que sí está bien (verificado)
- Compila con `--release 8`. Todas las APIs por encima de 26 están protegidas (`createWindowContext`, `WindowInsets.Type`, `CONFIRM`, `createPredefined`, `DisplayCutout`).
- Hilos:
  - El puente usa `UI.post`.
  - Receptor corre en su propio hilo, y el hilo principal nunca espera a quien tiene `Datos.class`, así que no hay bloqueo mutuo.
  - Todas las llamadas a WindowManager tienen try/catch.
  - El orden es `removeView` y después `destroy`.
- El doble toque en Hecho marca una sola vez.
- A los 150 ms de abrirse no hay botones invisibles que se puedan tocar.
- Una tarea nueva durante la confirmación se abre después.
- Mantener el dedo encima la deja abierta.
- Deslizar hacia arriba desde Hecho no lo marca.
- Los tipos `hecho`, `haciendo`, `p15` y `p60` coinciden con `Motor.accion`. `nohare` no se puede alcanzar desde la interfaz.
- No hay sonido doble, porque el canal "callado" es LOW.
- Cuando no queda nada, la isla se va (`salir` → `cerrar`, con el seguro de 6 s).
- El emoji, el título de 1 letra, la URL sin espacios y 13 tareas se ven bien (`c04b`, `c05b`, `c06b`, `c08`).

---
---

# v2: segunda revisión

Lo que corrí yo mismo:
- `apk.py 10`: compila.
- `toques2`: 11 de 16. Fallan #1, #1b, #2, #3b y #13.
- `toques3`: 34 de 34.
- `ver`: 22 casos sin errores de JS.
- `ver2`: 32 casos, y el script dice "0 con problemas".
- `sinmov`: la confirmación se lee de 157 a 2011 ms.
- `probar`: M6 con 168 cuadros (peor 0 de 255) y 0 cuadros perdidos.

Pruebas nuevas en `critica/toques4.py`: **4 de 11 bien**. Capturas en `critica/v2c/`. Las capturas de la v1 se guardaron en `critica/v1/`.

## ¿Son legítimos los cambios de toques3?
- **#1 (flecha atrás a los 10.8 s):** legítimo, por la decisión del líder (arriba ≤ 10 s). Lo verifiqué: a los 10.8 s la ventana es `[0,292,30,64]` y la app recibe el toque.
- **#1b:** más estricto que antes. Mide `elementFromPoint` en lugar del `False` fijo que tenía yo.
- **#2:** legítimo. `banco2` imita bien `ACTION_OUTSIDE`: el `pointerdown` en el teléfono, fuera del iframe, manda `fuera`. Además exige las dos cosas: que el toque llegue a la app y que la isla se cierre.
- **#3b (4.4 s):** legítimo, por la decisión de Deshacer de 4 s. Agrega la prueba del segundo toque.
- **#10:** más estricto que antes.
- **Un cambio que no está marcado con `# CAMBIO:`: #13 cambió de métrica.** toques2 medía cuándo **empieza a abrirse** la forma, y da **52 ms**: falla contra < 50. toques3 mide la escala .96 del `pointerdown`, que da 7 ms. Esa es la respuesta al dedo, que es válida para m7, pero no mide lo mismo. Hay que conservar las dos.
- **#9:** usa un umbral de +6 px para la sombra, que se extiende unos 7. Es algo laxo, pero `probar.py` M6 lo cubre por píxeles.

## Arreglos de la v1 que verifiqué
- **B1, B2, M1, M2, M4, M5, M6 (en reposo y en transiciones), M7 (3 s y heads-up), m1–m4, m6–m18:** están, con dos salvedades:
  - el sonido doble del respaldo (V3)
  - la cápsula de 130 % a 360 dp (V4)
- **APIs nuevas:** están protegidas. `setSystemGestureExclusionRects` (29) y `getDisplayCutout` dentro de `>=28 && <30`; `vibrate(effect, AudioAttributes)` es de API 26.
- **Ejecutor:** es de un solo hilo, así que `accion` y luego `deshacer` corren en orden FIFO. La copia para deshacer y la acción se hacen bajo `Datos.class`. No hay bloqueo mutuo.

## MAJOR (nuevos en v2)

### V1. Deshacer es frágil: si no lo aciertas por 4 dp, lo pierdes
- **Dónde:**
  - `isla.css:118` le da `height: 36px` al botón.
  - `isla.js` (manejador de clic, modo `confirma`): cualquier toque en la cápsula que no sea el botón hace `seguir()`, que abre la siguiente y destruye el Deshacer.
  - Durante los primeros 450 ms se traga **cualquier** toque, también el de Deshacer.
- **Evidencia:**
  - toques4 A1: el alto es 36, menos que 44.
  - toques4 A2: un toque 4 dp debajo del botón deja `modo=abierta` con la siguiente tarea, y el Deshacer desaparece.
  - toques4 B: un Deshacer tocado a los 400 ms se ignora.
  - Captura: `v2c/d1-deshacer.png`.
- **Por qué importa:** el "¡uy!" llega justo en el primer medio segundo, y con el pulgar apurado. La red de seguridad que se pidió como decisión M3 falla en el uso real.
- **Arreglo:**
  - Que toda la mitad derecha de la cápsula sea Deshacer, con un mínimo de 44 × 56.
  - Que tocar el resto de la cápsula **no haga nada** durante los 4 s.
  - Que el filtro del doble toque solo ignore un segundo toque en las coordenadas del botón Hecho, no a Deshacer.

### V2. La pestaña le roba el gesto "atrás" del sistema durante 30 min, y empujarla para cerrarla la abre
- **Dónde:**
  - `Isla.java:443-449` excluye el rectángulo de 30 × 64 del gesto atrás.
  - `isla.js` (`suelta`): en la pestaña, `dx > 10` hace `volver()`.
  - `OLVIDO = 30 min`.
- **Evidencia:**
  - toques4 D: deslizar desde x=1 hacia la derecha a la altura de la pestaña **abre la isla**. Con la exclusión puesta, el sistema no ve ese gesto como "atrás".
  - toques4 E: empujar a la izquierda desde la parte visible (x 0–10) solo permite dx ≥ −8. El umbral del gesto es 8 y el de cerrar es −10, así que cuenta como toque y la **abre**.
- **Por qué importa:**
  - Durante 30 minutos, en una franja de 64 dp a la izquierda, a media altura, "atrás" no funciona.
  - El gesto que se documenta para quitarla hace lo contrario.
- **Arreglo:**
  - No excluir del gesto atrás. La pestaña se abre con un **toque**, que el sistema no roba.
  - Para quitarla: un toque largo, o el umbral `dx < −4` con la pestaña asomando 14 dp.
  - O que deslizar hacia arriba sobre la pestaña la cierre.

### V3. El respaldo suena dos veces y puede volver a sonar fuera de horario
- **Dónde:**
  - `Isla.sonar` suena al instante.
  - A los 3 s, `tarde` llama a `respaldo()`, y `Motor.respaldoIsla` llama a `avisar(…, burbuja=false)` en `CANAL_AVISO`/`CANAL_IMP` (HIGH, con sonido y vibración del canal). Es un **segundo sonido y una segunda vibración** (`Motor.java:226-239`; NOTAS, riesgo 5, lo admite).
  - Si `crear()` lanza una excepción (`Isla.java:92`), los dos sonidos se **superponen**.
  - `onRenderProcessGone` (`Isla.java:184`) llama a `respaldo` aunque la isla lleve 25 min en la pestaña, porque el sistema suele matar el renderer por memoria. Eso da un heads-up **con sonido** fuera del calendario de Motor.
  - Si `ultimo` ya está hecho, `respaldoIsla` toma **cualquier otra** vencida (`Motor.java:231`) y la hace sonar.
- **Arreglo:**
  - Un canal HIGH **sin sonido ni vibración** ("Recordatorios (respaldo)") o, en API 31+, `setSilent(true)`, para un respaldo que ya sonó.
  - En `onRenderProcessGone`, si pasaron más de 5 s desde `sonar`, no avisar con sonido. Basta reponer la notificación callada.
  - No cambiar a otra tarea.

### V4. La cápsula de Hecho se sale de la pantalla a 360 dp con letra al 130 %
- **Evidencia:** `critica/v2/c27-deshacer-360-zoom130.png`. `confW = 357` en x = 8 da un borde derecho en 365, pero la pantalla mide 360. La punta redonda derecha y el aire de "Deshacer" quedan cortados por el borde de la pantalla: es otra vez el "PNG mal recortado". `ver2.py` dijo "0 con problemas", porque solo revisa botones y textos cortados por dentro.
- **Arreglo:** limitar `confW ≤ W`. Si no cabe, quitar la segunda línea ("Llevas 4 días seguidos") o pasar a "+24" con Deshacer como ícono ↶ de 44. Agregar a ver2 la comprobación `x + confW ≤ ancho − 8`.

## MINOR (nuevos en v2)
1. **Deshacer no deshace la racha.** `Motor.quitarPremio` no revierte `racha`, `ultDia` ni `mejor`, que `premiar` sí sube, así que una racha puede quedar inflada un día. Tampoco vuelve a publicar la notificación que `Motor.accion` canceló: la tarea queda pendiente sin aparecer en la barra hasta la próxima insistencia. El simulador copia el mismo error.
2. **Si Deshacer falla (`ok=false`, por ejemplo si la borraste en la app), la isla queda rota.**
   - JS ya la reabrió de forma optimista.
   - `deshecho` → `aplicar` deja `actual=null` y devuelve false, así que no se repinta.
   - La isla muestra una tarea que no existe y "Hecho" no hace nada (`actuar` sale si `!actual`).
   - Después queda una pastilla o pestaña vacía, o `seguro` la arranca de golpe.

   Arreglo: si `!ok`, llamar a `refresca` con el estado y cerrar o pasar a la siguiente.
3. **La pestaña se come toques sin verse.** Su ventana mide 30 dp, pero solo se ven 10 (`TAB.w=30`, `oculto=10`): quedan **20 × 64 dp invisibles** que tapan, por ejemplo, el avatar de un chat durante 30 min (toques4 F). Arreglo: una ventana de 18–20 dp, que asome 12–14.
4. **La pastilla cerrada creció.** "hace 5 min" la lleva a 137 dp (antes 102), así que durante los 10 s tapa la flecha **y** el principio del título (`critica/c14-toolbar-mini.png`). Además, los 10 dp de margen bajo la pastilla abren la isla cuando el toque iba para la app.
5. **`refresca` se ignora mientras hay acciones en vuelo** (`if (enVuelo) return`). La lógica que mueve la ventana cuando cambia `geo` solo vive en `refresca`. Si giras el celular durante una acción, `hecha` aplica el `geo` nuevo pero no mueve la ventana.
6. **El hilo principal espera el candado.** `llegar()`, `seguro`, `onConfigurationChanged`, el listener de insets y `respaldoIsla` toman `Datos.class` en el hilo principal mientras `FONDO` lo tiene durante `Motor.accion` (leer, guardar, `reprogramar`). Es disco en el hilo de la interfaz de la app. Arreglo: calcular `estado()` en `FONDO` y publicar el resultado.
7. **"+N más" cambia de comportamiento sin avisar.** En la última reciente abre `Pantalla` a pantalla completa y mata la isla, cuando esa ficha antes pasaba a la siguiente. Arreglo: cambiar el texto ("+4 anteriores ›") o abrir la app en la lista.
8. **toques3 #13 cambió de métrica** (ver arriba). El inicio real de la apertura da 52 ms en toques2.

## Veredicto v2: **NO aprobado**
Hay 0 BLOCKER, **4 MAJOR** (V1–V4) y 8 MINOR nuevos.
