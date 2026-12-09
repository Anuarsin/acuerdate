package com.acuerdate.app;

import android.animation.ObjectAnimator;
import android.animation.PropertyValuesHolder;
import android.animation.ValueAnimator;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioAttributes;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import android.text.TextUtils;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * El circulito que aparece encima de lo que estés usando cuando toca hacer algo (con el celular desbloqueado).
 * No te saca de la app en la que estás: suena, vibra, muestra qué es unos segundos y se queda como un círculo.
 * Lo tocas → se abre el recordatorio para elegir. Lo puedes arrastrar a cualquier borde.
 */
public final class Burbuja {
    private static final Handler UI = new Handler(Looper.getMainLooper());
    private static LinearLayout vista;
    private static TextView circulo, etiqueta;
    private static WindowManager.LayoutParams lp;
    private static ObjectAnimator latido;
    private static String primerId = "";

    static boolean puede(Context c) { return Settings.canDrawOverlays(c); }

    /** muestra (o actualiza) la burbuja con lo que toca ahora; suena y vibra si es un aviso nuevo */
    static void mostrar(final Context c0, final String id, final String titulo, final int cuantas, final boolean fuerte) {
        final Context c = c0.getApplicationContext();
        UI.post(new Runnable() { public void run() {
            try {
                if (vista == null) crear(c);
                primerId = id;
                circulo.setText(cuantas > 1 ? String.valueOf(cuantas) : "!");
                etiqueta.setText(titulo);
                etiqueta.setVisibility(View.VISIBLE);
                UI.removeCallbacks(encoger); UI.postDelayed(encoger, 7000);
                sonar(c, fuerte);
            } catch (Exception ignored) { }
        } });
    }

    private static final Runnable encoger = new Runnable() { public void run() { if (etiqueta != null) etiqueta.setVisibility(View.GONE); } };

    static void quitar() {
        UI.post(new Runnable() { public void run() {
            try {
                if (vista != null) { if (latido != null) latido.cancel(); ((WindowManager) vista.getContext().getSystemService(Context.WINDOW_SERVICE)).removeView(vista); }
            } catch (Exception ignored) { }
            vista = null; circulo = null; etiqueta = null; latido = null;
        } });
    }

    static int dp(Context c, float v) { return Math.round(v * c.getResources().getDisplayMetrics().density); }

    private static void crear(final Context c) {
        final WindowManager wm = (WindowManager) c.getSystemService(Context.WINDOW_SERVICE);
        vista = new LinearLayout(c);
        vista.setOrientation(LinearLayout.HORIZONTAL);
        vista.setGravity(Gravity.CENTER_VERTICAL);

        circulo = new TextView(c);
        GradientDrawable g = new GradientDrawable();
        g.setShape(GradientDrawable.OVAL); g.setColor(0xFFE5483D); g.setStroke(dp(c, 4), Color.WHITE);
        circulo.setBackground(g);
        circulo.setTextColor(Color.WHITE); circulo.setTextSize(24); circulo.setTypeface(Typeface.DEFAULT_BOLD);
        circulo.setGravity(Gravity.CENTER);
        circulo.setElevation(dp(c, 8));
        FrameLayout marco = new FrameLayout(c);
        int s = dp(c, 62);
        marco.addView(circulo, new FrameLayout.LayoutParams(s, s, Gravity.CENTER));
        marco.setPadding(dp(c, 6), dp(c, 6), dp(c, 6), dp(c, 6));

        etiqueta = new TextView(c);
        GradientDrawable e = new GradientDrawable();
        e.setCornerRadius(dp(c, 18)); e.setColor(0xFF1F2350);
        etiqueta.setBackground(e);
        etiqueta.setTextColor(Color.WHITE); etiqueta.setTextSize(15); etiqueta.setTypeface(Typeface.DEFAULT_BOLD);
        etiqueta.setPadding(dp(c, 14), dp(c, 9), dp(c, 14), dp(c, 9));
        etiqueta.setMaxWidth(dp(c, 220)); etiqueta.setSingleLine(true); etiqueta.setEllipsize(TextUtils.TruncateAt.END);
        etiqueta.setElevation(dp(c, 6));

        vista.addView(marco);
        vista.addView(etiqueta);

        lp = new WindowManager.LayoutParams(WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.TOP | Gravity.START;
        DisplayMetrics m = c.getResources().getDisplayMetrics();
        lp.x = dp(c, 8); lp.y = m.heightPixels / 3;

        // arrastrar; un toque corto abre el recordatorio
        vista.setOnTouchListener(new View.OnTouchListener() {
            float x0, y0; int px, py; boolean movio;
            @Override public boolean onTouch(View v, MotionEvent ev) {
                switch (ev.getAction()) {
                    case MotionEvent.ACTION_DOWN: x0 = ev.getRawX(); y0 = ev.getRawY(); px = lp.x; py = lp.y; movio = false; return true;
                    case MotionEvent.ACTION_MOVE:
                        float dx = ev.getRawX() - x0, dy = ev.getRawY() - y0;
                        if (Math.abs(dx) + Math.abs(dy) > dp(c, 8)) movio = true;
                        if (movio) { lp.x = px + (int) dx; lp.y = py + (int) dy; try { wm.updateViewLayout(vista, lp); } catch (Exception ignored) { } }
                        return true;
                    case MotionEvent.ACTION_UP:
                        if (!movio) { abrir(c); return true; }
                        // se pega al borde más cercano
                        DisplayMetrics mm = c.getResources().getDisplayMetrics();
                        lp.x = (lp.x + v.getWidth() / 2 < mm.widthPixels / 2) ? dp(c, 4) : mm.widthPixels - v.getWidth() - dp(c, 4);
                        try { wm.updateViewLayout(vista, lp); } catch (Exception ignored) { }
                        return true;
                }
                return false;
            }
        });
        wm.addView(vista, lp);

        latido = ObjectAnimator.ofPropertyValuesHolder(circulo, PropertyValuesHolder.ofFloat("scaleX", 1f, 1.12f), PropertyValuesHolder.ofFloat("scaleY", 1f, 1.12f));
        latido.setDuration(650); latido.setRepeatCount(ValueAnimator.INFINITE); latido.setRepeatMode(ValueAnimator.REVERSE);
        latido.start();
    }

    private static void abrir(Context c) {
        quitar();
        c.startActivity(new Intent(c, Pantalla.class).putExtra("id", primerId).putExtra("bloq", false)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP));
    }

    private static void sonar(Context c, boolean fuerte) {
        try {
            Vibrator v = c.getSystemService(Vibrator.class);
            if (v != null && v.hasVibrator())
                v.vibrate(VibrationEffect.createWaveform(fuerte ? new long[]{0, 600, 200, 600, 200, 600} : new long[]{0, 300, 150, 300}, -1));
        } catch (Exception ignored) { }
        try {
            Ringtone r = RingtoneManager.getRingtone(c, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION));
            if (r != null) { r.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build()); r.play(); }
        } catch (Exception ignored) { }
    }
}
