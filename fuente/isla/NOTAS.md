# La isla: notas de diseño e implementación (v3)

Reemplaza a `Burbuja.java` (el círculo rojo con "!"). Es una pastilla negra arriba a la izquierda, debajo del
reloj, que se abre con un resorte cuando toca hacer algo y estás usando el celular. Si la ignoras, a los 10 s se
mete en una **pestañita en el borde izquierdo** y deja libre la barra de herramientas de la app.

v2 responde a la primera revisión de `CRITICA.md` (2 BLOCKER, 7 MAJOR, 18 MINOR) y v3 a la segunda (sección "v2": 4 MAJOR, 8 MINOR). Las dos tablas de resolución están al final.

## Archivos

| Archivo | Qué es |
|---|---|
| `www/isla.html`, `www/isla.css`, `www/isla.js` | La isla: forma, contenido, resortes, gestos, pestaña, ventana ajustada y simulador para la PC |
| `www/isla-demo.html` | Un celular de mentira (393 × 852) con barra de herramientas, la ventana en (x, y) como Android y 32 ms de latencia. **No se usa en el celular** |
| `android/.../Isla.java` | Ventana superpuesta + WebView transparente + puente; acciones en segundo plano; Deshacer; respaldo con aviso normal |
| `android/.../Motor.java` | `alarma0` → `Isla.mostrar(c, fuerte, idQueSonó, idsAvisadasEnEstaTanda)`; nuevo `respaldoIsla(c, id)`; `reprogramar` → `Isla.refrescar` |
| `android/.../Pantalla.java` | `Isla.quitar()` |
| `android/.../Burbuja.java` | **Borrado** |
| `fuente/isla/probar.py` | Capturas a 3x + **revisión automática de bordes duros (M6)** + medición de cuadros |
| `fuente/isla/toques.py` | Toques reales sobre la demo |
| `fuente/isla/critica/banco2.html`, `toques3.py`, `ver2.py` | Copias corregidas del banco y las pruebas de la crítica (ver "Pruebas de la crítica") |

`python fuente/apk.py 10` compila.

## Estados

```
nada ─llega→ mini ─(auto)→ abierta ─(6 s / 4 s, tocar fuera, deslizar ↑)→ mini ─10 s / deslizar ↑→ borde
                             │                                                  ↑                     │
                             └─ acción → confirma ─(2 s · Hecho 4 s)→ siguiente o salir             │
   borde ─tocar, o llega otra insistencia→ abierta (arriba)          (jalarla NO hace nada: es el "atrás" del sistema) │
   borde ─toque largo (0.5 s), empujarla ←, o 30 min→ se desvanece y cerrar(ep) ←───────────────────────────────────┘
```

- **Arriba (mini, abierta, confirma):** la isla vive en x = 8 dp, y = barra de estado + 4 dp, o a la derecha del
  recorte de la cámara.
- **Borde:** una forma negra de 20 × 46 dp con una rayita roja del hilo que respira. Asoma **10 dp** desde el borde
  izquierdo, centrada a **38 % del alto** de la pantalla, lejos de las barras de arriba y de los botones de abajo.
  La ventana mide **16 × 58**: lo visible + 6 dp de margen para el dedo (nada de franja invisible grande).
  - **Sin exclusión de gestos:** el "atrás" del sistema (deslizar desde el borde hacia adentro) sigue funcionando
    encima de la pestaña. Por eso jalarla no la abre.
  - **Tocarla** la trae abierta arriba. Si llega otra insistencia, sale sola.
  - **Toque largo (0.5 s)** o empujarla hacia el borde: un toque háptico corto y se desvanece. A los 30 min, igual.
- **Qué cuenta:** solo las vencidas de las **últimas 24 h** o que **sonaron en esta tanda** de Motor (`recientes`).
  Las más viejas solo se cuentan (`viejas`) y suman en "+N más". Al llegar a la última reciente, "+N más" abre la
  pantalla completa con la primera vieja.
  La ficha dice entonces **"+N más · ver todo"**, para que se sepa que abre la app.
- **Lo que acaba de sonar va primero** (`ultimo`). El resto sigue el orden: lo importante primero, después lo más atrasado.

## Decisiones de diseño

- **Negro puro, sombra corta.** `0 3px 7px -3px rgba(0,0,0,.42), 0 1px 2px rgba(0,0,0,.22)` más el filo de luz
  interior de 0.5 px (rojo si es importante). Cabe entera en el margen de la ventana: 6 dp a los lados, 4 arriba y
  10 abajo. Ya no hay sombra larga que cortar.
