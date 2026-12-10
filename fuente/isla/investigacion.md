# La Isla: research brief (replaces Burbuja.java)

Goal: a black pill at the top-left that springs open when a reminder fires, shows the task with
Hecho / Ya lo estoy haciendo / Luego / Abrir, then springs back closed. It is the app's own overlay
window, and the system is not modified.

Confidence tags: **[doc]** official docs; **[meas]** community measurements (approximate);
**[exp]** from experience or reasoning, verify on the device; **[guess]** a tuning starting point.

---

## 0. TL;DR decisions

1. **Keep the WebView plan**, with 4 conditions.
   - One persistent, pre-warmed overlay window per alert episode.
   - The window is resized only at rest, never during a frame of animation.
   - The spring runs in JS via requestAnimationFrame (rAF).
   - Content fades and blurs on the compositor (opacity, transform, filter).
2. **Position: just BELOW the status bar, not on it.** [exp, verify in 10 minutes]
   - `TYPE_APPLICATION_OVERLAY` is z-ordered *below* the status bar window. [doc]
   - On top of the status bar, the clock and icons would paint over the pill.
   - Touches on the status-bar strip would go to SystemUI, which pulls down the shade.
   - Apps like dynamicSpot need an **AccessibilityService** (`TYPE_ACCESSIBILITY_OVERLAY`) to sit on top of the bar.
   - That is phase 2 at most (see section 7).
3. The touch-through approach is right: the window rect is the only hit area.
   - Use `FLAG_NOT_TOUCH_MODAL` with `FLAG_NOT_FOCUSABLE`. Do NOT use `FLAG_NOT_TOUCHABLE`.
   - Transparent pixels inside the window still eat touches, so keep the window tight.
4. Spring defaults (see section 2):
   - Expand: response 0.50 s, damping ratio 0.68 (about 6 % overshoot).
   - Collapse: response 0.40 s, damping ratio 0.90 (no visible bounce).
5. Auto-collapse:
   - 6 s after arrival, 4 s after a manual tap.
   - Pause while the finger is down, and reset on any touch.
6. A native Canvas + Choreographer version would be ~10 % smoother at best.
   - It costs ~3x the code and can't be tuned with Playwright or hot-updated.
   - Not worth it unless the device test in section 4.4 fails.

---

## 1. Dynamic Island / Now Bar / HyperOS anatomy

### 1.1 Sizes (iPhone 14/15/16 Pro, 393 pt wide screen) [meas]

| State | W x H (pt) | Corner radius | Notes |
|---|---|---|---|
| Hardware cutout / idle | ~126 x 37 | full capsule (H/2 ≈ 18.5) | top edge ~11 pt below the screen top |
| Compact (leading + trailing) | ~250 x 37 | H/2 | content 'ears' about 52 pt each side of the cutout |
| Minimal (2 activities) | 37 x 37 circle, split off | circle | detaches with a "droplet" pinch |
| Expanded (Live Activity) | ~371 x up to 160 | ~42-44 pt | ~11 pt side margins; Apple caps height at 160 pt [doc] |
| Banner/alert (e.g. Face ID, call) | ~371 x 70-84 | ~36-40 pt | |

Apple tells developers to make content corners concentric with the island ("ContainerRelativeShape"). [doc]
The radius rule is `inner = outer - padding`.

**Translation to Android dp** (dp ≈ pt):

| State | Size | Radius |
|---|---|---|
| Collapsed | **W 92-112 dp x H 34 dp** (W grows with the count badge) | H/2 = 17 dp |
| Expanded | **W = min(screenW - 2·10, 380) dp, H ≈ 132-148 dp** (content-driven) | **28 dp** |

The expanded radius is 28 dp, not 44: a smaller screen and a left anchor look better.
A full 44 dp radius looks like a blob, not a card.

### 1.2 Motion [meas]

These are frame-stepped captures from public screen recordings, so treat them as approximations.

- **Expand:**
  - Total ≈ 450-550 ms to visually settle.
  - Width overshoots ~3-6 % and height ~2-4 %, then settles with **one** soft rebound and no second wobble.
  - That puts the damping ratio around 0.65-0.75.
- **Collapse:**
  - ≈ 350-420 ms, essentially critically damped (ratio ≈ 0.85-1.0).
  - It ends with a tiny "landing" squash, with height < 1 % under target.
- **Stretch/squash ("blob"):**
  - Width and height are driven by *different* springs: width is faster and bouncier, height lags 30-60 ms.
  - Mid-flight the shape is wider than its final aspect, which reads as liquid.
  - When it detaches (minimal state), there is a gooey bridge, a metaball effect. We don't need it.
- **Content:**
  - The old content fades out fast (≈ 100-150 ms) with a blur of ~4-8 px and scale 1 → 0.9.
  - The new content fades in **after** the shape is ~40-60 % open (delay ≈ 80-150 ms).
  - It goes blur 8 px → 0, scale 0.92 → 1, opacity 0 → 1, over ~250-300 ms.
  - Content is never stretched: it lives in an unscaled layer, and the black shape is just a mask.
