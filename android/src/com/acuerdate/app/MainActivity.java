package com.acuerdate.app;

import android.Manifest;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.NotificationManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import android.speech.RecognizerIntent;
import android.view.View;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.ArrayList;

public class MainActivity extends Activity implements SensorEventListener {
    private WebView web;
    private String pendienteAbrir;
    private boolean listo;
    private static final int DICTAR = 7, FOTO = 8;
    private android.webkit.ValueCallback<android.net.Uri[]> alElegir;   // foto que está eligiendo la pantalla

    void barrasTema(String hex, boolean osc) {
        Window w = getWindow();
        try { w.setStatusBarColor(android.graphics.Color.parseColor(hex)); } catch (Exception ignored) { }
        w.setNavigationBarColor(osc ? 0xFF17181F : 0xFFFFFFFF);
        w.getDecorView().setSystemUiVisibility(osc ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | (Build.VERSION.SDK_INT >= 26 ? View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : 0));
    }
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        Motor.canales(this);
        Window w = getWindow();
        boolean osc = getSharedPreferences("acuerdate", MODE_PRIVATE).getBoolean("temaOscuro", false);   // para no encender la pantalla en blanco de noche
        barrasTema(osc ? "#17181F" : "#F1E7D8", osc);
        web = new WebView(this);
        web.setBackgroundColor(osc ? 0xFF111218 : 0xFFF3F2F0);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setTextZoom(100);
        web.addJavascriptInterface(new Puente(), "Nativo");
        web.setWebChromeClient(new WebChromeClient() {
            /** elegir una foto (reseñas): abre el selector del celular, sin pedir permisos */
            @Override public boolean onShowFileChooser(WebView v, android.webkit.ValueCallback<android.net.Uri[]> cb, FileChooserParams p) {
                if (alElegir != null) alElegir.onReceiveValue(null);
                alElegir = cb;
                try { startActivityForResult(Intent.createChooser(new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*"), "Elige una imagen"), FOTO); }
                catch (Exception e) { alElegir = null; return false; }
                return true;
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView v, String u) { boolean primera = !listo; listo = true; entregarAbrir(); if (primera) sincronizarAhora(); }
            @Override public android.webkit.WebResourceResponse shouldInterceptRequest(WebView v, android.webkit.WebResourceRequest r) { return Nube.servir(MainActivity.this, r); }
            @Override public boolean shouldOverrideUrlLoading(WebView v, android.webkit.WebResourceRequest r) {
                if (Nube.HOST.equals(r.getUrl().getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (Exception ignored) { }
                return true;
            }
        });
        setContentView(web);
        pendienteAbrir = getIntent().getStringExtra("abrir");
        web.loadUrl(Nube.ORIGEN + "index.html");
        Motor.reprogramar(this);
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        pendienteAbrir = i.getStringExtra("abrir");
        entregarAbrir();
    }

    private void entregarAbrir() {
        if (!listo) return;
        String a = pendienteAbrir; pendienteAbrir = null;
        web.evaluateJavascript("window.alVolver && alVolver(" + JSONObject.quote(a == null ? "" : a) + ")", null);
    }

    @Override protected void onResume() {
        super.onResume(); entregarAbrir();
        if (listo) sincronizarAhora();
        // pasos en vivo mientras la app está abierta
        if (Pasos.hayPermiso(this) && Pasos.haySensor(this)) {
            SensorManager sm = getSystemService(SensorManager.class);
            sm.registerListener(this, sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER), SensorManager.SENSOR_DELAY_NORMAL);
        }
    }
    @Override protected void onPause() {
        try { getSystemService(SensorManager.class).unregisterListener(this); } catch (Exception ignored) { }
        super.onPause();
    }
    @Override public void onSensorChanged(SensorEvent e) { Pasos.registrar(this, e.values[0]); }
    @Override public void onAccuracyChanged(Sensor s, int a) { }
    @Override public void onRequestPermissionsResult(int req, String[] p, int[] r) {
        super.onRequestPermissionsResult(req, p, r);
        if (req == 5) { onPause(); onResume(); Motor.reprogramar(this); web.evaluateJavascript("window.alVolver && alVolver('')", null); }
    }

    @Override public void onBackPressed() {
        web.evaluateJavascript("window.atras ? atras() : false", new android.webkit.ValueCallback<String>() {
            public void onReceiveValue(String v) { if (!"true".equals(v)) MainActivity.super.onBackPressed(); }
        });
    }

    @Override protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == FOTO) {
            if (alElegir != null) alElegir.onReceiveValue(res == RESULT_OK && data != null && data.getData() != null ? new android.net.Uri[]{ data.getData() } : null);
            alElegir = null; return;
        }
        if (req != DICTAR) return;
        String txt = "";
        if (res == RESULT_OK && data != null) {
            ArrayList<String> r = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            if (r != null && !r.isEmpty()) txt = r.get(0);
        }
        web.evaluateJavascript("window.alDictar && alDictar(" + JSONObject.quote(txt) + ")", null);
    }

    /** Lo que la pantalla (JavaScript) puede pedirle al celular */
    /** corre algo de la cuenta en segundo plano y le entrega el resultado a la pantalla */
    interface Trabajo { JSONObject hacer() throws Exception; }
    void enFondo(final String funcion, final Trabajo t) {
        new Thread(new Runnable() { public void run() {
            JSONObject r;
            try { r = t.hacer(); } catch (Exception e) { r = new JSONObject(); try { r.put("error", String.valueOf(e.getMessage())); } catch (Exception ignored) { } }
            final String s = r.toString();
            runOnUiThread(new Runnable() { public void run() { web.evaluateJavascript("window." + funcion + " && " + funcion + "(" + s + ")", null); } });
        } }).start();
    }
    void sincronizarAhora() {
        if (!Cuenta.conectada(this)) return;
        enFondo("alNube", new Trabajo() { public JSONObject hacer() throws Exception { return new JSONObject().put("llego", Cuenta.sincronizar(MainActivity.this)); } });
    }

    class Puente {
        @JavascriptInterface public String cuenta() { return Cuenta.estado(MainActivity.this); }
        @JavascriptInterface public boolean cuentaLlego() { boolean b = Cuenta.p(MainActivity.this).getBoolean("llego", false); if (b) Cuenta.p(MainActivity.this).edit().remove("llego").apply(); return b; }
        @JavascriptInterface public void cuentaEntrar(final String accion, final String correo, final String clave, final String codigo, final boolean confianza) {
            enFondo("alCuenta", new Trabajo() { public JSONObject hacer() throws Exception { return Cuenta.entrar(MainActivity.this, accion, correo, clave, codigo, confianza); } });
        }
        @JavascriptInterface public void cuentaRescate(final String clave) {
            enFondo("alRescate", new Trabajo() { public JSONObject hacer() throws Exception { return Cuenta.rescateNuevo(MainActivity.this, clave); } });
        }
        @JavascriptInterface public void cuentaCelulares() {
            enFondo("alCelulares", new Trabajo() { public JSONObject hacer() throws Exception { return Cuenta.dispositivos(MainActivity.this); } });
        }
        @JavascriptInterface public void cuentaQuitar(final String id) {
            enFondo("alCelulares", new Trabajo() { public JSONObject hacer() throws Exception { return Cuenta.quitar(MainActivity.this, id); } });
        }
        @JavascriptInterface public void cuentaConfiar(final String id, final boolean si) {
            enFondo("alCelulares", new Trabajo() { public JSONObject hacer() throws Exception { return Cuenta.confiar(MainActivity.this, id, si); } });
        }
        @JavascriptInterface public void cuentaElegir(final String cual) {
            enFondo("alCuenta", new Trabajo() { public JSONObject hacer() throws Exception { Cuenta.elegir(MainActivity.this, cual); return new JSONObject().put("ok", true).put("llego", "nube".equals(cual)); } });
        }
        @JavascriptInterface public void cuentaBorrar(final String clave) {
            enFondo("alCuenta", new Trabajo() { public JSONObject hacer() throws Exception { Cuenta.borrar(MainActivity.this, clave); return new JSONObject().put("ok", true).put("borrada", true); } });
        }
        /** reseñas: manda el pedido a la API y responde con alResenas(pedido, json) */
        @JavascriptInterface public void resenas(final int pedido, final String json) {
            new Thread(new Runnable() { public void run() {
                JSONObject r;
                try { r = Cuenta.pedir(MainActivity.this, "POST", "resenas", new JSONObject(json)); }
                catch (java.io.IOException e) { r = error("No hay conexión. Revisa tu internet."); }
                catch (Exception e) { r = error(String.valueOf(e.getMessage())); }
                final String s = r.toString();
                runOnUiThread(new Runnable() { public void run() { web.evaluateJavascript("window.alResenas && alResenas(" + pedido + "," + s + ")", null); } });
            } }).start();
        }
        /** mira si te respondieron y avisa, menos de la reseña que se está viendo ("" si ninguna) */
        @JavascriptInterface public void mirarRespuestas(final String abierta) {
            new Thread(new Runnable() { public void run() { Respuestas.mirar(MainActivity.this, abierta); } }).start();
        }
        private JSONObject error(String t) { JSONObject r = new JSONObject(); try { r.put("error", t); } catch (Exception ignored) { } return r; }
        @JavascriptInterface public void cuentaSalir() { Cuenta.salir(MainActivity.this); }
        @JavascriptInterface public void cuentaSync() { sincronizarAhora(); }
        /** busca actualizaciones en segundo plano y avisa a la pantalla con alActualizar(json) */
        @JavascriptInterface public void actualizar() {
            new Thread(new Runnable() { public void run() {
                final String r = Nube.revisar(MainActivity.this, new Nube.Progreso() { public void paso(final int i, final int n) {
                    runOnUiThread(new Runnable() { public void run() { web.evaluateJavascript("window.alProgreso && alProgreso(" + i + "," + n + ")", null); } });
                } }).toString();
                runOnUiThread(new Runnable() { public void run() { web.evaluateJavascript("window.alActualizar && alActualizar(" + r + ")", null); } });
            } }).start();
        }
        /** versión de la APK ya bajada por detrás (0 si no hay) */
        @JavascriptInterface public int apkLista() { return Nube.apkLista(MainActivity.this); }
        /** baja la APK por detrás y avisa el avance (alBajarApk) y el final (alApkLista) */
        @JavascriptInterface public void bajarApk(final int v) {
            new Thread(new Runnable() { public void run() {
                final boolean ok = Nube.bajarApk(MainActivity.this, v, new Nube.Avance() { public void va(final int p) {
                    runOnUiThread(new Runnable() { public void run() { web.evaluateJavascript("window.alBajarApk && alBajarApk(" + p + ")", null); } });
                } });
                runOnUiThread(new Runnable() { public void run() { web.evaluateJavascript("window.alApkLista && alApkLista(" + ok + ")", null); } });
            } }).start();
        }
        @JavascriptInterface public void instalarApk() {
            new Thread(new Runnable() { public void run() {
                final String r = Nube.instalarApk(MainActivity.this);
                runOnUiThread(new Runnable() { public void run() { web.evaluateJavascript("window.alInstalar && alInstalar(" + JSONObject.quote(r) + ")", null); } });
            } }).start();
        }
        @JavascriptInterface public String versiones() { return "{\"web\":" + Nube.webActual(MainActivity.this) + ",\"apk\":" + Nube.apkActual(MainActivity.this) + "}"; }
        @JavascriptInterface public String datos() { return Datos.leer(MainActivity.this).toString(); }
        @JavascriptInterface public long version() { return Datos.version(MainActivity.this); }

        /** guarda o actualiza una tarea (por id) sin pisar cambios hechos desde los avisos */
        @JavascriptInterface public String guardarTarea(String json) {
            try { synchronized (Datos.class) {
                JSONObject t = new JSONObject(json), d = Datos.leer(MainActivity.this);
                JSONArray a = d.getJSONArray("tareas"); boolean hay = false;
                for (int i = 0; i < a.length(); i++) if (t.optString("id").equals(a.getJSONObject(i).optString("id"))) { a.put(i, t); hay = true; break; }
                if (!hay) a.put(t);
                Datos.guardar(MainActivity.this, d); }
                JSONObject t = new JSONObject(json);
                getSystemService(NotificationManager.class).cancel(Motor.nid(t.optString("id")));
                Motor.reprogramar(MainActivity.this);
            } catch (Exception ignored) { }
            return datos();
        }
        @JavascriptInterface public String borrarTarea(String id) {
            synchronized (Datos.class) {
            JSONObject d = Datos.leer(MainActivity.this);
            JSONArray a = d.optJSONArray("tareas"), n = new JSONArray();
            for (int i = 0; a != null && i < a.length(); i++) if (!id.equals(a.optJSONObject(i).optString("id"))) n.put(a.opt(i));
            try { d.put("tareas", n); } catch (Exception ignored) { }
            Datos.guardar(MainActivity.this, d); }
            getSystemService(NotificationManager.class).cancel(Motor.nid(id));
            Motor.reprogramar(MainActivity.this);
            return datos();
        }
        @JavascriptInterface public String accion(String id, String tipo) { Motor.accion(MainActivity.this, id, tipo); return datos(); }
        @JavascriptInterface public String quitarPremio(String id) {
            JSONObject d = Datos.leer(MainActivity.this); Motor.quitarPremio(d, id); Datos.guardar(MainActivity.this, d); return datos();
        }
        /** un juego terminó: guarda el récord y da puntos (solo las 3 primeras partidas del día de cada juego, máximo 15) */
        @JavascriptInterface public String juego(String j, int puntaje, int pts) {
            try {
                long ahora = System.currentTimeMillis();
                JSONObject d = Datos.leer(MainActivity.this), p = Motor.pr(d);
                JSONObject js = p.optJSONObject("jg"); if (js == null) { js = new JSONObject(); p.put("jg", js); }
                JSONObject g = js.optJSONObject(j); if (g == null) { g = new JSONObject(); js.put(j, g); }
                String hoy = Motor.dia(ahora);
                if (!hoy.equals(g.optString("dia"))) { g.put("dia", hoy); g.put("hoy", 0); }
                int dado = g.optInt("hoy") < 3 ? Math.max(0, Math.min(pts, 15)) : 0;
                Motor.suma(g, "hoy", 1); Motor.suma(g, "veces", 1);
                g.put("mejor", Math.max(g.optInt("mejor"), puntaje)); g.put("ultimo", puntaje);
                if (!hoy.equals(p.optString("mUlt"))) { p.put("mUlt", hoy); Motor.suma(p, "mDias", 1); }
                Motor.suma(p, "pts", dado); p.put("ultJ", dado);
                Datos.guardar(MainActivity.this, d);
            } catch (Exception ignored) { }
            return datos();
        }
        /** guarda datos de recompensas y logros (recompensas propias, canjes, logros ya vistos, niveles de los juegos) */
        @JavascriptInterface public String guardarPr(String json) {
            try {
                JSONObject d = Datos.leer(MainActivity.this), p = Motor.pr(d), n = new JSONObject(json);
                JSONArray k = n.names();
                for (int i = 0; k != null && i < k.length(); i++) p.put(k.getString(i), n.get(k.getString(i)));
                Datos.guardar(MainActivity.this, d);
            } catch (Exception ignored) { }
            return datos();
        }
        @JavascriptInterface public String guardarAjustes(String json) {
            try {
                JSONObject d = Datos.leer(MainActivity.this), aj = d.getJSONObject("aj"), n = new JSONObject(json);
                JSONArray k = n.names();
                for (int i = 0; k != null && i < k.length(); i++) aj.put(k.getString(i), n.get(k.getString(i)));
                Datos.guardar(MainActivity.this, d);
                Motor.reprogramar(MainActivity.this);
            } catch (Exception ignored) { }
            return datos();
        }
        @JavascriptInterface public String importar(String json) {
            try {
                JSONObject n = new JSONObject(json);
                if (!n.has("tareas")) return "";
                Datos.guardar(MainActivity.this, n);
                Motor.reprogramar(MainActivity.this);
            } catch (Exception e) { return ""; }
            return datos();
        }
        @JavascriptInterface public String permisos() {
            JSONObject o = new JSONObject();
            try {
                NotificationManager nm = getSystemService(NotificationManager.class);
                AlarmManager am = getSystemService(AlarmManager.class);
                PowerManager pm = getSystemService(PowerManager.class);
                o.put("notis", nm.areNotificationsEnabled());
                o.put("exactas", Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms());
                o.put("bateria", pm.isIgnoringBatteryOptimizations(getPackageName()));
                o.put("encima", Settings.canDrawOverlays(MainActivity.this));
                o.put("completa", Build.VERSION.SDK_INT < 34 || nm.canUseFullScreenIntent());
                o.put("instalar", getPackageManager().canRequestPackageInstalls());
            } catch (Exception ignored) { }
            return o.toString();
        }
        @JavascriptInterface public void pedirNotis() {
            runOnUiThread(new Runnable() { public void run() {
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
                        && !getSharedPreferences("acuerdate", MODE_PRIVATE).getBoolean("pidioNotis", false)) {
                    getSharedPreferences("acuerdate", MODE_PRIVATE).edit().putBoolean("pidioNotis", true).apply();
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 3);
                } else {
                    startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()));
                }
            }});
        }
        @JavascriptInterface public void abrirExactas() {
            if (Build.VERSION.SDK_INT >= 31) {
                try { startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + getPackageName()))); }
                catch (Exception e) { abrirApp(); }
            }
        }
        @JavascriptInterface public void abrirBateria() {
            try { startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName()))); }
            catch (Exception e) { abrirApp(); }
        }
        @JavascriptInterface public void abrirEncima() {
            try { startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName()))); }
            catch (Exception e) { abrirApp(); }
        }
        @JavascriptInterface public void abrirCompleta() {
            try { startActivity(new Intent("android.settings.MANAGE_APP_USE_FULL_SCREEN_INTENT", Uri.parse("package:" + getPackageName()))); }
            catch (Exception e) { abrirApp(); }
        }
        /** "Instalar apps desconocidas" para Acuérdate: sin esto Android rechaza las actualizaciones */
        @JavascriptInterface public void abrirInstalar() {
            try { startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()))); }
            catch (Exception e) { abrirApp(); }
        }
        @JavascriptInterface public void pruebaPantalla() {
            startActivity(new Intent(MainActivity.this, Pantalla.class).putExtra("id", "__prueba").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        }
        @JavascriptInterface public void abrirApp() {
            startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
        }
        @JavascriptInterface public boolean dictar() {
            try {
                Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                        .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                        .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es-419")
                        .putExtra(RecognizerIntent.EXTRA_PROMPT, "¿Qué no quieres olvidar?");
                startActivityForResult(i, DICTAR);
                return true;
            } catch (Exception e) { return false; }
        }
        @JavascriptInterface public void prueba() { Motor.prueba(MainActivity.this); }
        @JavascriptInterface public void pruebaCerrada() { Motor.pruebaCerrada(MainActivity.this); }
        @JavascriptInterface public String marca() { return Build.MANUFACTURER == null ? "" : Build.MANUFACTURER.toLowerCase(); }
        /** Xiaomi, Oppo, Vivo, Huawei... tienen su propio "inicio automático" que bloquea las alarmas si está apagado */
        @JavascriptInterface public void abrirAutoinicio() {
            String[][] cs = {
                {"com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"},
                {"com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity"},
                {"com.coloros.safecenter", "com.coloros.safecenter.startupapp.StartupAppListActivity"},
                {"com.oplus.safecenter", "com.oplus.safecenter.permission.startup.StartupAppListActivity"},
                {"com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity"},
                {"com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.AddWhiteListActivity"},
                {"com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity"},
                {"com.huawei.systemmanager", "com.huawei.systemmanager.optimize.process.ProtectActivity"},
                {"com.transsion.phonemaster", "com.cyin.himgr.autostart.AutoStartActivity"},
                {"com.samsung.android.lool", "com.samsung.android.sm.battery.ui.BatteryActivity"},
                {"com.asus.mobilemanager", "com.asus.mobilemanager.autostart.AutoStartActivity"},
            };
            for (String[] c : cs) {
                try { startActivity(new Intent().setComponent(new android.content.ComponentName(c[0], c[1])).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); return; }
                catch (Exception ignored) { }
            }
            abrirApp();
        }
        /** el color de la barra de arriba sigue al tono de cada sección */
        /* modo oscuro: barras del sistema oscuras con íconos claros */
        @JavascriptInterface public void tema(final String hex, final boolean oscuro) {
            getSharedPreferences("acuerdate", MODE_PRIVATE).edit().putBoolean("temaOscuro", oscuro).apply();
            runOnUiThread(new Runnable() { public void run() { barrasTema(hex, oscuro); if (web != null) web.setBackgroundColor(oscuro ? 0xFF111218 : 0xFFF3F2F0); } });
        }
        @JavascriptInterface public void barra(final String hex) {
            runOnUiThread(new Runnable() { public void run() { try { getWindow().setStatusBarColor(android.graphics.Color.parseColor(hex)); } catch (Exception ignored) { } } });
        }

        // ---------- gimnasio (se guarda aparte para no cargar los recordatorios) ----------
        @JavascriptInterface public String gymLeer() { return getSharedPreferences("gym", MODE_PRIVATE).getString("datos", "{}"); }
        @JavascriptInterface public void gymGuardar(String json) { getSharedPreferences("gym", MODE_PRIVATE).edit().putString("datos", json).commit(); Cuenta.pronto(MainActivity.this); }
        @JavascriptInterface public String pasos() { return Pasos.json(MainActivity.this); }
        @JavascriptInterface public void pedirPasos() {
            runOnUiThread(new Runnable() { public void run() {
                if (Build.VERSION.SDK_INT >= 29 && !Pasos.hayPermiso(MainActivity.this)) {
                    if (getSharedPreferences("acuerdate", MODE_PRIVATE).getBoolean("pidioPasos", false) && !shouldShowRequestPermissionRationale(Manifest.permission.ACTIVITY_RECOGNITION)) abrirApp();
                    else { getSharedPreferences("acuerdate", MODE_PRIVATE).edit().putBoolean("pidioPasos", true).apply(); requestPermissions(new String[]{Manifest.permission.ACTIVITY_RECOGNITION}, 5); }
                }
            }});
        }
        /** puntos del gimnasio: cada "clave" paga una sola vez (ej. pasos-2026-12-08, ses-abc, pr-abc) */
        @JavascriptInterface public String premioGym(String clave, int pts, String stat) {
            try {
                JSONObject d = Datos.leer(MainActivity.this), p = Motor.pr(d);
                JSONObject dados = p.optJSONObject("gymDados"); if (dados == null) { dados = new JSONObject(); p.put("gymDados", dados); }
                if (!dados.has(clave)) {
                    dados.put(clave, System.currentTimeMillis());
                    Motor.suma(p, "pts", Math.max(0, Math.min(pts, 50)));
                    if (stat != null && !stat.isEmpty()) Motor.suma(p, stat, 1);
                    // no guardar claves de hace más de 60 días
                    long lim = System.currentTimeMillis() - 60L * 86_400_000L;
                    JSONArray k = dados.names();
                    for (int i = 0; k != null && i < k.length(); i++) if (dados.optLong(k.getString(i)) < lim) dados.remove(k.getString(i));
                    Datos.guardar(MainActivity.this, d);
                }
            } catch (Exception ignored) { }
            return datos();
        }
        @JavascriptInterface public void compartir(String texto) {
            Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, texto);
            startActivity(Intent.createChooser(i, "Guardar respaldo"));
        }
    }
}
