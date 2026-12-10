package com.acuerdate.app;

import android.content.ComponentCallbacks;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.hardware.display.DisplayManager;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import android.util.DisplayMetrics;
import android.view.Display;
import android.view.DisplayCutout;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewTreeObserver;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * La isla: una pastilla negra arriba a la izquierda (debajo del reloj) que se abre cuando toca hacer algo
 * y estás usando el celular. Si la ignoras se mete en una pestañita en el borde izquierdo.
 * Es una ventana propia encima de las apps (no toca el sistema) con un WebView transparente que carga
 * www/isla.html; el resorte y el contenido viven ahí. Aquí: sonar y vibrar al instante, la ventana
 * (posición y tamaño los pide isla.js, solo en reposo), las acciones en segundo plano y el puente.
 * Contrato del puente: fuente/isla/NOTAS.md
 */
public final class Isla {
    private static final Handler UI = new Handler(Looper.getMainLooper());
    private static final ExecutorService FONDO = Executors.newSingleThreadExecutor();   // acciones: nunca en el hilo del WebView
    private static final long ESPERA_LISTO = 3000;
    private static final long DIA = 86_400_000L;

    private static Context app;                 // contexto de la ventana (API 30+) o de la app
    private static WindowManager wm;
    private static volatile FrameLayout raiz;
    private static WebView web;
    private static WindowManager.LayoutParams lp;
    private static boolean listo, porLlegar, recorteVisto;
    private static ComponentCallbacks giro;
    private static volatile long sonandoHasta;  // mientras vibra la alarma, los toques hápticos no la cortan
    private static volatile int episodio;       // sube con cada llega(): un cerrar() viejo no tumba una isla nueva
    private static volatile String ultimo = "";  // lo que acaba de sonar: va primero
    private static final Set<String> recientes = Collections.synchronizedSet(new HashSet<String>());  // avisadas en esta tanda
    private static int islaX, islaY;            // dónde vive la isla en reposo (px, pantalla)
    private static String deshacerId, deshacerCopia, deshacerPr;   // la tarea y los puntos/racha antes de la última acción
    private static volatile long sonoEn;        // cuándo sonó: el respaldo solo avisa si fue hace ≤ 5 s

    static boolean puede(Context c) { return Settings.canDrawOverlays(c); }

    // ------------------------------------------------------------ desde Motor

    /** suena y vibra ya mismo, y abre (o actualiza) la isla con "id" primero; "avisadas" = lo que sonó en esta tanda */
    static void mostrar(Context c0, boolean fuerte, String id, List<String> avisadas) {
        final Context c = c0.getApplicationContext();
        sonar(c, fuerte);
        ultimo = id == null ? "" : id;
        synchronized (recientes) { recientes.clear(); if (avisadas != null) recientes.addAll(avisadas); }
        UI.post(new Runnable() { public void run() {
            try {
                if (raiz == null) crear(c);
                if (listo) llegar(); else porLlegar = true;
            } catch (Throwable e) { quitarYa(); respaldo(c); }
        } });
    }

    /** Motor.reprogramar: algo cambió (lo marcaste en la notificación, en la app o en la isla) */
    static void refrescar(final Context c, boolean hayVencidas) {
        if (raiz == null) return;
        conEstado(c.getApplicationContext(), "window.refresca && refresca(");
        // la isla se despide sola con su animación; si en 6 s no lo hizo (página trabada), se quita igual
        UI.removeCallbacks(seguro);
        if (!hayVencidas) UI.postDelayed(seguro, 6000);
    }

    private static final Runnable seguro = new Runnable() { public void run() {
        final Context a = app; if (raiz == null || a == null) return;
        FONDO.execute(new Runnable() { public void run() {      // leer Datos nunca en el hilo principal
            boolean vacia;
            try { vacia = new JSONObject(estado(a)).getJSONArray("tareas").length() == 0; } catch (Exception e) { vacia = true; }
            if (vacia) UI.post(new Runnable() { public void run() { quitarYa(); } });
        } });
    } };

    /** calcula el estado en segundo plano (toma el candado de Datos) y se lo pasa a la página: prefijo + estado + ")" */
    private static void conEstado(final Context a, final String prefijo) {
        if (a == null) return;
        FONDO.execute(new Runnable() { public void run() {
            final String e = estado(a);
            UI.post(new Runnable() { public void run() { js(prefijo + e + ")"); } });
        } });
    }

