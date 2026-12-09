package com.acuerdate.app;

import android.app.Activity;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import org.json.JSONObject;

/** El recordatorio que salta encima de todo (también con la pantalla bloqueada).
 *  No se va con "atrás": hay que elegir Hecho, posponer o "Cerrar por ahora" (y entonces te sigue insistiendo). */
public class Pantalla extends Activity {
    private WebView web;
    private String id;
    private boolean listo, bloq;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true); }
        else getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setStatusBarColor(0xFFF2C4BC);
        getWindow().setNavigationBarColor(0xFFF3F2F0);
        getWindow().getDecorView().setSystemUiVisibility(android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        id = getIntent().getStringExtra("id");
        bloq = getIntent().getBooleanExtra("bloq", false) || bloqueado();
        Burbuja.quitar();
        web = new WebView(this);
        web.setBackgroundColor(0xFFF3F2F0);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setTextZoom(100);
        web.addJavascriptInterface(new Puente(), "Nativo");
        web.setWebViewClient(new WebViewClient() {
            @Override public android.webkit.WebResourceResponse shouldInterceptRequest(WebView v, android.webkit.WebResourceRequest r) { return Nube.servir(Pantalla.this, r); }
            @Override public void onPageFinished(WebView v, String u) { listo = true; }
        });
        setContentView(web);
        web.loadUrl(Nube.ORIGEN + "alerta.html");
        vibrar();
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        id = i.getStringExtra("id");
        bloq = i.getBooleanExtra("bloq", false) || bloqueado();
        if (listo) web.evaluateJavascript("window.nuevo && nuevo(" + JSONObject.quote(id == null ? "" : id) + ")", null);
        vibrar();
    }

    @Override public void onBackPressed() { web.evaluateJavascript("window.atras && atras()", null); }

    @Override protected void onDestroy() {
        try { getSystemService(Vibrator.class).cancel(); } catch (Exception ignored) { }
        super.onDestroy();
    }

    /** pantalla apagada o celular bloqueado */
    private boolean bloqueado() {
        try {
            android.app.KeyguardManager km = getSystemService(android.app.KeyguardManager.class);
            android.os.PowerManager pm = getSystemService(android.os.PowerManager.class);
            return (km != null && km.isKeyguardLocked()) || (pm != null && !pm.isInteractive());
        } catch (Exception e) { return false; }
    }

    private void vibrar() {
        try {
            Vibrator v = getSystemService(Vibrator.class);
            if (v != null && v.hasVibrator()) v.vibrate(VibrationEffect.createWaveform(new long[]{0, 500, 250, 500, 250, 900}, -1));
        } catch (Exception ignored) { }
    }

    class Puente {
        @JavascriptInterface public String id() { return id == null ? "" : id; }
        /** true = llegó con el celular bloqueado: se muestra 10 s y las opciones van trabadas hasta que mantengas el botón */
        @JavascriptInterface public boolean bloq() { return bloq; }
        @JavascriptInterface public boolean sigueBloqueado() { return bloqueado(); }
        @JavascriptInterface public String datos() { return Datos.leer(Pantalla.this).toString(); }
        @JavascriptInterface public long version() { return Datos.version(Pantalla.this); }
        /** devuelve los puntos ganados (0 si fue posponer) */
        @JavascriptInterface public int accion(String tid, String tipo) { return Motor.accion(Pantalla.this, tid, tipo); }
        @JavascriptInterface public void cerrar() { runOnUiThread(new Runnable() { public void run() { finish(); } }); }
        @JavascriptInterface public void abrirApp(String tid) {
            startActivity(new Intent(Pantalla.this, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra("abrir", tid));
            cerrar();
        }
    }
}