- **El hilo rojo es el ancla** entre estados: se queda quieto mientras la isla crece desde él. Cerrada respira, con un
  brillo que lo recorre; abierta queda pleno. Al confirmar cede su lugar al ícono, y al irse al borde se recoge en él.
- **Cerrada (≈ 100 dp: 109 con "5 min", 111 con "en curso", 80 con varias):**
  - Un relojito y "5 min" / "2 h"; o "ahora", o "en curso", sin reloj.
  - Rojo claro si ya pasó.
  - Con varias, un número en un círculo rojo.
  - Sombra mínima (`.chica`), así la ventana solo deja 3 dp a la derecha y 4 abajo.
- **Abierta:**
  - Fila de arriba: se usa la versión más larga que **quepa**, sin "…" a mitad de dato:
    - "Era para las 3:52 p.m. · hace 5 min" → "3:52 p.m. · hace 5 min" → "hace 5 min"
    - días anteriores: "Era para el 7 de dic · hace 2 días"
    - "**Importante** ·" va delante, y se quita si no cabe.
  - Título: Bricolage 650 19 px / **1.22** (crece con la letra del sistema), hasta 2 líneas.
  - Botones fijos, que caben a 360 dp con letra al 130 %:
    - normal: `✓ Hecho` · `Ya empecé` · `Luego`
    - en curso: `✓ Terminé` · `Sigo en eso` · `Luego`
  - **Luego** cambia la fila por `En 15 min` · `En 1 hora` · `‹` (Volver).
- **Confirmación (cápsula de 56 dp, radio 28):**
  - **Hecho:**
    - disco verde con el check
    - el texto dice "¡Hecho!" hasta que Motor responde, y después "+24 puntos" con "Llevas 4 días seguidos" / "Una cosa menos"
    - en curso: "Terminado. ¡Bien!"
    - si Motor dio 0 puntos, "Listo · Ya estaba marcada", sin Deshacer
    - **Deshacer** durante **4 s**, con una rayita que se acaba. El botón mide todo el alto de la cápsula (56 dp) y
      **toda la mitad derecha** de la cápsula cuenta como Deshacer, desde el primer cuadro (el filtro del doble toque
      no lo afecta). Tocar la otra mitad no hace nada durante esos 4 s.
    - si Motor responde tarde (> 150 ms, ya se lee la cápsula), "¡Hecho!" se queda en vez de cambiar a la vista
    - si Deshacer falla (la borraste en la app, por ejemplo): "No se pudo deshacer · Ya no estaba en tus pendientes"
      2 s, y sigue con la próxima o se va
  - **Ancho:** nunca más que la pantalla − x − 8. Si no cabe, sin la segunda línea; si aún no, con "…".
  - **Ya empecé:** el hilo que se anuda, "¡Dale!" y "Te pregunto a las 4:52 p.m.".
  - **Luego:** un temporizador cuyo arco llena un cuarto (15 min) o la vuelta entera (1 hora), con punto central.
    Reemplaza al reloj, que de 5:59 a 6:00 se leía como "!".
  - **Ya no lo haré:** "Me la salto solo esta vez" si se repite; si no, "La quité de tus pendientes".
  - **Tiempo de lectura fijo** (`setTimeout`), también con movimiento reducido: 2 s, y 4 s para Hecho. Si llega otra
    durante la confirmación, se muestra a los 1.5 s de lectura.
- **Movimiento (resortes en forma cerrada, interrumpibles conservando la velocidad):**
  - Abrir: ancho 0.50 s / ζ **0.76** (el pico queda ≤ W + 6 y deja ≥ 8 dp hasta el borde de la pantalla); alto
    0.55 / ζ 0.74. El contenido entra a los 90 ms con desenfoque y escala, y los botones se pueden tocar a los 230 ms.
  - Cerrar: primero el contenido (130 ms) y después la forma (0.40 / ζ 0.90).
  - Al borde: la pastilla se recoge en el hilo (escala .55, se desvanece) y, ya invisible, la ventana pasa al borde
    y la pestaña entra deslizándose (ζ 0.7). Vuelta: la pestaña se mete (ζ 1) y la isla aparece arriba.
  - Al apoyar el dedo en la pastilla: escala .96 al instante (respuesta visible en el primer cuadro), y la ventana
    empieza a crecer en paralelo por si es un toque.
  - El contenido nunca se estira: está maquetado a su ancho final y la forma negra solo lo recorta.
