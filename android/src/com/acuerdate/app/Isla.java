package com.acuerdate.app;

import android.animation.ValueAnimator;
import android.content.Context;
import android.content.Intent;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PathMeasure;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Typeface;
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
import android.text.StaticLayout;
import android.text.TextPaint;
import android.text.TextUtils;
import android.util.DisplayMetrics;
import android.view.Choreographer;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.MotionEvent;
import android.view.VelocityTracker;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.view.animation.OvershootInterpolator;
import org.json.JSONObject;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * La "isla": el recordatorio aparece arriba a la izquierda con un estirón elástico (estilo Spotify / isla dinámica).
 * 100% nativa (Canvas + resortes en Choreographer): arranca al instante y va a 60 fps.
 *  - Se queda abierta aunque toques otras cosas. Deslizar a la IZQUIERDA la quita; a la DERECHA abre la pestañita con más info.
 *  - A los 6 s sin tocarla se hace bolita. La bolita se arrastra; soltarla en la X la quita. Tocarla la vuelve a abrir.
 */
public final class Isla {
    private static final Handler UI = new Handler(Looper.getMainLooper());
    private static final ExecutorService FONDO = Executors.newSingleThreadExecutor();
    private static final long DIA = 86_400_000L;

    private static Context app;
    private static WindowManager wm;
    private static Vista vista;
    private static WindowManager.LayoutParams lp;
    private static Equis equis;
    private static WindowManager.LayoutParams lpX;
    private static volatile String ultimo;
    private static final Set<String> recientes = Collections.synchronizedSet(new HashSet<String>());
    private static String deshacerId, deshacerCopia, deshacerPr;
    private static long sonandoHasta;
    static Typeface fTitulo, fNegrita, fTexto;

    static boolean puede(Context c) { return Settings.canDrawOverlays(c); }

    // ------------------------------------------------------------ entrada desde Motor
    static void mostrar(Context c0, final boolean fuerte, String id, List<String> avisadas) {
        app = c0.getApplicationContext();
        ultimo = id;
        if (avisadas != null) recientes.addAll(avisadas);
        sonar(app, fuerte);
        FONDO.execute(new Runnable() { public void run() {
            final List<Tarea> l = cargar(app);
            UI.post(new Runnable() { public void run() {
                if (l.isEmpty()) return;
                try {
                    if (vista == null) crear(app);
                    vista.llega(l);
                } catch (Exception e) { quitarYa(); }
            } });
        } });
    }

    /** Motor reprogramó: si no queda nada vencido, la isla se despide; si cambió algo, se actualiza */
    static void refrescar(final Context c, final boolean hayVencidas) {
        if (vista == null) return;
        if (!hayVencidas) { recientes.clear(); UI.post(new Runnable() { public void run() { if (vista != null && !vista.ocupada()) vista.salir(); } }); return; }
        FONDO.execute(new Runnable() { public void run() {
            final List<Tarea> l = cargar(c);
            UI.post(new Runnable() { public void run() { if (vista != null) vista.refrescar(l); } });
        } });
    }

    static void quitar() { UI.post(new Runnable() { public void run() { quitarYa(); } }); }

    // ------------------------------------------------------------ datos
    static final class Tarea {
        String id, titulo, nota, plan, rep; long cuando, empezo; boolean imp;
    }

    static List<Tarea> cargar(Context c) {
        List<Tarea> l = new ArrayList<>();
        try {
            long ahora = System.currentTimeMillis();
            JSONObject d = Datos.leer(c);
            for (JSONObject t : Motor.pendientes(d)) {
                long w = t.optLong("cuando");
                if (w <= 0 || w > ahora + 15_000) continue;
                String id = t.optString("id");
                if (w < ahora - DIA && !recientes.contains(id) && !id.equals(ultimo)) continue;
                Tarea x = new Tarea();
                x.id = id; x.titulo = t.optString("t"); x.nota = t.optString("n").trim(); x.plan = t.optString("si").trim();
                x.rep = t.optString("rep"); x.cuando = w; x.empezo = t.optLong("empezo"); x.imp = t.optBoolean("imp");
                l.add(x);
            }
            final String u = ultimo;
            Collections.sort(l, new Comparator<Tarea>() { public int compare(Tarea a, Tarea b) {
                if (a.id.equals(u)) return -1; if (b.id.equals(u)) return 1;
                return Long.compare(b.cuando, a.cuando);
            } });
        } catch (Exception ignored) { }
        return l;
    }