    /** la quita ya (sin animación): al abrir la pantalla completa, por ejemplo */
    static void quitar() { UI.post(new Runnable() { public void run() { quitarYa(); } }); }

    // ------------------------------------------------------------ estado para isla.js

    /**
     * {tareas, viejas, vieja, ultimo, ep, pr:{racha, ultDia}, ahora, sinMov, auto, geo:{x, y, ancho, alto}}.
     * tareas: vencidas de las últimas 24 h o que sonaron en esta tanda; las más viejas solo se cuentan (viejas) y
     * "+N más" abre la pantalla completa con la primera (vieja). geo en dp: dónde vive la isla y el tamaño de la pantalla.
     */
    static String estado(Context c) {
        JSONObject o = new JSONObject();
        try {
            long ahora = System.currentTimeMillis();
            JSONObject d = Datos.leer(c);
            JSONArray a = new JSONArray();
            int viejas = 0; String vieja = "";
            for (JSONObject t : Motor.pendientes(d)) {
                long w = t.optLong("cuando");
                if (w <= 0 || w > ahora + 15_000) continue;
                String id = t.optString("id");
                if (w < ahora - DIA && !recientes.contains(id) && !id.equals(ultimo)) { if (viejas++ == 0) vieja = id; continue; }
                JSONObject x = new JSONObject();
                String[] k = {"id", "t", "cuando", "imp", "avisos", "empezo", "orig", "pos", "rep"};
                for (String s : k) if (t.has(s)) x.put(s, t.get(s));
                a.put(x);
            }
            o.put("tareas", a).put("viejas", viejas).put("vieja", vieja).put("ultimo", ultimo).put("ep", episodio);
            JSONObject pr = d.optJSONObject("pr");
            o.put("pr", new JSONObject().put("racha", pr == null ? 0 : pr.optInt("racha")).put("ultDia", pr == null ? "" : pr.optString("ultDia")));
            o.put("ahora", ahora);
            o.put("sinMov", sinMovimiento(c));
            DisplayMetrics m = c.getResources().getDisplayMetrics();
            int[] pant = pantalla(c);
            o.put("geo", new JSONObject().put("x", Math.round(islaX / m.density)).put("y", Math.round(islaY / m.density))
                    .put("ancho", Math.round(pant[0] / m.density)).put("alto", Math.round(pant[1] / m.density)));
            o.put("auto", pant[1] >= pant[0]);      // de lado: solo la pastilla, no se abre sola
        } catch (Exception ignored) { }
        return o.toString();
    }

    // ------------------------------------------------------------ la ventana