- **Movimiento reducido:** ζ 1 y 0.26 s, sin desenfoque, brillo ni respiración. Los tiempos de lectura no cambian.
- **Toques hápticos:** uno suave al abrirse y uno fuerte al confirmar Hecho. Nunca mientras vibra la alarma.

## La ventana ajustada (B2, M6)

- **En reposo** mide exactamente la forma + 6/4/10 dp:
  - cerrada: la forma + 6 izq / 4 arriba / 3 der / 4 abajo (la sombra chica); unos 118 × 42
  - abierta: 381 × 143
  - borde: 16 × 58
  
  Fuera de eso, los toques van a la app de abajo.
- **Antes de cada resorte** (abrir, confirmar, siguiente, empujón, rotación) JS pide una ventana que cubre la forma
  actual, la de destino y el rebote (+14 / +8, siempre con el margen de la sombra grande), y **espera** a que el
  WebView tenga el tamaño nuevo (`resize`; si además cambió de lugar, también `tamanoListo`; 400 ms como mucho).
  La sombra grande se pone recién cuando la ventana ya creció.
- **El origen de la ventana arriba no cambia nunca** (6 a la izquierda y 4 arriba de la isla, en todos los estados):
  así la isla no salta dentro de la ventana mientras Android la cambia.
- Al apoyar el dedo en la pastilla la ventana ya empieza a crecer: al soltar, la forma arranca sin esperar.
- Al quedar quieta (`reposo()`), la ventana se encoge a la forma. Encoger no espera.
- **El origen solo cambia (arriba ↔ borde) con todo invisible**, así la isla nunca salta.
- **Toques dentro de la ventana:**
  - cerrada: cualquier punto de la ventana (la pastilla + 3–6 dp) la abre
  - borde: un toque la trae; toque largo o empujarla la quita
  - abierta: fuera de la forma cuenta como "fuera" y la cierra
- **Nace con `FLAG_NOT_TOUCHABLE` y alpha 0.** `listo()` le quita las dos cosas. Mientras carga no se come ningún toque.
- **Verificado por píxeles** (`probar.py`, sección M6): ver Verificación.

## Contrato del puente JS ↔ Java

`addJavascriptInterface(new Isla.Puente(), "Nativo")`. Las llamadas llegan en el hilo del WebView. La ventana
se toca en el hilo principal, y las acciones corren en un `Executor` de un solo hilo.

**JS → Java** (`window.Nativo`):

| Método | Qué hace |
|---|---|
| `estado(): String` | JSON `{tareas:[{id,t,cuando,imp,avisos,empezo,orig,pos,rep}], viejas, vieja, ultimo, ep, pr:{racha,ultDia}, ahora, sinMov, auto, geo:{x,y,ancho,alto}}`. `tareas`: vencidas de las últimas 24 h o avisadas en esta tanda. `geo` en dp: dónde vive la isla y el tamaño de la pantalla. `auto=false` de lado (solo pastilla). |
| `listo()` | Letras cargadas: alpha 1, se quita `NOT_TOUCHABLE` y llama `llega(estado)`. Si no llega en **3 s** → se quita la isla y `Motor.respaldoIsla` (ver Fallos). |
| `accion(id, tipo)` | `tipo` ∈ `hecho · haciendo · p15 · p60 · nohare`. **No bloquea:** en segundo plano guarda la copia de la tarea (bajo `synchronized(Datos.class)`), llama a `Motor.accion` y responde `hecha(id, tipo, puntos, estado)`. JS anima primero y llama después (rAF + setTimeout). |
| `deshacer(id)` | Solo para la última acción: restaura el JSON previo de la tarea **y todo `pr`** (puntos, racha, `ultDia`, `mejor`), `Datos.guardar`, vuelve a publicar la notificación (callada) si sigue vencida y `Motor.reprogramar`. Copia y restauración bajo `synchronized(Datos.class)`, en el ejecutor. Responde `deshecho(id, ok, estado)`. |
| `abrir(id)` | Abre `Pantalla` con ese recordatorio y quita la isla. |
| `ventana(x, y, w, h)` | La ventana pasa a ese rectángulo, en dp de pantalla (lo recorta a la pantalla). Responde `tamanoListo()` tras el siguiente layout. Sin exclusión de gestos. |
| `cerrar(ep)` | Quita la ventana y destruye el WebView. **Se ignora** si `ep` no es el episodio actual o hay una llegada pendiente: una isla nueva no muere por un cierre viejo. |
| `tic(fuerte)` | Toque háptico. |