    static int accionConCopia(Context c, String id, String tipo) {
        synchronized (Datos.class) {
            JSONObject d = Datos.leer(c), t = Datos.buscar(d, id), pr = d.optJSONObject("pr");
            deshacerId = t == null ? null : id;
            deshacerCopia = t == null ? null : t.toString();
            deshacerPr = pr == null ? null : pr.toString();
            return Motor.accion(c, id, tipo);
        }
    }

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
                    }
                }
            } catch (Exception ignored) { }
            deshacerId = null; deshacerCopia = null; deshacerPr = null;
        }
        if (ok) Motor.reprogramar(c);
        return ok;
    }

    // ------------------------------------------------------------ ventana
    static int px(Context c, float dp) { return Math.round(dp * c.getResources().getDisplayMetrics().density); }

    static int barra(Context c) {
        int sb = 0;
        try {
            if (Build.VERSION.SDK_INT >= 30)
                sb = c.getSystemService(WindowManager.class).getCurrentWindowMetrics().getWindowInsets().getInsetsIgnoringVisibility(WindowInsets.Type.statusBars()).top;
        } catch (Exception ignored) { }
        if (sb == 0) { int id = c.getResources().getIdentifier("status_bar_height", "dimen", "android"); sb = id > 0 ? c.getResources().getDimensionPixelSize(id) : px(c, 24); }
        return sb;
    }

    static int[] pantalla(Context c) {
        try {
            if (Build.VERSION.SDK_INT >= 30) { Rect b = c.getSystemService(WindowManager.class).getCurrentWindowMetrics().getBounds(); return new int[]{b.width(), b.height()}; }
            DisplayMetrics m = new DisplayMetrics();
            ((WindowManager) c.getSystemService(Context.WINDOW_SERVICE)).getDefaultDisplay().getRealMetrics(m);
            return new int[]{m.widthPixels, m.heightPixels};
        } catch (Exception e) { DisplayMetrics m = c.getResources().getDisplayMetrics(); return new int[]{m.widthPixels, m.heightPixels}; }
    }

    private static WindowManager.LayoutParams params(int w, int h, boolean tocable) {
        WindowManager.LayoutParams p = new WindowManager.LayoutParams(w, h, WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                        | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                        | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED
                        | (tocable ? 0 : WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE),
                PixelFormat.TRANSLUCENT);
        p.gravity = Gravity.TOP | Gravity.LEFT;
        if (Build.VERSION.SDK_INT >= 28) p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        p.windowAnimations = 0;
        return p;
    }

    private static void fuentes(Context c) {
        if (fTitulo != null) return;
        try {
            fTitulo = new Typeface.Builder(c.getAssets(), "www/fonts/Bricolage.ttf").setFontVariationSettings("'wght' 700, 'wdth' 88").build();
            fNegrita = Typeface.createFromAsset(c.getAssets(), "www/fonts/Atkinson-Bold.ttf");
            fTexto = Typeface.createFromAsset(c.getAssets(), "www/fonts/Atkinson-Regular.ttf");
        } catch (Exception e) { fTitulo = null; }
        if (fTitulo == null) fTitulo = Typeface.DEFAULT_BOLD;
        if (fNegrita == null) fNegrita = Typeface.DEFAULT_BOLD;
        if (fTexto == null) fTexto = Typeface.DEFAULT;
    }

    private static void crear(Context c) {
        fuentes(c);
        wm = (WindowManager) c.getSystemService(Context.WINDOW_SERVICE);
        vista = new Vista(c);
        lp = params(1, 1, true);
        wm.addView(vista, lp);
    }

    static void ventana(int x, int y, int w, int h) {
        if (vista == null || lp == null) return;
        if (lp.x == x && lp.y == y && lp.width == w && lp.height == h) return;
        lp.x = x; lp.y = y; lp.width = w; lp.height = h;
        try { wm.updateViewLayout(vista, lp); } catch (Exception ignored) { }
    }

    static void quitarYa() {
        try { if (vista != null) { vista.parar(); wm.removeView(vista); } } catch (Exception ignored) { }
        try { if (equis != null) wm.removeView(equis); } catch (Exception ignored) { }
        vista = null; lp = null; equis = null; lpX = null;
    }

    // ------------------------------------------------------------ sonido y vibración
    private static void sonar(Context c, boolean fuerte) {
        AudioManager am = c.getSystemService(AudioManager.class);
        int modo = am == null ? AudioManager.RINGER_MODE_NORMAL : am.getRingerMode();
        AudioAttributes aa = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build();
        if (modo != AudioManager.RINGER_MODE_SILENT) {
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

    static void tic(View v, boolean fuerte) {
        if (System.currentTimeMillis() < sonandoHasta) return;
        try {
            if (Build.VERSION.SDK_INT >= 30) { v.performHapticFeedback(fuerte ? HapticFeedbackConstants.CONFIRM : HapticFeedbackConstants.CLOCK_TICK); return; }
            Vibrator vb = v.getContext().getSystemService(Vibrator.class);
            if (vb == null || !vb.hasVibrator()) return;
            if (Build.VERSION.SDK_INT >= 29) vb.vibrate(VibrationEffect.createPredefined(fuerte ? VibrationEffect.EFFECT_CLICK : VibrationEffect.EFFECT_TICK));
            else vb.vibrate(VibrationEffect.createOneShot(fuerte ? 20 : 8, VibrationEffect.DEFAULT_AMPLITUDE));
        } catch (Exception ignored) { }
    }

    // ------------------------------------------------------------ resorte (física real: masa-resorte-amortiguador)
    static final class Resorte {
        float x, v, meta, k, z;
        Resorte(float x) { this.x = x; this.meta = x; config(300, .8f); }
        Resorte config(float k, float z) { this.k = k; this.z = z; return this; }
        void ir(float m) { meta = m; }
        void ya(float m) { meta = m; x = m; v = 0; }
        boolean paso(float dt) {
            float c = 2f * z * (float) Math.sqrt(k), h = dt / 4f;
            for (int i = 0; i < 4; i++) { float a = -k * (x - meta) - c * v; v += a * h; x += v * h; }
            if (Math.abs(x - meta) < .4f && Math.abs(v) < 4f) { x = meta; v = 0; return false; }
            return true;
        }
    }

    // ------------------------------------------------------------ la X para soltar la bolita
    static final class Equis extends View {
        float s = 0, cerca = 0; final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        Equis(Context c) { super(c); }
        @Override protected void onDraw(Canvas k) {
            float cx = getWidth() / 2f, cy = getHeight() / 2f, r = getWidth() * .32f * s * (1 + .22f * cerca);
            if (r <= 0) return;
            p.setStyle(Paint.Style.FILL); p.setColor(cerca > .5f ? 0xF2E5483D : 0xE6141418); k.drawCircle(cx, cy, r, p);
            p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(r * .09f); p.setColor(Color.WHITE); p.setStrokeCap(Paint.Cap.ROUND);
            float a = r * .32f; k.drawLine(cx - a, cy - a, cx + a, cy + a, p); k.drawLine(cx - a, cy + a, cx + a, cy - a, p);
        }
    }

    // ------------------------------------------------------------ la vista
    static final class Vista extends View implements Choreographer.FrameCallback {
        static final int CARTA = 0, BOLA = 1, CONFIRMA = 2, SALE = 3;
        final float dp;
        int modo = SALE;
        List<Tarea> tareas = new ArrayList<>();
        Tarea t;
        final Resorte L = new Resorte(0), T = new Resorte(0), R = new Resorte(0), B = new Resorte(0);
        final Resorte conte = new Resorte(0).config(320, 1f), desliz = new Resorte(0).config(420, .86f), deta = new Resorte(0).config(260, .82f);
        float sw, sh, top, ancho, alto, altoDeta, margen;
        boolean luego, conDetalle, corriendo, arrastrando, tocando, sobreX;
        long ultimoTick, nacio;
        String cTitulo = "", cSub = ""; int cColor; boolean cDeshacer; long cHasta;
        StaticLayout lTitulo, lDeta;
        final TextPaint pMeta = new TextPaint(Paint.ANTI_ALIAS_FLAG), pTit = new TextPaint(Paint.ANTI_ALIAS_FLAG),
                pBtn = new TextPaint(Paint.ANTI_ALIAS_FLAG), pDeta = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        final Paint pFondo = new Paint(Paint.ANTI_ALIAS_FLAG), pBorde = new Paint(Paint.ANTI_ALIAS_FLAG), pHilo = new Paint(Paint.ANTI_ALIAS_FLAG),
                pBoton = new Paint(Paint.ANTI_ALIAS_FLAG);
        final RectF rc = new RectF(), tmp = new RectF();
        final RectF[] botones = {new RectF(), new RectF(), new RectF()};
        final RectF zonaTitulo = new RectF(), zonaDeshacer = new RectF();
        final Path camino = new Path();
        float rx0, ry0; int lx0, ly0; VelocityTracker vt; final int slop;

        Vista(Context c) {
            super(c);
            dp = c.getResources().getDisplayMetrics().density;
            slop = ViewConfiguration.get(c).getScaledTouchSlop();
            setLayerType(LAYER_TYPE_HARDWARE, null);
            pFondo.setColor(Color.BLACK);
            pBorde.setStyle(Paint.Style.STROKE); pBorde.setStrokeWidth(dp); pBorde.setColor(0x33FFFFFF);
            pHilo.setStyle(Paint.Style.STROKE); pHilo.setStrokeCap(Paint.Cap.ROUND); pHilo.setStrokeJoin(Paint.Join.ROUND); pHilo.setColor(0xFFE5483D);
            pMeta.setTypeface(fTexto); pMeta.setTextSize(13.5f * sp()); pMeta.setColor(0xFFA3A3AD);
            pTit.setTypeface(fTitulo); pTit.setTextSize(20f * sp()); pTit.setColor(Color.WHITE);
            pBtn.setTypeface(fNegrita); pBtn.setTextSize(15.5f * sp()); pBtn.setTextAlign(Paint.Align.CENTER);
            pDeta.setTypeface(fTexto); pDeta.setTextSize(14.5f * sp()); pDeta.setColor(0xFFD6D6DE);
            margen = 10 * dp;
            medirPantalla();
        }
        float sp() { return getResources().getDisplayMetrics().scaledDensity; }

        void medirPantalla() {
            int[] p = pantalla(getContext()); sw = p[0]; sh = p[1];
            top = barra(getContext()) + 4 * dp;
            ancho = Math.min(sw - 16 * dp, 440 * dp);
        }

        boolean ocupada() { return modo == CONFIRMA || arrastrando; }

        // ---------- llegar / refrescar / salir
        void llega(List<Tarea> l) {
            medirPantalla();
            tareas = l; t = l.get(0); luego = false; conDetalle = false; deta.ya(0); desliz.ya(0);
            maquetar();
            nacio = System.currentTimeMillis();
            if (modo == BOLA) { abrirDesdeBola(); return; }
            boolean nueva = modo == SALE || rc.width() < 2;
            modo = CARTA;
            ventanaCarta();
            if (nueva) {   // nace como un puntito en la esquina y se estira
                float x = 8 * dp, y = margen;
                L.ya(x); T.ya(y); R.ya(x + 34 * dp); B.ya(y + 34 * dp); conte.ya(0);
            }
            metasCarta(true);
            programarBola();
            correr();
        }

        void refrescar(List<Tarea> l) {
            if (modo == CONFIRMA || modo == SALE) return;
            if (l.isEmpty()) { salir(); return; }
            String id = t == null ? "" : t.id; Tarea igual = null;
            for (Tarea x : l) if (x.id.equals(id)) igual = x;
            tareas = l; t = igual != null ? igual : l.get(0);
            maquetar();
            if (modo == CARTA) { ventanaCarta(); metasCarta(false); correr(); }
            invalidate();
        }

        void salir() {
            if (modo == SALE) return;
            UI.removeCallbacks(aBola);
            modo = SALE;
            float cx = (L.x + R.x) / 2, cy = (T.x + B.x) / 2;
            conte.config(600, 1f).ir(0);
            L.config(380, .9f).ir(cx - 4 * dp); R.config(380, .9f).ir(cx + 4 * dp); T.config(380, .9f).ir(cy - 4 * dp); B.config(380, .9f).ir(cy + 4 * dp);
            correr();
        }

        void volarIzquierda() {
            UI.removeCallbacks(aBola);
            modo = SALE; desliz.config(260, 1f).ir(-sw);
            correr();
        }

        // ---------- medidas
        float altoCarta() { return 16 * dp + 20 * dp + 6 * dp + (lTitulo == null ? 26 * dp : lTitulo.getHeight()) + 14 * dp + 46 * dp + 14 * dp; }

        void maquetar() {
            if (t == null) return;
            int w = (int) (ancho - 32 * dp - 22 * dp);
            lTitulo = StaticLayout.Builder.obtain(t.titulo, 0, t.titulo.length(), pTit, Math.max(10, w))
                    .setMaxLines(2).setEllipsize(TextUtils.TruncateAt.END).setLineSpacing(0, 1.05f).build();
            StringBuilder s = new StringBuilder();
            if (!t.nota.isEmpty()) s.append(t.nota).append("\n\n");
            if (!t.plan.isEmpty()) s.append("Tu plan: ").append(t.plan).append('\n');
            s.append(t.empezo > 0 ? "Empezaste a las " + Motor.hora(t.empezo) : "Programado para las " + Motor.hora(t.cuando)
                    + (Motor.mismoDia(t.cuando, System.currentTimeMillis()) ? "" : " del " + new java.text.SimpleDateFormat("d 'de' MMM", Motor.ES).format(t.cuando)));
            if (!t.rep.isEmpty()) s.append(" · se repite");
            if (t.imp) s.append(" · importante");
            if (tareas.size() > 1) {
                s.append("\n\nTambién pendiente:");
                for (int i = 1; i < Math.min(tareas.size(), 4); i++) s.append("\n•  ").append(tareas.get(i).titulo);
                if (tareas.size() > 4) s.append("\n   y ").append(tareas.size() - 4).append(" más");
            }
            String txt = s.toString().trim();
            int wd = (int) (ancho - 32 * dp);
            lDeta = StaticLayout.Builder.obtain(txt, 0, txt.length(), pDeta, Math.max(10, wd)).setLineSpacing(0, 1.12f).setMaxLines(12).setEllipsize(TextUtils.TruncateAt.END).build();
            alto = altoCarta();
            altoDeta = lDeta.getHeight() + 26 * dp;
        }

        void ventanaCarta() {
            float h = alto + (conDetalle ? altoDeta : 0) + margen * 2;
            ventana(0, (int) (top - margen), (int) sw, (int) h);
        }

        void metasCarta(boolean elastico) {
            float x = 8 * dp, y = margen;
            if (elastico) { L.config(300, .78f); R.config(230, .66f); T.config(300, .8f); B.config(200, .70f); }   // se estira y rebota
            else { L.config(380, .86f); R.config(380, .86f); T.config(380, .86f); B.config(380, .86f); }
            L.ir(x); T.ir(y); R.ir(x + ancho); B.ir(y + alto);
            conte.config(260, 1f).ir(1);
        }

        // ---------- bolita
        float bolaD() { return 54 * dp; }
        final Runnable aBola = new Runnable() { public void run() {
            if (tocando || arrastrando || modo != CARTA) { if (modo == CARTA) programarBola(); return; }
            aBolita();
        } };
        void programarBola() { UI.removeCallbacks(aBola); UI.postDelayed(aBola, conDetalle ? 10_000 : 6_000); }

        void aBolita() {
            modo = BOLA; luego = false;
            if (conDetalle) { conDetalle = false; deta.ir(0); }
            float d = bolaD(), x = 8 * dp, y = margen;
            nacio = System.currentTimeMillis();
            conte.config(700, 1f).ir(0);
            L.config(320, .82f).ir(x); T.config(320, .82f).ir(y); R.config(260, .74f).ir(x + d); B.config(260, .74f).ir(y + d);
            correr();
        }
        /** cuando la bolita terminó de encogerse, la ventana se ajusta a ella para no tapar nada */
        void ventanaBola() {
            float d = bolaD();
            int wx = (int) (lp.x + L.x - margen), wy = (int) (lp.y + T.x - margen);
            ventana(wx, wy, (int) (d + margen * 2), (int) (d + margen * 2));
            L.ya(margen); T.ya(margen); R.ya(margen + d); B.ya(margen + d);
        }
        void abrirDesdeBola() {
            float d = bolaD();
            float bx = lp.x + margen, by = lp.y + margen;
            float y = Math.max(top, Math.min(by, sh - alto - 40 * dp));
            modo = CARTA;
            ventana(0, (int) (y - margen), (int) sw, (int) (alto + margen * 2));
            float ny = by - (y - margen);
            L.ya(bx); T.ya(ny); R.ya(bx + d); B.ya(ny + d); conte.ya(0);
            metasCarta(true);
            programarBola();
            correr();
        }

        // ---------- confirmación
        void confirmar(String titulo, String sub, int color, boolean conDeshacer, long ms) {
            UI.removeCallbacks(aBola);
            modo = CONFIRMA; cTitulo = titulo; cSub = sub; cColor = color; cDeshacer = conDeshacer;
            cHasta = System.currentTimeMillis() + ms;
            float h = 64 * dp;
            conte.ya(0); conte.config(300, 1f).ir(1);
            L.config(340, .8f).ir(8 * dp); T.config(340, .8f).ir(margen); R.config(300, .74f).ir(8 * dp + ancho); B.config(300, .74f).ir(margen + h);
            UI.removeCallbacks(trasConfirmar); UI.postDelayed(trasConfirmar, ms);
            correr();
        }
        final Runnable trasConfirmar = new Runnable() { public void run() {
            if (modo != CONFIRMA) return;
            FONDO.execute(new Runnable() { public void run() {
                final List<Tarea> l = cargar(getContext());
                UI.post(new Runnable() { public void run() {
                    if (vista != Vista.this) return;
                    if (l.isEmpty()) { modo = CARTA; salir(); return; }
                    tareas = l; t = l.get(0); luego = false; maquetar(); modo = CARTA;
                    ventanaCarta(); conte.ya(0); metasCarta(true); programarBola(); correr();
                } });
            } });
        } };

        void hacer(final String tipo) {
            if (t == null) return;
            final String id = t.id;
            final long ahora = System.currentTimeMillis();
            tic(this, true);
            if ("hecho".equals(tipo)) confirmar("¡Hecho!", "Bien, una menos", 0xFF2F8F6A, true, 4000);
            else if ("haciendo".equals(tipo)) confirmar("¡Dale!", "Te pregunto a las " + Motor.hora(ahora + 3_600_000L) + " cómo vas", 0xFFE5483D, false, 2200);
            else if ("p15".equals(tipo)) confirmar("Listo", "Te aviso a las " + Motor.hora(ahora + 15 * 60_000L), 0xFF6B6FD6, false, 2000);
            else confirmar("Listo", "Te aviso a las " + Motor.hora(ahora + 3_600_000L), 0xFF6B6FD6, false, 2000);
            FONDO.execute(new Runnable() { public void run() {
                final int g = accionConCopia(getContext(), id, tipo);
                if ("hecho".equals(tipo)) UI.post(new Runnable() { public void run() {
                    if (modo == CONFIRMA && cDeshacer) { cSub = g > 0 ? "+" + g + " puntos · una menos" : "Ya estaba marcada"; if (g <= 0) cDeshacer = false; invalidate(); }
                } });
            } });
        }

        void deshacerYa() {
            if (t == null) return;
            final String id = t.id;
            tic(this, false);
            cDeshacer = false; cTitulo = "Deshecho"; cSub = "Volvió a pendientes"; invalidate();
            FONDO.execute(new Runnable() { public void run() {
                final boolean ok = deshacer(getContext(), id);
                UI.post(new Runnable() { public void run() {
                    if (!ok) { cTitulo = "No se pudo"; cSub = "Ábrelo en la app"; invalidate(); }
                    UI.removeCallbacks(trasConfirmar); UI.postDelayed(trasConfirmar, 900);
                } });
            } });
        }

        void abrirPantalla() {
            if (t == null) return;
            Intent i = new Intent(getContext(), Pantalla.class).putExtra("id", t.id).putExtra("bloq", false)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            try { getContext().startActivity(i); } catch (Exception ignored) { }
            quitarYa();
        }

        void alternarDetalle() {
            conDetalle = !conDetalle;
            tic(this, false);
            if (conDetalle) { ventanaCarta(); deta.config(240, .78f).ir(1); }
            else deta.config(380, 1f).ir(0);
            programarBola();
            correr();
        }

        // ---------- animación
        void correr() { if (!corriendo) { corriendo = true; ultimoTick = 0; Choreographer.getInstance().postFrameCallback(this); } }
        void parar() { corriendo = false; Choreographer.getInstance().removeFrameCallback(this); UI.removeCallbacks(aBola); UI.removeCallbacks(trasConfirmar); }

        @Override public void doFrame(long ns) {
            if (!corriendo) return;
            float dt = ultimoTick == 0 ? 1 / 60f : Math.min((ns - ultimoTick) / 1e9f, 1 / 30f);
            ultimoTick = ns;
            if (modo == CARTA) B.meta = margen + alto + altoDeta * Math.max(0, Math.min(1.2f, deta.x));   // la pestañita empuja el borde de abajo
            boolean m = false;
            m |= L.paso(dt); m |= T.paso(dt); m |= R.paso(dt); m |= B.paso(dt);
            m |= conte.paso(dt); m |= desliz.paso(dt); m |= deta.paso(dt);
            invalidate();
            if (!m && modo == SALE) { quitarYa(); return; }
            if (!m && modo == BOLA && lp != null && lp.width > bolaD() + margen * 3) ventanaBola();
            if (!m && modo == CARTA && !conDetalle && lp != null && lp.height > alto + margen * 2 + 2) ventanaCarta();
            boolean respira = modo == BOLA && System.currentTimeMillis() - nacio < 60_000;
            if (m || respira || (modo == CONFIRMA && cDeshacer)) Choreographer.getInstance().postFrameCallback(this);
            else corriendo = false;
        }

        // ---------- dibujo
        @Override protected void onDraw(Canvas k) {
            float off = desliz.x;
            rc.set(L.x + off, T.x, R.x + off, B.x);
            if (rc.width() < 1 || rc.height() < 1) return;
            float radio = Math.min(rc.height() / 2f, 28 * dp);
            float alfa = 1;
            if (modo == SALE) alfa = off < -1 ? Math.max(0, 1 + off / (sw * .7f)) : Math.min(1, rc.width() / (20 * dp));
            pFondo.setAlpha((int) (255 * alfa)); pBorde.setAlpha((int) (0x33 * alfa));
            boolean bola = modo == BOLA;
            if (bola) { float s = 1 + .035f * (float) Math.sin((System.currentTimeMillis() - nacio) / 380.0); k.save(); k.scale(s, s, rc.centerX(), rc.centerY()); }
            k.drawRoundRect(rc, radio, radio, pFondo);
            k.drawRoundRect(rc, radio, radio, pBorde);
            if (bola) { if (rc.width() < 80 * dp) dibujarBola(k); k.restore(); if (conte.x < .05f) return; }
            float ca = Math.max(0, Math.min(1, conte.x)) * alfa;
            if (ca <= .01f) { if (rc.width() < 70 * dp && !bola) hiloChico(k, rc.centerX(), rc.centerY(), Math.min(rc.width(), rc.height()) * .5f, alfa); return; }
            k.save();
            k.clipRect(rc);
            float x = 8 * dp + off + 16 * dp, y = margen;
            float esc = .94f + .06f * ca;
            k.scale(esc, esc, x, y + 20 * dp);
            if (modo == CONFIRMA || (modo == SALE && cTitulo.length() > 0 && B.x - T.x < 80 * dp)) dibujarConfirma(k, x, y, ca);
            else dibujarCarta(k, x, y, ca);
            k.restore();
        }

        void hiloChico(Canvas k, float cx, float cy, float s, float alfa) {
            pHilo.setColor(0xFFE5483D);
            pHilo.setStrokeWidth(Math.max(2 * dp, s * .13f)); pHilo.setAlpha((int) (255 * alfa));
            camino.reset();
            camino.moveTo(cx - s * .55f, cy + s * .12f);
            camino.cubicTo(cx - s * .2f, cy + s * .2f, cx - s * .05f, cy - s * .05f, cx + s * .05f, cy - s * .2f);
            camino.cubicTo(cx + s * .18f, cy - s * .45f, cx - s * .2f, cy - s * .45f, cx - s * .05f, cy - s * .15f);
            camino.cubicTo(cx + s * .1f, cy + s * .15f, cx + s * .3f, cy + s * .14f, cx + s * .55f, cy + s * .05f);
            k.drawPath(camino, pHilo);
        }

        void dibujarBola(Canvas k) {
            hiloChico(k, rc.centerX(), rc.centerY() + 2 * dp, rc.width() * .62f, 1);
            int n = tareas.size();
            if (n > 1) {
                float r = 10 * dp, bx = rc.right - r * .6f, by = rc.top + r * .6f;
                pBoton.setColor(0xFFE5483D); k.drawCircle(bx, by, r, pBoton);
                pBtn.setColor(Color.WHITE); pBtn.setTextSize(12f * sp());
                k.drawText(n > 9 ? "9+" : String.valueOf(n), bx, by + pBtn.getTextSize() * .36f, pBtn);
                pBtn.setTextSize(15.5f * sp());
            }
        }

        String meta() {
            long ahora = System.currentTimeMillis();
            if (t.empezo > 0) return "En curso · empezaste a las " + Motor.hora(t.empezo);
            long min = (ahora - t.cuando) / 60_000L;
            String s = min < 2 ? "Es ahora" : "Era para las " + Motor.hora(t.cuando) + " · " + Motor.hace(min);
            return (t.imp ? "Importante · " : "") + s;
        }

        void dibujarCarta(Canvas k, float x, float y, float ca) {
            if (t == null || lTitulo == null) return;
            int a = (int) (255 * ca);
            hiloChico(k, x + 13 * dp, y + 27 * dp, 26 * dp, ca);
            pMeta.setColor(t.imp ? 0xFFFF7A6E : 0xFFA3A3AD); pMeta.setAlpha(a);
            String m = TextUtils.ellipsize(meta() + (tareas.size() > 1 ? "  ·  +" + (tareas.size() - 1) : ""), pMeta, ancho - 32 * dp - 40 * dp, TextUtils.TruncateAt.END).toString();
            k.drawText(m, x + 34 * dp, y + 31 * dp, pMeta);
            float ty = y + 42 * dp;
            zonaTitulo.set(x - 16 * dp, ty - 6 * dp, x + ancho - 16 * dp, ty + lTitulo.getHeight() + 6 * dp);
            k.save(); k.translate(x, ty); pTit.setAlpha(a); lTitulo.draw(k); k.restore();
            // chevron: "desliza →" para ver más; gira cuando la pestañita está abierta
            pHilo.setColor(Color.WHITE); pHilo.setStrokeWidth(2.2f * dp); pHilo.setAlpha((int) (110 * ca));
            float cx = x + ancho - 36 * dp, cy = ty + Math.min(lTitulo.getHeight(), 28 * dp) / 2f;
            k.save(); k.rotate(Math.min(1, Math.max(0, deta.x)) * 90f, cx, cy);
            k.drawLine(cx - 3 * dp, cy - 6 * dp, cx + 3 * dp, cy, pHilo); k.drawLine(cx + 3 * dp, cy, cx - 3 * dp, cy + 6 * dp, pHilo);
            k.restore();
            float by = ty + lTitulo.getHeight() + 14 * dp, bh = 46 * dp, gap = 8 * dp, w = ancho - 32 * dp;
            String[] txt; int[] fondo, texto; float[] pesos;
            if (luego) { txt = new String[]{"En 15 min", "En 1 hora", "‹ Volver"}; fondo = new int[]{0xFF26262C, 0xFF26262C, 0x00000000}; texto = new int[]{Color.WHITE, Color.WHITE, 0xFFA3A3AD}; pesos = new float[]{1.1f, 1.1f, .8f}; }
            else { txt = new String[]{t.empezo > 0 ? "✓ Terminé" : "✓ Hecho", t.empezo > 0 ? "Sigo en eso" : "Ya empecé", "Luego"}; fondo = new int[]{Color.WHITE, 0xFF26262C, 0xFF26262C}; texto = new int[]{Color.BLACK, Color.WHITE, Color.WHITE}; pesos = new float[]{1f, 1.15f, .85f}; }
            float suma = pesos[0] + pesos[1] + pesos[2], bx = x;
            for (int i = 0; i < 3; i++) {
                float bw = (w - gap * 2) * pesos[i] / suma;
                botones[i].set(bx, by, bx + bw, by + bh);
                pBoton.setColor(fondo[i]); pBoton.setAlpha((int) (Color.alpha(fondo[i]) * ca));
                k.drawRoundRect(botones[i], 15 * dp, 15 * dp, pBoton);
                pBtn.setColor(texto[i]); pBtn.setAlpha(a);
                String s = TextUtils.ellipsize(txt[i], pBtn, bw - 12 * dp, TextUtils.TruncateAt.END).toString();
                k.drawText(s, botones[i].centerX(), botones[i].centerY() + pBtn.getTextSize() * .35f, pBtn);
                bx += bw + gap;
            }
            if (deta.x > .01f && lDeta != null) {   // la pestañita con más info
                float dy = by + bh + 14 * dp, da = Math.min(1, deta.x) * ca;
                pBorde.setAlpha((int) (40 * da)); k.drawLine(x, dy, x + w, dy, pBorde); pBorde.setAlpha(0x33);
                k.save(); k.translate(x, dy + 12 * dp - (1 - Math.min(1, deta.x)) * 10 * dp);
                pDeta.setAlpha((int) (255 * da)); lDeta.draw(k); k.restore();
            }
        }

        void dibujarConfirma(Canvas k, float x, float y, float ca) {
            int a = (int) (255 * ca);
            float cy = y + 32 * dp, r = 17 * dp * (.6f + .4f * ca), cx = x + 17 * dp;
            pBoton.setColor(cColor); pBoton.setAlpha(a); k.drawCircle(cx, cy, r, pBoton);
            pHilo.setColor(Color.WHITE); pHilo.setAlpha(a); pHilo.setStrokeWidth(3 * dp);
            if (cColor == 0xFF2F8F6A) {   // check que se dibuja
                camino.reset(); camino.moveTo(cx - 7 * dp, cy); camino.lineTo(cx - 2 * dp, cy + 5 * dp); camino.lineTo(cx + 8 * dp, cy - 6 * dp);
                PathMeasure pm = new PathMeasure(camino, false); Path q = new Path();
                pm.getSegment(0, pm.getLength() * Math.min(1, ca * 1.2f), q, true); k.drawPath(q, pHilo);
            } else { k.drawCircle(cx, cy, 7 * dp, pHilo); k.drawLine(cx, cy, cx, cy - 4 * dp, pHilo); k.drawLine(cx, cy, cx + 3 * dp, cy + 1 * dp, pHilo); }
            pTit.setAlpha(a); pTit.setTextSize(17f * sp());
            k.drawText(cTitulo, x + 44 * dp, cy - 2 * dp, pTit);
            pTit.setTextSize(20f * sp());
            pMeta.setColor(0xFFC9C9D2); pMeta.setAlpha(a);
            float wsub = ancho - 32 * dp - 44 * dp - (cDeshacer ? 116 * dp : 0);
            k.drawText(TextUtils.ellipsize(cSub, pMeta, wsub, TextUtils.TruncateAt.END).toString(), x + 44 * dp, cy + 16 * dp, pMeta);
            if (cDeshacer && modo == CONFIRMA) {
                float rx = 8 * dp + desliz.x + ancho;
                zonaDeshacer.set(rx - ancho / 2f, T.x, rx, B.x);
                tmp.set(rx - 116 * dp, cy - 20 * dp, rx - 12 * dp, cy + 20 * dp);
                pBoton.setColor(0xFF26262C); pBoton.setAlpha(a); k.drawRoundRect(tmp, 20 * dp, 20 * dp, pBoton);
                float resta = Math.max(0, (cHasta - System.currentTimeMillis()) / 4000f);
                pBoton.setColor(0x66FFFFFF); pBoton.setAlpha((int) (0x66 * ca));
                k.drawRoundRect(tmp.left + 16 * dp, tmp.bottom - 7 * dp, tmp.left + 16 * dp + (tmp.width() - 32 * dp) * resta, tmp.bottom - 5 * dp, dp, dp, pBoton);
                pBtn.setColor(Color.WHITE); pBtn.setAlpha(a);
                k.drawText("Deshacer", tmp.centerX(), tmp.centerY() + pBtn.getTextSize() * .3f, pBtn);
            } else zonaDeshacer.setEmpty();
        }

        // ---------- toques
        @Override public boolean onTouchEvent(MotionEvent e) {
            if (modo == SALE || lp == null) return false;
            if (vt == null) vt = VelocityTracker.obtain();
            vt.addMovement(e);
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    rx0 = e.getRawX(); ry0 = e.getRawY(); lx0 = lp.x; ly0 = lp.y;
                    arrastrando = false; tocando = true;
                    return true;
                case MotionEvent.ACTION_MOVE: {
                    float dx = e.getRawX() - rx0, dy = e.getRawY() - ry0;
                    if (!arrastrando && Math.hypot(dx, dy) > slop) {
                        arrastrando = modo == BOLA || Math.abs(dx) > Math.abs(dy);
                        if (arrastrando && modo == BOLA) mostrarEquis();
                    }
                    if (!arrastrando) return true;
                    if (modo == BOLA) moverBola(dx, dy);
                    else { desliz.ya(dx > 0 ? (float) Math.sqrt(dx * 14 * dp) : dx); invalidate(); }
                    return true;
                }
                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_CANCEL: {
                    tocando = false;
                    float vx = 0;
                    if (vt != null) { vt.computeCurrentVelocity(1000); vx = vt.getXVelocity(); vt.recycle(); vt = null; }
                    float dx = e.getRawX() - rx0;
                    boolean cancel = e.getActionMasked() == MotionEvent.ACTION_CANCEL;
                    if (arrastrando) {
                        arrastrando = false;
                        if (modo == BOLA) { soltarBola(); return true; }
                        if (dx < -ancho * .28f || vx < -1100) { tic(this, false); volarIzquierda(); return true; }
                        desliz.config(420, .8f).ir(0);
                        if ((dx > 40 * dp || vx > 900) && modo == CARTA) alternarDetalle(); else correr();
                        if (modo == CARTA) programarBola();
                        return true;
                    }
                    if (!cancel) tocar(e.getX(), e.getY());
                    return true;
                }
            }
            return true;
        }

        void tocar(float x, float y) {
            if (modo == BOLA) { tic(this, false); llegaDeBola(); return; }
            if (modo == CONFIRMA) { if (cDeshacer && zonaDeshacer.contains(x, y)) deshacerYa(); return; }
            if (modo != CARTA || conte.x < .6f) return;
            programarBola();
            for (int i = 0; i < 3; i++) if (botones[i].contains(x, y)) {
                if (luego) { if (i == 0) hacer("p15"); else if (i == 1) hacer("p60"); else { luego = false; tic(this, false); invalidate(); } }
                else if (i == 0) hacer("hecho"); else if (i == 1) hacer("haciendo"); else { luego = true; tic(this, false); invalidate(); }
                return;
            }
            if (zonaTitulo.contains(x, y)) { tic(this, false); abrirPantalla(); return; }
            if (deta.x > .5f) alternarDetalle();
        }

        void llegaDeBola() {
            FONDO.execute(new Runnable() { public void run() {
                final List<Tarea> l = cargar(getContext());
                UI.post(new Runnable() { public void run() {
                    if (vista != Vista.this) return;
                    if (l.isEmpty()) { quitarYa(); return; }
                    tareas = l; t = l.get(0); luego = false; conDetalle = false; deta.ya(0); maquetar(); nacio = System.currentTimeMillis();
                    abrirDesdeBola();
                } });
            } });
        }

        // ---------- arrastrar la bolita a la X
        void animarEquis(float hasta, long ms) {
            if (equis == null) return;
            final Equis q = equis;
            ValueAnimator va = ValueAnimator.ofFloat(q.s, hasta);
            va.setDuration(ms);
            if (hasta > 0) va.setInterpolator(new OvershootInterpolator(2f));
            va.addUpdateListener(new ValueAnimator.AnimatorUpdateListener() { public void onAnimationUpdate(ValueAnimator a) { q.s = (float) a.getAnimatedValue(); q.invalidate(); } });
            va.start();
        }
        void mostrarEquis() {
            if (equis == null) {
                equis = new Equis(getContext());
                int s = (int) (96 * dp);
                lpX = params(s, s, false);
                lpX.x = (int) (sw / 2 - s / 2f); lpX.y = (int) (sh - s - 56 * dp);
                try { wm.addView(equis, lpX); } catch (Exception ignored) { equis = null; return; }
            }
            animarEquis(1f, 240);
        }
        void moverBola(float dx, float dy) {
            int nx = (int) (lx0 + dx), ny = (int) (ly0 + dy);
            float d = bolaD();
            if (equis != null && lpX != null) {
                float cx = nx + margen + d / 2, cy = ny + margen + d / 2, ex = lpX.x + lpX.width / 2f, ey = lpX.y + lpX.height / 2f;
                boolean cerca = Math.hypot(cx - ex, cy - ey) < 95 * dp;
                if (cerca != sobreX) { sobreX = cerca; tic(this, cerca); equis.cerca = cerca ? 1 : 0; equis.invalidate(); }
                if (cerca) { nx = (int) (ex - margen - d / 2); ny = (int) (ey - margen - d / 2); }   // imán
            }
            ventana(nx, ny, lp.width, lp.height);
        }
        void soltarBola() {
            animarEquis(0f, 160);
            if (sobreX) {   // se la traga la X
                sobreX = false; tic(this, true);
                if (equis != null) equis.cerca = 0;
                modo = SALE; conte.ya(0);
                float c = margen + bolaD() / 2;
                L.config(500, 1f).ir(c); R.config(500, 1f).ir(c); T.config(500, 1f).ir(c); B.config(500, 1f).ir(c);
                correr();
                return;
            }
            final int desde = lp.x, hasta = (lp.x + lp.width / 2 < sw / 2) ? (int) (8 * dp - margen) : (int) (sw - lp.width - 8 * dp + margen);
            final int y0 = lp.y, y1 = (int) Math.max(top - margen, Math.min(lp.y, sh - lp.height - 40 * dp));
            ValueAnimator va = ValueAnimator.ofFloat(0, 1);
            va.setDuration(340); va.setInterpolator(new OvershootInterpolator(1.1f));
            va.addUpdateListener(new ValueAnimator.AnimatorUpdateListener() { public void onAnimationUpdate(ValueAnimator a) {
                float f = (float) a.getAnimatedValue();
                if (lp != null) ventana((int) (desde + (hasta - desde) * f), (int) (y0 + (y1 - y0) * Math.min(1, f)), lp.width, lp.height);
            } });
            va.start();
        }
    }
}