- **Typography in expanded Live Activities:**
  - Title ~15-17 pt semibold, secondary ~13 pt, white at 100 % / 60 %.
  - Buttons are capsule pills of ~44 pt height, tinted.

### 1.3 Samsung Now Bar (One UI 7-8) and HyperOS Hyper Island

- **Samsung Now Bar:**
  - Lock-screen only in One UI 7. In the status bar it is a small **colored capsule chip next to the clock (left)**.
  - The chip is ~24 dp tall, with an icon and short text such as a timer.
  - Swiping up/down on the status-bar pill cycles alerts. One UI 9.5 leaks show it moving to the top center and switching to left/right swipes.
  - One UI 9.5 also shows a flatter, glassier style with a thin specular border.
- **HyperOS 3 "Hyper Island":**
  - A black capsule around the punch-hole, with app icon left and live info right.
  - It expands into a card on tap.
  - Same grammar as Apple: black, capsule, concentric corners, springy.

Takeaway for us: a **black capsule hugging the top-left under the clock** is native-looking on Samsung and Xiaomi, because their own chips live at top-left.

### 1.4 What makes it feel premium

1. **Pure black (#000)** with no border. It blends with the camera hole and OLED black.
   - On light wallpapers, add a 0.5 px `rgba(255,255,255,.08)` inner hairline plus a soft shadow `0 8px 24px rgba(0,0,0,.35)`.
2. **Physics, not durations.** Use one spring with the right damping, and interrupting it mid-flight keeps velocity.
3. **Content never deforms.** It cross-fades with blur and the shape morphs independently.
4. **Staggered choreography:**
   - Opening: shape first, then content.
   - Closing: content first, then shape.
5. **Restraint:**
   - One rebound only.
   - The idle animation is subtle (bars at 60 % opacity).
   - No pulsing scale on the whole pill (today's Burbuja `latido` is the "cheap" tell).
6. **Concentric radii and tight 12-14 dp padding.** The type is San-Francisco-like: semibold title, muted secondary.
7. **A haptic tick synced to the moment of maximum overshoot** (≈ 120-160 ms into expand).

---

## 2. Spring physics on the web

### 2.1 Parameter conversion (mass m = 1)

```
ω0 = 2π / response                  (rad/s)
k  = ω0²                            (stiffness)
c  = 2 · ζ · ω0                     (damping coefficient; ζ = damping ratio)
SwiftUI bounce b:  ζ = 1 - b  (b ≥ 0)
overshoot = exp(-ζπ / sqrt(1-ζ²))   (ζ<1)
settle(2%) ≈ 4 / (ζ·ω0)
```

### 2.2 Recommended parameter table [guess, tuned to the measurements above]

| Use | response (s) | ζ | k | c | overshoot | settle ≈ |
|---|---|---|---|---|---|---|
| **Expand – width** | 0.50 | 0.68 | 157.9 | 17.1 | 5.5 % | 0.47 s |
| **Expand – height** | 0.55 | 0.74 | 130.5 | 16.9 | 3.4 % | 0.49 s |
| **Expand – radius** | follows height: `r = min(h/2, 28)` | – | – | – | – | – |
| **Collapse – width & height** | 0.40 | 0.90 | 246.7 | 28.3 | 0.1 % | 0.28 s (+ tail) |
| Content in (opacity/scale/blur) | 0.35 | 1.00 | 322.3 | 35.9 | 0 | delay 100 ms |
| Content out | 0.18 (just use 120 ms ease-out) | – | – | – | – | – |
| Indicator bars (idle) | not a spring: 3 bars, 900-1200 ms loops, phase offsets 0 / 180 / 360 ms | | | | | |
| Swipe release (velocity-aware) | 0.45 | 0.80 | 195.0 | 22.3 | 1.5 % | |
| Apple presets, for reference: `.smooth` | 0.5 | 1.0 | 157.9 | 25.1 | 0 | |
| `.snappy` | 0.5 | 0.85 | | | 0.6 % | |
| `.bouncy` | 0.5 | 0.70 | | | 4.6 % | |

The Apple presets are duration 0.5 with bounce 0 / 0.15 / 0.3. [doc: SwiftUI `Spring(duration:bounce:)`]

### 2.3 JS spring solver (analytic, so no drift; interruptible with velocity)

```js
// spring.js — closed-form damped harmonic oscillator, m = 1
function spring({ from, to, v0 = 0, response = 0.5, zeta = 0.7 }) {
  const w0 = 2 * Math.PI / response, x0 = from - to;
  let pos, vel;
  if (zeta < 1) {
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    const A = x0, B = (v0 + zeta * w0 * x0) / wd;
    pos = t => { const e = Math.exp(-zeta * w0 * t);
      return to + e * (A * Math.cos(wd * t) + B * Math.sin(wd * t)); };
    vel = t => { const e = Math.exp(-zeta * w0 * t);
      return e * ((B * wd - zeta * w0 * A) * Math.cos(wd * t)
                - (A * wd + zeta * w0 * B) * Math.sin(wd * t)); };
  } else { // critical (treat zeta>=1 as 1 — overdamped looks sluggish anyway)
    const A = x0, B = v0 + w0 * x0;
    pos = t => to + (A + B * t) * Math.exp(-w0 * t);
    vel = t => (B - w0 * (A + B * t)) * Math.exp(-w0 * t);
  }
  return { pos, vel, done: t => Math.abs(pos(t) - to) < 0.3 && Math.abs(vel(t)) < 5 };
}

// Animator: several properties, each with its own spring, one rAF loop, retargetable mid-flight
function Morph(el) {
  const s = { w: 0, h: 0 }, sp = {}; let t0 = 0, raf = 0, onEnd = null;
  function frame(now) {
    const t = (now - t0) / 1000; let all = true;
    for (const k in sp) { s[k] = sp[k].pos(t); if (!sp[k].done(t)) all = false; }
    const r = Math.min(s.h / 2, 28);
    el.style.width = s.w + 'px'; el.style.height = s.h + 'px'; el.style.borderRadius = r + 'px';
    if (all) { for (const k in sp) s[k] = sp[k].pos(Infinity); raf = 0; onEnd && onEnd(); }
    else raf = requestAnimationFrame(frame);
  }
  return {
    set(w, h) { s.w = w; s.h = h; frame(performance.now()); },
    to(target, cfg, cb) {           // target {w,h}; cfg {w:{response,zeta}, h:{...}}
      const now = performance.now(), t = (now - t0) / 1000;
      for (const k in target) {
        const v0 = sp[k] && raf ? sp[k].vel(t) : 0;  // keep velocity on interrupt
        sp[k] = spring({ from: s[k], to: target[k], v0, ...cfg[k] });
      }
      t0 = now; onEnd = cb; if (!raf) raf = requestAnimationFrame(frame);
    }
  };
}
```

### 2.4 CSS `linear()` for the content layer

- **Support:** Chrome/Edge 113+, Firefox 112+, Safari 17.2+. [doc]
- **Android System WebView** is updated via Play Store, so any real device in 2026 has Chromium ≥ 120. Still gate it with `@supports`.
- **Generator:** linear-easing-generator.netlify.app (Jake Archibald / Adam Argyle). Its Spring preset converts a JS spring to `linear()`.

```css
:root{
  /* ζ=1, response .35 — content in (generated, ~20 stops is plenty) */
  --e-in: linear(0, 0.13 6%, 0.42 14%, 0.68 24%, 0.85 35%, 0.94 47%, 0.98 60%, 1);
  /* ζ≈.7 — small pop for buttons/badge */
  --e-pop: linear(0, 0.21 5%, 0.68 13%, 1.03 24%, 1.06 30%, 1.02 42%, 0.99 55%, 1);
}
@supports not (transition-timing-function: linear(0, 1)) {
  :root{ --e-in: cubic-bezier(.2,.8,.2,1); --e-pop: cubic-bezier(.34,1.56,.64,1); }
}
.contenido{ transition: opacity .3s var(--e-in), transform .3s var(--e-in), filter .3s var(--e-in); }
.contenido.oculto{ opacity:0; transform: scale(.92); filter: blur(8px); transition-duration:.12s; }
```

The stop values above are illustrative. Regenerate them in the generator with the table's parameters.

### 2.5 Which property to animate (60 fps)

| Technique | Cost/frame | Verdict |
|---|---|---|
| `transform: scale()` on the pill | compositor only | **No.** It stretches the radius and text. Only OK for the tiny indicator. |
| `width/height/border-radius` via rAF on **one** absolutely positioned div | layout + paint of ~10 nodes, **< 1 ms** in a 380x150 dp WebView | **Recommended.** Trivial DOM, so layout cost is negligible. |
| `clip-path: inset(0 R B 0 round r)` on a full-size black div | paint (main thread). Compositor clip-path animation exists only for CSS animations in recent Chrome, not rAF | Fine alternative, same visual result. Use it if a profile shows layout jank. |
| SVG path morph | paint | Only for the gooey/droplet effect, which is not needed. |

**Rules that avoid jank:**
- **Content is laid out at its final expanded width from the start.**
  - Use `.contenido{position:absolute;left:0;top:0;width:var(--W)}` inside `.isla{overflow:hidden}`.
  - Text never reflows during the morph.
- Animate only opacity, transform and filter on the content layer. Add `will-change` on `.contenido` during transitions only.
- Pin the pill with `position:fixed; left:0; top:0`, so resizing the window (growing right/down) never moves it.
- Keep blur ≤ 8 px and only on the content layer, which is small. Blur on the whole pill costs more on low-end GPUs.
- The bars indicator: 3 `<i>` elements, `transform: scaleY()` keyframes, `transform-origin: bottom`, compositor-only.
  - Pause it with `animation-play-state` when expanded.

### 2.6 Skeleton (isla.html)

```html
<meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no">
<body style="margin:0;background:transparent;overflow:hidden;-webkit-user-select:none;user-select:none;
             -webkit-tap-highlight-color:transparent">
<div class="isla" id="isla" role="alert" aria-live="assertive">
  <div class="mini"><img class="glifo" src="icono.svg" alt=""><span class="barras"><i></i><i></i><i></i></span>
       <b class="cuenta" hidden>3</b></div>
  <div class="contenido oculto">
    <div class="titulo">Tomar la pastilla</div><div class="hace">hace 5 min</div>
    <div class="acciones"><button data-a="hecho">Hecho</button><button data-a="haciendo">Ya lo estoy haciendo</button>
      <button data-a="p15">Luego</button><button data-a="abrir" aria-label="Abrir recordatorio">›</button></div>
  </div>
</div>
```

```css
.isla{position:fixed;left:6px;top:6px;background:#000;overflow:hidden;contain:layout paint;
      box-shadow:0 8px 24px rgba(0,0,0,.35), inset 0 0 0 .5px rgba(255,255,255,.08)}
.titulo{font:600 16px/1.25 system-ui;color:#fff;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.hace{font:500 13px/1.3 system-ui;color:rgba(255,255,255,.6)}
.acciones button{height:40px;border-radius:20px;border:0;font:600 14px system-ui;padding:0 14px}
.barras i{display:inline-block;width:3px;height:14px;margin:0 1px;border-radius:2px;background:#ff5a4e;
          transform-origin:bottom;animation:barra 1s ease-in-out infinite alternate}
.barras i:nth-child(2){animation-delay:-.33s;animation-duration:.8s}
.barras i:nth-child(3){animation-delay:-.66s;animation-duration:1.1s}
@keyframes barra{from{transform:scaleY(.3)}to{transform:scaleY(1)}}
@media (prefers-reduced-motion:reduce){ .barras i{animation:none;transform:scaleY(.7)} }
body.sinmov .barras i{animation:none}  /* set from Java, see 3.10 */
```

The `.isla` offset of 6 px inside the window is a margin for the shadow and the overshoot.

**Overshoot margin:**
- The window must be bigger than the *target* rect by the max overshoot.
- That is +6 % of W and +4 % of H, plus the shadow (≈ 16 dp), or the bounce gets clipped.
- Formula: `winW = 6 + W·1.06 + 16`, `winH = 6 + H·1.04 + 20`.

---

## 3. Android overlay, code-level notes (API 26–35; compile against android-35 jar, Java 8)

apk.py compiles against `android-35/android.jar`, so all APIs resolve at compile time.
Use **`Build.VERSION.SDK_INT` guards, not reflection**. Use no lambdas: keep anonymous classes like the rest of the code.

### 3.1 Window params

```java
WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
    w, h,                                                  // px, tight to the pill (see 3.4)
    WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,   // API 26+, needs SYSTEM_ALERT_WINDOW
    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE          // never steal keyboard/back; implies NOT_TOUCH_MODAL
  | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL       // touches outside the rect go to the app below
  | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN       // coordinates relative to the full screen
  | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS       // allow y < status bar if ever wanted
  | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
    PixelFormat.TRANSLUCENT);
lp.gravity = Gravity.TOP | Gravity.LEFT;                   // LEFT, not START: don't mirror in RTL
lp.x = xPx; lp.y = yPx;
if (Build.VERSION.SDK_INT >= 28)
    lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
    // API 30+ also has ..._ALWAYS. Without this, a window touching the cutout band is pushed down.
lp.windowAnimations = 0;                                   // no system fade on add/remove; we animate ourselves
lp.setTitle("Acuerdate-Isla");
```

- Do **not** add `FLAG_WATCH_OUTSIDE_TOUCH` unless you want "tap anywhere collapses".
  - If you do, you get `ACTION_OUTSIDE` with coordinates zeroed for other apps' windows. That is good enough to collapse.
  - Recommended: yes, collapse the expanded pill when the user touches elsewhere.
- Do **not** use `FLAG_NOT_TOUCHABLE`.
  - On Android 12+, touches passing through a NOT_TOUCHABLE overlay with window alpha > 0.8 are **blocked** ("Untrusted touch due to occlusion").
  - The threshold comes from `InputManager.getMaximumObscuringOpacityForTouch()`, default 0.8. [doc]
  - Touch-through must come from window *bounds*, not flags.

### 3.2 Status bar height and cutout from a non-Activity context

```java
static int[] zonaSuperior(Context c) {      // returns {statusBarPx, cutoutLeftPx, cutoutRightPx, cutoutBottomPx}
    WindowManager wm = c.getSystemService(WindowManager.class);
    int sb = 0, cl = -1, cr = -1, cb = 0;
    if (Build.VERSION.SDK_INT >= 30) {
        WindowInsets in = wm.getCurrentWindowMetrics().getWindowInsets();
        sb = in.getInsetsIgnoringVisibility(WindowInsets.Type.statusBars()).top;
        DisplayCutout dc = in.getDisplayCutout();
        if (dc != null) for (Rect r : dc.getBoundingRects())
            if (r.top == 0) { cl = r.left; cr = r.right; cb = r.bottom; }
    }
    if (sb == 0) {                           // API 26-29 or OEM weirdness
        int id = c.getResources().getIdentifier("status_bar_height", "dimen", "android");
        sb = id > 0 ? c.getResources().getDimensionPixelSize(id) : Math.round(24 * c.getResources().getDisplayMetrics().density);
    }
    return new int[]{sb, cl, cr, cb};
}
```

- **API 28-29 cutout:** read it *after* adding the view, from `vista.getRootWindowInsets().getDisplayCutout()`.
  - This needs SHORT_EDGES and LAYOUT_IN_SCREEN, and it's null until attached. Use `setOnApplyWindowInsetsListener`.
- **API 26-27:** no cutout API. Assume none (OEM notch APIs aren't worth it).
- `getCurrentWindowMetrics()` on an application Context returns the default display's metrics on API 30+. [doc]
  - On API 31+ StrictMode may warn "not a UI context". That's harmless.
  - Cleaner: `c.createWindowContext(display, TYPE_APPLICATION_OVERLAY, null)` (API 30+), and use that context for the WindowManager and the WebView.

### 3.3 Placement (top-left, below the bar) [exp]

```
x = 8 dp   (if a cutout sits within the left 40 % of the screen: x = cutoutRight + 8 dp)
y = statusBar + 4 dp      (≈ 28-52 px on most phones; pill top ≈ 1-2 dp below the bar)
collapsed = W 96-112 x H 34 dp ; expanded grows RIGHT and DOWN from that corner.
```

- This keeps the clock and notification icons fully visible.
  - The pill reads as "hanging" from the clock, like the Samsung chip.
  - On a center punch-hole phone, nothing collides.
- If the user insists on *overlapping* the status bar strip (y = 0 + 4 dp), it renders *under* the status-bar window.
  - The clock and icons draw on top of the black pill: white on black, legible but messy.
  - Taps there pull the notification shade instead of reaching us.
  - Prototype both on the device in 10 minutes before deciding.

### 3.4 Grow-then-animate / animate-then-shrink protocol

The JS↔Java bridge is `addJavascriptInterface(obj, "Isla")`. Calls arrive on the **JavaBridge thread**, so always `UI.post`.

```
JS → Isla.ventana(wCss, hCss)   // request: window must be at least this (CSS px == dp in WebView)
Java: lp.width = round(w·density), lp.height = ...; wm.updateViewLayout(v, lp);
      then v.post(() -> web.evaluateJavascript("isla.ventanaLista()", null))  // after next layout
JS  : on ventanaLista → start expand spring.
Collapse: JS runs spring to collapsed size; on spring end → Isla.ventana(collapsedW+margins, ...)
```

- Resize the window at most **twice per transition**: before expand and after collapse.
  - Each `updateViewLayout` = relayout + surface resize ≈ one frame. It is invisible because the pill is pinned top-left and the background is transparent.
- Never call `updateViewLayout` per frame.
  - It janks (40-60 fps at best) and on some OEMs flickers the surface.
- During the ~0.5 s expand, the window is the full expanded rect.
  - Touches there are eaten for that half second. That's acceptable.
- Swallow `WindowManager$BadTokenException` and `IllegalArgumentException("View not attached")` in every WM call.
  - They happen when the overlay permission is revoked or the process restarts.

### 3.5 Transparent WebView in an overlay

```java
WebView w = new WebView(ctx);                      // ctx = window context (30+) or application context
w.setBackgroundColor(Color.TRANSPARENT);           // and body{background:transparent}
w.setLayerType(View.LAYER_TYPE_HARDWARE, null);    // explicit; software layer kills rAF smoothness
w.setVerticalScrollBarEnabled(false); w.setHorizontalScrollBarEnabled(false);
w.setOverScrollMode(View.OVER_SCROLL_NEVER);
w.setLongClickable(false);
w.setOnLongClickListener(new View.OnLongClickListener(){ public boolean onLongClick(View v){ return true; } });
                                                   // no Activity → text-selection ActionMode would crash
WebSettings s = w.getSettings();
s.setJavaScriptEnabled(true); s.setTextZoom(100);  // pill is fixed-size; see 3.10 for font scale
w.setWebViewClient(new WebViewClient(){            // reuse Nube.servir → https://app.acuerdate/isla.html
    public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r){ return Nube.servir(v.getContext(), r); }
});
w.addJavascriptInterface(new Puente(), "Isla");
w.loadUrl("https://app.acuerdate/isla.html");
```

- A WebView **works in a window added from a BroadcastReceiver** with the application context. Constraints:
  - It must be created on the main thread.
  - No `<select>`, `alert()`, file pickers or text selection, since those need an Activity.
  - No `<input>`: the window is NOT_FOCUSABLE, so no keyboard.
- `Motor.accion(c, id, tipo)` already exists with tipos `hecho`, `haciendo`, `p15`, `nohare`.
  - Expose `accion`, `abrir`, `ventana`, `cerrar`, `listo`, `datos` on the bridge, mirroring `Pantalla.Puente`.

### 3.6 Startup, memory, pre-warm [exp]

| Phase | Typical cost |
|---|---|
| First `new WebView()` in a cold process (loads Chromium) | 150-400 ms main thread, mid-range device |
| Renderer process spawn + `isla.html` from local origin | 80-200 ms |
| RAM | +30-60 MB (renderer is a separate process) |
| Native custom View, for comparison | < 10 ms, +1-2 MB |

**Recommended flow:**
1. The alarm fires. Vibrate and play sound **immediately** (Java), so there's no perceived delay.
2. In parallel, create the WebView and add the window collapsed and *invisible*.
   - Use `lp.alpha = 0` or `visibility INVISIBLE`, and keep the window small.
3. Wait for `Isla.listo()` from JS (DOMContentLoaded + fonts), with a 1200 ms timeout.
4. Make it visible and call `isla.llegar({...})` to run the expand.
   - Real latency from alarm to motion is ~0.3-0.6 s, hidden behind the sound.
5. **Keep the window and WebView alive** while reminders are due (collapsed pill).
   - Destroy them (`removeView`, then `web.destroy()`) only when nothing is pending (`Motor` line ~380) or on swipe-dismiss.
   - Don't pre-warm when nothing is due: it's 40 MB for nothing.
- Optional: `WebView.startSafeBrowsing`/`WebSettings.setSafeBrowsingEnabled(false)` avoids a check for local content.
  - The manifest meta-data `android.webkit.WebView.EnableSafeBrowsing=false` does the same.

### 3.7 Rotation and size changes

- Register `ctx.registerComponentCallbacks(new ComponentCallbacks(){ onConfigurationChanged(...) })` while the island exists.
  - Alternatively override `onConfigurationChanged` in a FrameLayout wrapper around the WebView.
- On change, call `zonaSuperior()` again, recompute x/y and the max width, `updateViewLayout`, and tell JS `isla.medidas({anchoMax, orient})`.
- In landscape the status bar is usually hidden or short. Use y = 8 dp + top inset, and **don't auto-expand** (see 5).

### 3.8 OEM pitfalls

- **Xiaomi MIUI/HyperOS:**
  - The overlay permission is labelled "Display pop-up windows" (it's the AppOps permission). `Settings.canDrawOverlays` reflects it.
  - **"Display pop-up windows while running in the background"** (custom op 10021) is separate. Without it, `startActivity` from our overlay tap (opening Pantalla) can be silently dropped.
  - "Show on lock screen" (10020) matters for Pantalla.
  - Deep link to the permission editor:
    `new Intent("miui.intent.action.APP_PERM_EDITOR").setClassName("com.miui.securitycenter","com.miui.permcenter.permissions.PermissionsEditorActivity").putExtra("extra_pkgname", pkg)`.
  - Also needed: Autostart ON and Battery saver "No restrictions", or the alarm process gets killed.
  - Fallback if `startActivity` fails: post a full-screen-intent notification (already exists).
- **Samsung One UI:**
  - The permission is "Appear on top".
  - "Put unused apps to sleep / Deep sleeping apps" can kill alarms. Ask the user to exempt the app.
  - Game Booster and Samsung DeX may hide overlays.
  - The Now Bar chip sits at top-left near the clock. Ours is placed under it, so no clash.
- **All:**
  - Android hides `TYPE_APPLICATION_OVERLAY` windows over some secure screens: the permission settings screen, the package installer, and system dialogs on 12+ (`HIDE_OVERLAY_WINDOWS`). That's expected.
  - Banking apps with `filterTouchesWhenObscured` may ignore taps while our pill overlaps them. Keep the pill small and collapse quickly.

### 3.9 Process lifetime

- While an app has a visible overlay window, the framework raises the process to **PERCEPTIBLE** importance (`hasOverlayUi`), so it's not killed under normal memory pressure. [exp: AOSP OomAdjuster]
- MIUI/One UI battery managers can still kill it. The data lives in Datos and the alarm re-fires anyway.
- On Android 14/15, holding SAW with a **visible** overlay exempts us from background-activity-launch limits.
  - So `startActivity(Pantalla)` on tap is allowed.
  - Android 15 also requires a visible overlay for SAW-based FGS starts. We don't need an FGS.

### 3.10 Haptics, sound, reduced motion, accessibility

```java
// light tick when the spring peaks (~140 ms after expand starts) and on button press
static void tic(View v, boolean fuerte) {
    if (Build.VERSION.SDK_INT >= 30) v.performHapticFeedback(fuerte ? HapticFeedbackConstants.CONFIRM : HapticFeedbackConstants.CLOCK_TICK);
    else if (Build.VERSION.SDK_INT >= 29) { Vibrator vb = v.getContext().getSystemService(Vibrator.class);
        if (vb != null) vb.vibrate(VibrationEffect.createPredefined(fuerte ? VibrationEffect.EFFECT_CLICK : VibrationEffect.EFFECT_TICK)); }
    else { Vibrator vb = v.getContext().getSystemService(Vibrator.class);
        if (vb != null) vb.vibrate(VibrationEffect.createOneShot(fuerte ? 20 : 8, VibrationEffect.DEFAULT_AMPLITUDE)); }
}
```

- `performHapticFeedback` respects the user's "touch feedback" setting and needs no VIBRATE permission. It may be a no-op on a NOT_FOCUSABLE window on some OEMs, which is why the Vibrator fallback exists.
- Keep Burbuja's **alarm** waveform and Ringtone (`USAGE_NOTIFICATION`) for arrival. Use tick/click only for UI.
- **Sound:** play the ringtone only if `AudioManager.getRingerMode() == RINGER_MODE_NORMAL`. Ringtone already respects DND through the usage.
- **Reduced motion:**
  - Java reads `Settings.Global.getFloat(cr, Settings.Global.ANIMATOR_DURATION_SCALE, 1f)`. If it's 0, inject `document.body.classList.add('sinmov')`.
  - In JS, use ζ = 1 and response 0.25, no blur, no bars.
  - Also honour `matchMedia('(prefers-reduced-motion: reduce)')`. Don't rely on it alone: WebView's mapping of the system setting varies by version.
- **Accessibility:**
  - Use `role="alert" aria-live="assertive"` on arrival, real `<button>`s with labels, and ≥ 40 dp targets.
  - Contrast is white on #000 (21:1), and 60 % white still passes for 13 px.
  - TalkBack can reach overlay windows. Also call `web.announceForAccessibility("Recordatorio: " + titulo)` on arrival.
- **Font scale:** clamp `setTextZoom(Math.min(130, (int)(fontScale*100)))` and let the expanded height grow with content (JS measures `scrollHeight`).

---

## 4. WebView vs native Canvas + Choreographer

| | WebView (isla.html) | Native View + Canvas + Choreographer spring |
|---|---|---|
| Smoothness of morph | 60 fps (90/120 Hz if WebView rAF follows display, which it does on modern Chromium). The rAF to raster pipeline adds ~1 frame latency | 60-120 fps, lowest latency; `Path`/`RoundRect` + `RenderNode` |
| Cold start | 0.3-0.6 s (hidden behind sound) | < 20 ms |
| RAM | +30-60 MB while visible | +1-2 MB |
| Blur on content | `filter: blur()`, easy | `RenderEffect.createBlurEffect` API 31+ only; nothing on 26-30 |
| Typography/i18n/emoji/line clamp | free | manual `StaticLayout` work |
| Iterate on PC with Playwright, hot-update via Nube | **yes** | no, every tweak = new APK |
| Risk | renderer crash (`onRenderProcessGone`: must return true and rebuild), WebView updates, OEM WebView bugs | more code (~600-900 lines Java 8), touch/gesture code by hand |

**Recommendation: WebView**, given this project's workflow: Playwright verification, the www hot-update, and one developer.

**Mitigations:**
- Implement `onRenderProcessGone` to remove the window and fall back to a plain notification.
- Keep a tiny native fallback (today's Burbuja, restyled black) when the WebView fails to load within 1.5 s.

**4.4 Go/no-go device test:**
- On the user's phone, record the expand with "Profile HWUI rendering" on.
- If more than 3 frames over 16 ms occur per expand, after the first warm-up, switch the *shape* to native and keep text in WebView. Otherwise ship.

---

## 5. UX rules

| Situation | Behaviour |
|---|---|
| Reminder arrives, phone in use, portrait | Collapsed pill appears (scale 0.6 → 1, ζ .7), then expands ~250 ms later. It stays **6 s**, then collapses to a pill that stays until the reminder is handled. |
| Tap on collapsed pill | Expand. Auto-collapse after **4 s** idle. Timer paused while touching. Any action resets it. |
| Tap on the expanded card (not on a button) | Open the full reminder (Pantalla). The "›" button does the same. |
| Hecho | Check-mark morph inside the pill (~400 ms) plus a click haptic, then the pill shrinks to 0 and the window is removed. If more are due, it shows the next one. |
| Ya lo estoy haciendo | Pill turns into a "en curso" timer state (green bars) for 2 s, then collapses or goes away. |
| Luego | `p15`. A short "15 min" label, then collapse/remove. Long-press "Luego" is not possible (no ActionMode issues, but keep it simple): use a second row only in Pantalla. |
| Swipe **up** on expanded | Collapse (velocity passed into the spring). |
| Swipe **up** on collapsed | Hide until the next alarm interval (Motor keeps insisting, so the pill comes back). |
| Swipe **left/right** on collapsed | **Not used.** Horizontal swipes near the top-left conflict with OEM back gestures. Samsung uses vertical swipes on its own chip. |
| Several due | Collapsed shows glyph + bars + **count badge** ("3", pops with ζ .6). Expanded shows the first (most overdue/important) plus a small "+2" chip. Tapping the chip cycles with a horizontal content cross-fade, while the shape stays. |
| "hace 5 min" | Computed in JS from `cuando` and refreshed every 30 s. Use "ahora" if < 1 min. |
| Landscape | Collapsed pill only, never auto-expand. Sound/vibration still play. |
| Fullscreen video/game | Don't show. Rely on the heads-up notification. Detection is below this table. |
| Our own app in foreground | Don't show the island. Set a static flag in `MainActivity.onResume/onPause`, and the in-app UI handles it. `Pantalla` already calls `Burbuja.quitar()`. |
| Phone locked / screen off | No island (current `enUso` logic). Pantalla/notification as today. |
| Reduced motion | No spring overshoot, no blur, no bars. 150 ms fades. |

**Fullscreen detection:**
- **API 30+:** in the overlay view's `onApplyWindowInsets`, read `insets.isVisible(WindowInsets.Type.statusBars())`.
- **API 26-29:** use `View.setOnSystemUiVisibilityChangeListener` on the overlay view, which is still dispatched.
- **Fallback:** the classic trick is a 1 px wide, MATCH_PARENT high overlay without LAYOUT_IN_SCREEN. When its screen y equals 0, the status bar is hidden. [exp, verify]

---

## 6. Pitfalls checklist

- [ ] Window rect = hit area. Shrink after every collapse. Never use FLAG_NOT_TOUCHABLE (Android 12 occlusion block).
- [ ] Window sized for **target + overshoot + shadow**, or the bounce is clipped flat.
- [ ] Pill pinned `left:6px; top:6px; position:fixed`, so window resizes don't shift it.
- [ ] Content laid out at final width from the start, so there's no reflow during the morph.
- [ ] No `updateViewLayout` per frame.
- [ ] All JS-bridge calls `UI.post`. All WM calls wrapped in try/catch (BadToken, not-attached).
- [ ] `onRenderProcessGone` returns true, removes the window and falls back.
- [ ] No long-press/text selection/select/alert in the overlay WebView (no Activity).
- [ ] Gravity TOP|LEFT, not START (RTL).
- [ ] `layoutInDisplayCutoutMode = SHORT_EDGES` on 28+, or the window gets pushed below the cutout band.
- [ ] Re-measure insets on rotation. Never cache the status bar height across configuration changes.
- [ ] Below the status bar, unless the on-device test proves otherwise (the status bar window is above us).
- [ ] Haptic and sound fire at alarm time in Java, not after the WebView is ready.
- [ ] Destroy the WebView when nothing is due: `removeView` then `destroy()`, in that order.
- [ ] MIUI: background pop-up permission and Autostart. Samsung: battery "unrestricted".
- [ ] Don't show over our own app, in landscape auto-expand, or in fullscreen.
- [ ] `ANIMATOR_DURATION_SCALE == 0` → reduced motion.
- [ ] Remember `setTextZoom` clamping. Expanded height follows content.
- [ ] Playwright on PC: emulate 393x120 dp viewport, transparent background, and test interrupting (tap during expand).
  - Expect velocity carry-over and no jump.

---

## 7. Optional phase 2: really on top of the status bar

- To sit *on* the status bar like Hyper Island, the overlay must be `TYPE_ACCESSIBILITY_OVERLAY`, added from an `AccessibilityService`.
  - That is the dynamicSpot approach. Such windows are above the status bar and receive touches there.
- **Costs:**
  - The user enables the service in Settings > Accessibility.
  - On Android 13+ sideloaded apps first need "Allow restricted settings".
  - The service can be killed by OEM battery managers.
  - It is a sensitive permission.
- For a personal sideloaded app it's feasible. Build phase 1 so that the window *type and owner context* are the only things that change.

---

## Sources
- Chrome: CSS `linear()` easing (support 113+, generator): https://developer.chrome.com/docs/css-ui/css-linear-easing-function
- Apple: SwiftUI `Spring` (response / dampingRatio / duration-bounce): https://developer.apple.com/documentation/swiftui/spring
- Apple WWDC23 "Animate with springs": https://developer.apple.com/videos/play/wwdc2023/10158/
- Apple HIG Live Activities (160 pt max height, concentric corners): https://developer.apple.com/design/human-interface-guidelines/live-activities
- Android display cutouts / layoutInDisplayCutoutMode: https://developer.android.com/develop/ui/views/layout/display-cutout
- Untrusted touch events (Android 12, 0.8 opacity): https://medium.com/androiddevelopers/untrusted-touch-events-2c0e0b9c374c
- TYPE_APPLICATION_OVERLAY below critical system windows: AOSP WindowManager.LayoutParams; CommonsWare "SYSTEM_ALERT_WINDOW, Android O" https://commonsware.com/blog/2017/05/11/system_alert_window-updates.html
- Samsung Now Bar (One UI 7 / 9.5 leaks): https://www.gsmarena.com/newscomm-65773.php , https://www.91mobiles.com/hub/one-ui-9-5-live-notifications-dynamic-island-style-redesign/
- Xiaomi Hyper Island: https://www.gizchina.com/xiaomi-phones/your-xiaomi-screen-is-about-to-come-alive-with-hyper-island
- dynamicSpot uses AccessibilityService for its island: https://www.androidauthority.com/get-dynamic-island-on-android-phone-3211656