**Java → JS:** `llega(json)` · `refresca(json)` (con acciones en vuelo se guarda y se aplica al terminar; si cambió
`geo`, la ventana se mueve igual cuando llega `hecha`) · `hecha(id, tipo, g, json)` · `deshecho(id, ok, json)` · `tamanoListo()` · `fuera()`.

## Ventana (Isla.java)

- **Banderas:**
  - `TYPE_APPLICATION_OVERLAY` con `NOT_FOCUSABLE | NOT_TOUCH_MODAL | WATCH_OUTSIDE_TOUCH | LAYOUT_IN_SCREEN | LAYOUT_NO_LIMITS | HARDWARE_ACCELERATED`, y además `NOT_TOUCHABLE` hasta `listo()`.
  - `TOP|LEFT`, `SHORT_EDGES`, sin animaciones de ventana.
- **Posición:**
  - `colocar()` calcula dónde vive la isla. JS pide la ventana relativa a eso, por `geo`.
  - API 30+: insets de `WindowMetrics`.
  - API 28–29: `setOnApplyWindowInsetsListener` vuelve a colocar la isla la primera vez que llega el recorte, y le
    manda `refresca` con el `geo` nuevo.
  - Al girar: `refresca` con `geo` nuevo. JS recalcula W, mueve la ventana y, si está abierta, reacomoda la forma.
- **Alto:** se recorta a la pantalla entera, ya no a la mitad.
- **Sonido y vibración:** al instante, con `AudioAttributes USAGE_NOTIFICATION`. En silencio no vibra ni suena; en
  vibración solo vibra.
- **Fallos** (`Motor.respaldoIsla(c, id, msDesdeQueSonó)`):
  - Solo **la tarea que sonó** (nunca otra) y solo si sigue vencida.
  - Solo si sonó hace **≤ 5 s** (no lista en 3 s, `crear()` falló). Sale arriba en el canal nuevo **`callados_alto`**:
    importancia HIGH, **sin sonido ni vibración** (la isla ya sonó), sin pantalla completa.
  - Si el renderer se cae después (por ejemplo, con la pestaña puesta hace rato): **limpieza callada**, nada más; la
    notificación callada de siempre ya está en la barra.
  - Todo lo de WindowManager va con try/catch.
- **Nunca el candado de Datos en el hilo principal:** `llegar`, `refrescar`, `seguro`, girar, el recorte y el
  respaldo calculan el estado en el ejecutor y publican el resultado en el hilo principal.
- **TalkBack:** solo `announceForAccessibility` (se quitó `role="alert"`). La cápsula de confirmación es `aria-live="polite"`.
- **Memoria:** en el borde, a los 30 min se desvanece y libera el WebView. Motor la vuelve a traer en la próxima insistencia.

## Verificación (PC)

Todo con `chromium.launch(channel='chrome', args=['--disable-gpu'])` y file://.

- `python fuente/isla/probar.py`:
  - capturas en `capturas/`: pestaña, se retira, Deshacer, viejas, se repite
  - **M6:** en un teléfono blanco sin app, en cada cuadro congelado de abrir, cerrar, confirmar, siguiente, irse al
    borde, volver y salir, más ráfagas en tiempo real de abrir→Hecho, confirmación→siguiente, empujón y vuelta del
    borde. Compara los píxeles justo dentro y justo fuera de cada lado de la ventana, a 3x. Resultado: **168 cuadros, peor diferencia 0 de 255: ningún borde duro**.
  - recortes a 3x `capturas/m6-zoom-*.png` con el marco de la ventana dibujado
  - cuadros: 252 cuadros, mediana 16.70 ms, peor 16.8 ms, **0 perdidos** (Chrome de escritorio, no dice nada del celular)
- `python fuente/isla/toques.py`: **todo bien** (31 comprobaciones: Deshacer, pestaña, la flecha atrás libre a los 10 s, etc.)
- `python fuente/isla/critica/toques3.py`: **34 de 34**
- `python fuente/isla/critica/toques2.py` (original, sin cambios): 12 de 16. Las 4 que fallan son aserciones que ya no valen con v2 (ver tabla siguiente); su versión corregida pasa en toques3
- `python fuente/isla/critica/ver.py` y `ver2.py`: ver.py corre los 22 casos sin errores de JS; ver2.py, 32 casos, **0 con botones o textos cortados**

## Pruebas de la crítica