    private static void crear(final Context c0) {
        Context c = c0;
        if (Build.VERSION.SDK_INT >= 30) {
            try {
                Display dp = c0.getSystemService(DisplayManager.class).getDisplay(Display.DEFAULT_DISPLAY);
                c = c0.createDisplayContext(dp).createWindowContext(WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY, null);
            } catch (Exception e) { c = c0; }
        }
        app = c;
        wm = (WindowManager) c.getSystemService(Context.WINDOW_SERVICE);
        listo = false; porLlegar = false; recorteVisto = false;

        web = new WebView(c);
        web.setBackgroundColor(Color.TRANSPARENT);
        web.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        web.setVerticalScrollBarEnabled(false); web.setHorizontalScrollBarEnabled(false);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setLongClickable(false);
        web.setHapticFeedbackEnabled(true);
        web.setOnLongClickListener(new View.OnLongClickListener() { public boolean onLongClick(View v) { return true; } });  // sin Activity: nada de selección de texto
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(false);
        s.setAllowFileAccess(false);
        float escala = c.getResources().getConfiguration().fontScale;
        s.setTextZoom(Math.max(100, Math.min(130, Math.round(escala * 100))));   // letra grande sí, pero sin romper la isla
        if (Build.VERSION.SDK_INT >= 26) s.setSafeBrowsingEnabled(false);       // contenido local, sin revisar
        web.addJavascriptInterface(new Puente(), "Nativo");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return Nube.servir(v.getContext(), r); }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                // el motor del WebView se cayó: fuera la isla. Si fue recién sonando, aviso arriba en silencio;
                // si ya estaba en la pestaña (el sistema lo mata por memoria), limpieza callada y nada más
                Context a = app; quitarYa(); if (a != null) respaldo(a); return true;
            }
        });

        // la raíz se entera de los toques fuera de la ventana (para cerrar la isla abierta)
        raiz = new FrameLayout(c) {
            @Override public boolean dispatchTouchEvent(MotionEvent e) {
                if (e.getActionMasked() == MotionEvent.ACTION_OUTSIDE) { js("window.fuera && fuera()"); return false; }
                return super.dispatchTouchEvent(e);
            }
        };
        raiz.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        // API 28-29: el recorte de la cámara solo se conoce ya adjuntada; se vuelve a colocar una vez
        raiz.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            public WindowInsets onApplyWindowInsets(View v, WindowInsets in) {
                if (Build.VERSION.SDK_INT >= 28 && Build.VERSION.SDK_INT < 30 && !recorteVisto && in.getDisplayCutout() != null) {
                    recorteVisto = true;
                    UI.post(new Runnable() { public void run() {
                        if (raiz == null) return;
                        colocar(app); lp.x = islaX; lp.y = islaY; actualizar();
                        conEstado(app, "window.refresca && refresca(");
                    } });
                }
                return in;
            }
        });

        // nace invisible y sin tocarse (FLAG_NOT_TOUCHABLE) hasta que la página avise listo()
        lp = new WindowManager.LayoutParams(px(c, 1), px(c, 1),
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE            // nunca roba el teclado ni el "atrás"
                        | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL       // lo de fuera va a la app de abajo
                        | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE         // mientras carga, invisible: que no se coma nada
                        | WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH   // ...pero nos avisa para cerrarla
                        | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                        | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS
                        | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
                PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.TOP | Gravity.LEFT;            // LEFT y no START: no se voltea en idiomas de derecha a izquierda
        if (Build.VERSION.SDK_INT >= 28) lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        lp.windowAnimations = 0;
        lp.alpha = 0f;
        lp.setTitle("Acuerdate-Isla");
        colocar(c);
        lp.x = islaX; lp.y = islaY;
        wm.addView(raiz, lp);
        web.loadUrl(Nube.ORIGEN + "isla.html");

        // girar el celular o cambiar el tamaño de letra: se vuelve a calcular dónde vive la isla
        giro = new ComponentCallbacks() {
            public void onConfigurationChanged(Configuration n) {
                if (raiz == null) return;
                colocar(app);
                conEstado(app, "window.refresca && refresca(");
            }
            public void onLowMemory() { }
        };
        c.getApplicationContext().registerComponentCallbacks(giro);

        UI.removeCallbacks(tarde);
        UI.postDelayed(tarde, ESPERA_LISTO);
    }

    /** si la página no estuvo lista en 3 s: aviso normal (no la pantalla completa: estás usando el celular) */
    private static final Runnable tarde = new Runnable() { public void run() {
        if (raiz != null && !listo) { Context a = app; quitarYa(); if (a != null) respaldo(a); }
    } };

    /** isla en x = 8 dp (o a la derecha del recorte de la cámara si está a la izquierda); y = 4 dp debajo de la barra de estado */
    private static void colocar(Context c) {
        int[] z = zonaSuperior(c);
        int[] pant = pantalla(c);
        int x = px(c, 8), y = Math.max(z[0], px(c, 4)) + px(c, 4);
        if (z[1] >= 0 && z[2] > 0 && z[2] < pant[0] * 0.4f && z[1] < px(c, 140)) {
            x = z[2] + px(c, 8);
            y = Math.max(y, z[3] + px(c, 4));
        }
        islaX = x; islaY = y;
    }

    /** {barra de estado, recorte izq, recorte der, recorte abajo} en px; recorte -1 si no hay */
    static int[] zonaSuperior(Context c) {
        int sb = 0, cl = -1, cr = -1, cb = 0;
        try {
            if (Build.VERSION.SDK_INT >= 30) {
                WindowInsets in = c.getSystemService(WindowManager.class).getCurrentWindowMetrics().getWindowInsets();
                sb = in.getInsetsIgnoringVisibility(WindowInsets.Type.statusBars()).top;
                DisplayCutout dc = in.getDisplayCutout();
                if (dc != null) for (Rect r : dc.getBoundingRects()) if (r.top == 0) { cl = r.left; cr = r.right; cb = r.bottom; }
            } else if (Build.VERSION.SDK_INT >= 28 && raiz != null && raiz.getRootWindowInsets() != null) {
                DisplayCutout dc = raiz.getRootWindowInsets().getDisplayCutout();
                if (dc != null) for (Rect r : dc.getBoundingRects()) if (r.top == 0) { cl = r.left; cr = r.right; cb = r.bottom; }
            }
        } catch (Exception ignored) { }
        if (sb == 0) {
            int id = c.getResources().getIdentifier("status_bar_height", "dimen", "android");
            sb = id > 0 ? c.getResources().getDimensionPixelSize(id) : px(c, 24);
        }
        return new int[]{sb, cl, cr, cb};
    }

    /** {ancho, alto} de la pantalla en px */
    static int[] pantalla(Context c) {
        try {
            if (Build.VERSION.SDK_INT >= 30) {
                Rect b = c.getSystemService(WindowManager.class).getCurrentWindowMetrics().getBounds();
                return new int[]{b.width(), b.height()};
            }
            DisplayMetrics m = new DisplayMetrics();
            ((WindowManager) c.getSystemService(Context.WINDOW_SERVICE)).getDefaultDisplay().getRealMetrics(m);
            return new int[]{m.widthPixels, m.heightPixels};
        } catch (Exception e) {
            DisplayMetrics m = c.getResources().getDisplayMetrics();
            return new int[]{m.widthPixels, m.heightPixels};
        }
    }

    private static void actualizar() {
        try { if (raiz != null) wm.updateViewLayout(raiz, lp); } catch (Exception ignored) { }   // BadToken / no adjunta
    }

    private static void llegar() {
        porLlegar = false;
        episodio++;
        final Context a0 = app; if (a0 == null) return;
        FONDO.execute(new Runnable() { public void run() {       // el estado lee Datos: en segundo plano
            final String e = estado(a0);
            UI.post(new Runnable() { public void run() {
                js("window.llega && llega(" + e + ")");
                try {
                    JSONArray a = new JSONObject(e).getJSONArray("tareas");
                    if (a.length() > 0 && raiz != null) raiz.announceForAccessibility("Recordatorio: " + a.getJSONObject(0).optString("t"));
                } catch (Exception ignored) { }
            } });
        } });
    }

    private static void js(String codigo) {
        try { if (web != null) web.evaluateJavascript(codigo, null); } catch (Exception ignored) { }
    }

    private static void quitarYa() {
        UI.removeCallbacks(tarde); UI.removeCallbacks(seguro);
        FrameLayout r = raiz; WebView w = web;
        raiz = null; web = null; listo = false; porLlegar = false;
        if (giro != null && app != null) { try { app.getApplicationContext().unregisterComponentCallbacks(giro); } catch (Exception ignored) { } }
        giro = null;
        if (r != null) { try { wm.removeView(r); } catch (Exception ignored) { } }
        if (w != null) { try { w.stopLoading(); w.removeJavascriptInterface("Nativo"); w.destroy(); } catch (Exception ignored) { } }   // primero quitar la vista, después destruir
    }

    /** sin isla posible: la misma tarea que sonó, arriba y en silencio (ya sonó), solo si fue hace ≤ 5 s */
    private static void respaldo(Context c) {
        final Context a = c.getApplicationContext(); final String id = ultimo; final long hace = System.currentTimeMillis() - sonoEn;
        FONDO.execute(new Runnable() { public void run() {
            try { Motor.respaldoIsla(a, id, hace); } catch (Exception ignored) { }
        } });
    }

    // ------------------------------------------------------------ acciones (en segundo plano) y deshacer

    /** guarda cómo estaba la tarea, hace la acción y devuelve los puntos; todo bajo el mismo candado que Motor */
    static int accionConCopia(Context c, String id, String tipo) {
        synchronized (Datos.class) {
            JSONObject d = Datos.leer(c), t = Datos.buscar(d, id), pr = d.optJSONObject("pr");
            deshacerId = t == null ? null : id;
            deshacerCopia = t == null ? null : t.toString();
            deshacerPr = pr == null ? null : pr.toString();     // racha, ultDia, mejor y puntos: todo vuelve con Deshacer
            return Motor.accion(c, id, tipo);
        }
    }

    /** vuelve la tarea a como estaba antes de la última acción y devuelve los puntos de "Hecho" */
    static boolean deshacer(Context c, String id) {
        boolean ok = false;
        synchronized (Datos.class) {
            try {
                if (id != null && id.equals(deshacerId) && deshacerCopia != null) {
                    JSONObject d = Datos.leer(c), t = Datos.buscar(d, id), antes = new JSONObject(deshacerCopia);
                    if (t != null) {
                        List<String> claves = new ArrayList<>();
                        for (Iterator<String> it = t.keys(); it.hasNext(); ) claves.add(it.next());
                        for (String k : claves) t.remove(k);
                        for (Iterator<String> it = antes.keys(); it.hasNext(); ) { String k = it.next(); t.put(k, antes.get(k)); }
                        if (deshacerPr != null) d.put("pr", new JSONObject(deshacerPr)); else Motor.quitarPremio(d, id);
                        Datos.guardar(c, d);
                        ok = true;
                        // Motor.accion canceló su notificación: si sigue vencida, vuelve a la barra (callada, ya sonó)
                        long ahora = System.currentTimeMillis();
                        if (t.optLong("cuando") > 0 && t.optLong("cuando") <= ahora + 15_000) {
                            try { Motor.avisar(c, t, ahora, d.optJSONObject("aj"), true, true); } catch (Exception ignored) { }
                        }
                    }
                }
            } catch (Exception ignored) { }
            deshacerId = null; deshacerCopia = null; deshacerPr = null;
        }
        if (ok) Motor.reprogramar(c);
        return ok;
    }

    // ------------------------------------------------------------ puente con isla.js (llega en el hilo del WebView)

    static final class Puente {
        @JavascriptInterface public String estado() { return Isla.estado(app); }

        /** la página cargó sus letras: se hace visible y tocable, y se abre */
        @JavascriptInterface public void listo() {
            UI.post(new Runnable() { public void run() {
                if (raiz == null) return;
                listo = true; UI.removeCallbacks(tarde);
                lp.alpha = 1f;
                lp.flags &= ~WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
                actualizar();
                if (porLlegar) llegar();
            } });
        }

        /** no bloquea: corre en segundo plano y responde con hecha(id, tipo, puntos, estado) */
        @JavascriptInterface public void accion(final String id, final String tipo) {
            final Context a = app;
            if (a == null || id == null || tipo == null || !tipo.matches("hecho|haciendo|p15|p60|nohare")) return;
            FONDO.execute(new Runnable() { public void run() {
                int g = 0;
                try { g = accionConCopia(a, id, tipo); } catch (Exception ignored) { }
                final String js = "window.hecha && hecha(" + JSONObject.quote(id) + "," + JSONObject.quote(tipo) + "," + g + "," + Isla.estado(a) + ")";
                UI.post(new Runnable() { public void run() { js(js); } });
            } });
        }

        /** "Deshacer" (después de Hecho): responde con deshecho(id, ok, estado) */
        @JavascriptInterface public void deshacer(final String id) {
            final Context a = app;
            if (a == null || id == null) return;
            FONDO.execute(new Runnable() { public void run() {
                boolean ok = false;
                try { ok = Isla.deshacer(a, id); } catch (Exception ignored) { }
                final String js = "window.deshecho && deshecho(" + JSONObject.quote(id) + "," + ok + "," + Isla.estado(a) + ")";
                UI.post(new Runnable() { public void run() { js(js); } });
            } });
        }

        /** abre la pantalla completa de ese recordatorio (Pantalla quita la isla) */
        @JavascriptInterface public void abrir(final String id) {
            UI.post(new Runnable() { public void run() {
                Context a = app; if (a == null) return;
                try {
                    a.startActivity(new Intent(a, Pantalla.class).putExtra("id", id).putExtra("bloq", false)
                            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP));
                } catch (Exception ignored) { }
                quitarYa();
            } });
        }

        /** la ventana pasa a (x, y, w, h) en dp de pantalla; responde tamanoListo() después del siguiente layout */
        @JavascriptInterface public void ventana(final int x, final int y, final int w, final int h) {
            UI.post(new Runnable() { public void run() {
                if (raiz == null) return;
                int[] pant = pantalla(app);
                int nx = Math.max(0, Math.min(px(app, x), pant[0] - 1)), ny = Math.max(-px(app, 8), Math.min(px(app, y), pant[1] - 1));
                int nw = Math.max(1, Math.min(px(app, w), pant[0] - nx)), nh = Math.max(1, Math.min(px(app, h), pant[1] - Math.max(0, ny)));
                if (nx == lp.x && ny == lp.y && nw == lp.width && nh == lp.height) { js("window.tamanoListo && tamanoListo()"); return; }
                lp.x = nx; lp.y = ny; lp.width = nw; lp.height = nh;
                final FrameLayout r = raiz;
                r.getViewTreeObserver().addOnGlobalLayoutListener(new ViewTreeObserver.OnGlobalLayoutListener() {
                    public void onGlobalLayout() {
                        try { r.getViewTreeObserver().removeOnGlobalLayoutListener(this); } catch (Exception ignored) { }
                        js("window.tamanoListo && tamanoListo()");
                    }
                });
                // sin exclusión de gestos: la pestaña se abre con un toque y el "atrás" del sistema sigue funcionando
                actualizar();
            } });
        }

        /** se fue (no queda nada, o la guardaste); se ignora si ya llegó otro aviso después (ep viejo) */
        @JavascriptInterface public void cerrar(final int ep) {
            UI.post(new Runnable() { public void run() {
                if (porLlegar || ep != episodio) return;
                quitarYa();
            } });
        }

        /** toque háptico: suave al abrirse, fuerte al confirmar */
        @JavascriptInterface public void tic(final boolean fuerte) {
            UI.post(new Runnable() { public void run() { if (raiz != null) vibrito(raiz, fuerte); } });
        }
    }

    // ------------------------------------------------------------ sonido y vibración

    private static void sonar(Context c, boolean fuerte) {
        sonoEn = System.currentTimeMillis();
        AudioManager am = c.getSystemService(AudioManager.class);
        int modo = am == null ? AudioManager.RINGER_MODE_NORMAL : am.getRingerMode();
        AudioAttributes aa = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build();
        if (modo != AudioManager.RINGER_MODE_SILENT) {            // en silencio: ni suena ni vibra
            sonandoHasta = System.currentTimeMillis() + (fuerte ? 2400 : 900);
            try {
                Vibrator v = c.getSystemService(Vibrator.class);
                if (v != null && v.hasVibrator())
                    v.vibrate(VibrationEffect.createWaveform(fuerte ? new long[]{0, 600, 200, 600, 200, 600} : new long[]{0, 300, 150, 300}, -1), aa);
            } catch (Exception ignored) { }
        }
        if (modo != AudioManager.RINGER_MODE_NORMAL) return;
        try {
            Ringtone r = RingtoneManager.getRingtone(c, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION));
            if (r != null) { r.setAudioAttributes(aa); r.play(); }
        } catch (Exception ignored) { }
    }

    private static void vibrito(View v, boolean fuerte) {
        if (System.currentTimeMillis() < sonandoHasta) return;
        boolean ok = false;
        try {
            if (Build.VERSION.SDK_INT >= 30)
                ok = v.performHapticFeedback(fuerte ? HapticFeedbackConstants.CONFIRM : HapticFeedbackConstants.CLOCK_TICK);
        } catch (Exception ignored) { }
        if (ok) return;
        try {
            Vibrator vb = v.getContext().getSystemService(Vibrator.class);
            if (vb == null || !vb.hasVibrator()) return;
            if (Build.VERSION.SDK_INT >= 29) vb.vibrate(VibrationEffect.createPredefined(fuerte ? VibrationEffect.EFFECT_CLICK : VibrationEffect.EFFECT_TICK));
            else vb.vibrate(VibrationEffect.createOneShot(fuerte ? 20 : 8, VibrationEffect.DEFAULT_AMPLITUDE));
        } catch (Exception ignored) { }
    }

    private static boolean sinMovimiento(Context c) {
        try { return Settings.Global.getFloat(c.getContentResolver(), Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f; }
        catch (Exception e) { return false; }
    }

    static int px(Context c, float dp) { return Math.round(dp * c.getResources().getDisplayMetrics().density); }
}