Las originales (`banco.html`, `toques2.py`, `ver.py`) no se tocaron. Donde una aserción ya no es válida con el
diseño nuevo, está corregida en una **copia** (`banco2.html`, `toques3.py`, `ver2.py`) con un comentario `# CAMBIO:`.

| toques2 | Resultado con v2 | Por qué no es válida / qué hace toques3 |
|---|---|---|
| 1 (flecha atrás a los 2 s) | falla | Decisión B1: la pastilla puede estar arriba **hasta 10 s**, encima de la flecha a propósito. toques3 toca a los 10.8 s, con la pestaña en el borde: la app recibe el toque. |
| 1b | falla siempre | Era `ok(..., False)` fijo. toques3 lo mide con `elementFromPoint`: 11 dp debajo y a la derecha de la pastilla ya es la app. |
| 2 (20 dp debajo de la abierta) | falla | `banco.html` no imita `FLAG_WATCH_OUTSIDE_TOUCH` (Android manda `ACTION_OUTSIDE` → `fuera()`). Con la ventana ajustada, ese punto ya está fuera de la ventana. banco2 lo imita, y toques3 pide **las dos cosas**: que el toque llegue a la app y que la isla se cierre. |
| 3b (abre la siguiente a los 2.8 s) | falla | Decisión M3: después de Hecho la confirmación dura 4 s, para Deshacer. toques3 mira a los 4.6 s y agrega "el segundo toque no salta la confirmación". |
| 10 (lectura sincrónica sin puntos) | **pasa** | Pasa: el texto dice "¡Hecho!" hasta que Motor responde. toques3 además lee a los 300 ms (decisión M5: la respuesta es asíncrona) y exige "Listo · Ya estaba marcada" sin Deshacer. |

## Riesgos que solo se ven en el celular

1. **Fluidez real** del WebView superpuesto. Grabar con "Perfil de renderización HWUI"; si hay más de 3 cuadros
   de más de 16 ms por apertura, pasar la forma a nativo.
2. **`updateViewLayout` con cambio de origen** (arriba ↔ borde) se hace con todo invisible. Hay que confirmar que
   ninguna marca muestra un cuadro viejo en el lugar nuevo.
3. **Pestaña y gesto atrás:** no hay exclusión. Hay que confirmar que un toque corto en la pestaña no lo interpreta el
   sistema como inicio del gesto atrás (no debería: el gesto necesita desplazamiento).
4. **ACTION_OUTSIDE** y el háptico en una ventana NOT_FOCUSABLE: algunas marcas no los entregan. Para el háptico hay
   respaldo con el vibrador.
5. **Canal `callados_alto`:** algunas marcas no muestran heads-up de un canal sin sonido. En ese caso el aviso queda
   en la barra, igual que antes.
6. **Xiaomi:** "Mostrar ventanas emergentes en segundo plano" puede bloquear `abrir()` → Pantalla. **Samsung:** Game
   Booster puede ocultar la ventana.
7. **`publicar.py` sube todo `www/`:** `isla-demo.html` viajaría a la nube. Es inofensivo.

## Resolución de CRITICA.md

| # | Hallazgo | Estado | Cómo | Prueba |
|---|---|---|---|---|
| B1 | Pastilla encima del botón atrás, sin límite | **Resuelto** | Cerrada ≤ 10 s, después pestaña de 10 dp en el borde izquierdo a 38 % del alto; deslizar ↑ la manda ya. Solo cuenta 24 h / esta tanda; "+N más" incluye viejas y abre Pantalla | toques3 #1, #11 (4 aserciones de la pestaña), "deslizar arriba la cerrada"; toques.py 9c |
| B2 | Zona muerta transparente | **Resuelto** | Ventana = forma + 6/4/10 en reposo; margen extra solo durante resortes; `NOT_TOUCHABLE` hasta `listo()`; en mini el margen es área de toque, en abierta es "fuera" | toques3 #1b (×2), #2, "B2: ventana ajustada" (×2) |
| M1 | Abre con la tarea equivocada | **Resuelto** | `Isla.mostrar(..., primero.id, avisadas)` → `ultimo` va primero | toques3 "M1" |
| M2 | "En eso" en 360 dp | **Resuelto** | Etiquetas fijas "✓ Hecho · Ya empecé · Luego" / "✓ Terminé · Sigo en eso · Luego"; con letra grande se aprieta el aire (y en último caso se quita el ícono ✓, nunca el texto) | ver2 c29–c31 (360 dp, 130 %): 0 cortados |
| M3 | Hecho sin deshacer | **Resuelto** | "Deshacer" 4 s en la cápsula; `Nativo.deshacer(id)` restaura la copia tomada bajo `synchronized(Datos.class)` antes de `Motor.accion`, `quitarPremio`, `guardar`, `reprogramar` | toques3 "Deshacer"; toques.py 9b |
| M4 | Confirmación de 0.25 s con mov. reducido | **Resuelto** | `setTimeout` fijo 2 s (Hecho 4 s), sin tope | toques3 "M4" (×2); `sinmov.py`: visible 152→2005 ms |
| M5 | La acción bloquea antes de animar | **Resuelto** | JS anima y llama después (rAF + setTimeout); Java en `Executor`, responde `hecha(...)`; texto neutro "¡Hecho!" hasta tener los puntos reales | toques3 #10 (×2); toques2 #10 |
| M6 | Sombra cortada en recto | **Resuelto** | Sombra corta que cabe en el margen; ventana crece *antes* de cada resorte (incluidos empujón, siguiente, rotación) y espera el aviso | probar.py M6: 168 cuadros, peor diferencia 0/255; toques3 #9 "ningún cuadro cortado"; `capturas/m6-zoom-*.png` |
| M7 | Respaldo abre Pantalla | **Resuelto** | 3 s; `Motor.respaldoIsla` = heads-up normal (`pantalla=false`); también si se cae el renderer | (solo en celular; compilado) |
| m1 | Rebote toca el borde | **Resuelto** | ζ ancho 0.76, W = ancho − x − 16 | toques3/toques2 #9: pico 382.9/393 y 349.0/360 |
| m2 | Fila de arriba pierde el dato | **Resuelto** | Cascada larga → media → corta, la que quepa | ver2 c03/c19: "Importante · hace 5 min", sin truncar |
| m3 | Interlineado al 130 % | **Resuelto** | `line-height: 1.22` sin unidad | ver2 c09 |
| m4 | refresca no repinta | **Resuelto** | `firma()` (t, imp, empezo, cuando, avisos) → `cambiarEnVivo` | toques2/toques3 #12 |
| m5 | "×" parece descartar | **Resuelto** | ‹ con "Volver a las opciones" | toques.py |
| m6 | Pastilla ambigua / 34 dp | **Resuelto** | "hace 5 min" / "ahora" / "en curso"; toda la ventana (48 dp) abre | toques3 #13 |
| m7 | Sin respuesta al tocar | **Resuelto** | escala .96 en pointerdown + ventana crece en paralelo | toques3 #13: 25 ms |
| m8 | Deslizar abajo activa | **Resuelto** | >8 dp en cualquier dirección suprime el clic | toques2/toques3 #8 |
| m9 | Textos | **Resuelto** | "Terminado. ¡Bien!"; repetidas "Me la salto solo esta vez" (`rep` en estado); días anteriores "el 7 de dic" | `capturas/22-repite-saltar.png` |
| m10 | Simulador infiel | **Resuelto** | Puntos = Motor; respuesta asíncrona; 32 ms de latencia; `fuera` solo fuera de la ventana; hasta 13 tareas + `viejas`; la demo tiene barra con flecha atrás | banco2 + toques3; toques.py 9c |
| m11 | API 28–29 recorte | **Resuelto** | `setOnApplyWindowInsetsListener` recoloca una vez y manda `geo` | (solo en celular; compilado) |
| m12 | Carrera al cerrar | **Resuelto** | `cerrar(ep)`: se ignora si ep viejo o `porLlegar` | (solo en celular; compilado) |
| m13 | Vibra en silencio | **Resuelto** | `AudioAttributes USAGE_NOTIFICATION`; en silencio ni vibra ni suena | (compilado) |
| m14 | TalkBack doble | **Resuelto** | Quitado `role="alert"`/`aria-live` de la isla; solo `announceForAccessibility`; la cápsula es `polite` | isla.html |
| m15 | De lado y al girar | **Resuelto** | Alto recortado a la pantalla entera; al girar `refresca` con `geo` → `reacomodar()` | ver2 c11, c32 |
| m16 | WebView vive horas | **Resuelto** | En el borde se cierra a los 30 min (Motor la vuelve a traer) | isla.js `OLVIDO` |
| m17 | Reloj se lee "!" | **Resuelto** | Temporizador de arco (¼ o vuelta) con punto central | `capturas/12-confirma-p15.png`, `p60` |
| m18 | Hilo fuera de columna | **Resuelto** | hilo left 13, meta 40, mini 54 | `capturas/04-abierta.png` |
