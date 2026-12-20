package com.acuerdate.app;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashMap;

/**
 * Actualizaciones sin reinstalar.
 * La pantalla (html, js, css) se sirve desde https://app.acuerdate/: primero la versión descargada (files/www),
 * y lo que no se haya descargado sale de lo que trae el .apk. Los datos nunca salen del celular.
 */
public class Nube {
    static final String SERVIDOR = "https://raw.githubusercontent.com/Anuarsin/acuerdate/main/nube/";
    static final String HOST = "app.acuerdate";
    static final String ORIGEN = "https://" + HOST + "/";

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("nube", Context.MODE_PRIVATE); }

    /** versión de la pantalla que viene dentro del .apk (la escribe fuente/apk.py) */
    static int webApk(Context c) {
        try (InputStream in = c.getAssets().open("www/web-version.txt")) { return Integer.parseInt(new String(leer(in), "UTF-8").trim()); }
        catch (Exception e) { return 0; }
    }
    static int webActual(Context c) { return Math.max(webApk(c), prefs(c).getInt("web", 0)); }
    static boolean usarDescargada(Context c) { return prefs(c).getInt("web", 0) > webApk(c); }

    static int apkActual(Context c) {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionCode; } catch (Exception e) { return 0; }
    }

    private static String tipo(String r) {
        if (r.endsWith(".html")) return "text/html"; if (r.endsWith(".js")) return "application/javascript";
        if (r.endsWith(".css")) return "text/css"; if (r.endsWith(".webp")) return "image/webp"; if (r.endsWith(".png")) return "image/png";
        if (r.endsWith(".svg")) return "image/svg+xml"; if (r.endsWith(".ttf")) return "font/ttf"; if (r.endsWith(".json")) return "application/json";
        return "application/octet-stream";
    }

    static WebResourceResponse servir(Context c, WebResourceRequest r) {
        Uri u = r.getUrl();
        if (!HOST.equals(u.getHost())) return null;
        String ruta = u.getPath() == null || u.getPath().equals("/") ? "index.html" : u.getPath().substring(1);
        HashMap<String, String> cab = new HashMap<>();
        cab.put("Cache-Control", "no-cache");
        if (ruta.contains("..")) return new WebResourceResponse("text/plain", "utf-8", 404, "No", cab, new java.io.ByteArrayInputStream(new byte[0]));
        try {
            File f = new File(c.getFilesDir(), "www/" + ruta);
            InputStream in = usarDescargada(c) && f.isFile() ? new FileInputStream(f) : c.getAssets().open("www/" + ruta);
            return new WebResourceResponse(tipo(ruta), "utf-8", 200, "OK", cab, in);
        } catch (Exception e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "No existe", cab, new java.io.ByteArrayInputStream(new byte[0]));
        }
    }

    static byte[] leer(InputStream in) throws Exception {
        ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[16384]; int n;
        while ((n = in.read(b)) > 0) o.write(b, 0, n);
        return o.toByteArray();
    }
    static byte[] bajar(String url) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        h.setConnectTimeout(10000); h.setReadTimeout(60000); h.setUseCaches(false);
        if (h.getResponseCode() != 200) throw new Exception("HTTP " + h.getResponseCode());
        try (InputStream in = h.getInputStream()) { return leer(in); }
    }
    private static void borrar(File f) { if (f.isDirectory()) { File[] l = f.listFiles(); if (l != null) for (File x : l) borrar(x); } f.delete(); }

    /**
     * Revisa el servidor (se llama en segundo plano). Si hay pantalla nueva, la baja completa y la deja lista.
     * Devuelve {web: true si se instaló una pantalla nueva, nota, apk: versión del .apk nuevo o 0}.
     */
    /** avisa cuántos archivos van bajando (para la pantalla de "Actualizando…") */
    interface Progreso { void paso(int i, int n); }

    static JSONObject revisar(Context c) { return revisar(c, null); }
    static JSONObject revisar(Context c, Progreso prog) {
        JSONObject res = new JSONObject();
        try {
            JSONObject v = new JSONObject(new String(bajar(SERVIDOR + "version.json?t=" + System.currentTimeMillis()), "UTF-8"));
            int web = v.optInt("web"), apk = v.optInt("apk");
            res.put("nota", v.optString("nota"));
            res.put("apk", apk > apkActual(c) && v.optInt("apkMin", 0) <= apk ? apk : 0);
            res.put("web", false);
            if (web > webActual(c) && v.optInt("necesitaApk", 0) <= apkActual(c)) {
                JSONArray arch = v.getJSONArray("archivos");
                File tmp = new File(c.getFilesDir(), "www-nueva"); borrar(tmp); tmp.mkdirs();
                for (int i = 0; i < arch.length(); i++) {
                    String n = arch.getString(i); if (n.contains("..")) continue;
                    File f = new File(tmp, n); f.getParentFile().mkdirs();
                    try (FileOutputStream fo = new FileOutputStream(f)) { fo.write(bajar(SERVIDOR + n + "?v=" + web)); }
                    if (prog != null) prog.paso(i + 1, arch.length());
                }
                File www = new File(c.getFilesDir(), "www"); borrar(www);
                if (tmp.renameTo(www)) { prefs(c).edit().putInt("web", web).apply(); res.put("web", true); }
            }
        } catch (Exception e) { try { res.put("error", String.valueOf(e.getMessage())); } catch (Exception ignored) { } }
        return res;
    }

    /** La APK se baja por detrás mientras se usa la app (files/apk/acuerdate-N.apk) y se instala la próxima vez que se abre. */
    static File apkArchivo(Context c, int v) { return new File(c.getFilesDir(), "apk/acuerdate-" + v + ".apk"); }

    /** Versión de la APK ya bajada y más nueva que la instalada (0 si no hay). Borra las que ya se instalaron. */
    static int apkLista(Context c) {
        File[] l = new File(c.getFilesDir(), "apk").listFiles();
        if (l == null) return 0;
        int mejor = 0;
        for (File f : l) {
            String n = f.getName();
            if (!n.startsWith("acuerdate-") || !n.endsWith(".apk")) continue;   // las .part son descargas a medias
            int v;
            try { v = Integer.parseInt(n.substring(10, n.length() - 4)); } catch (Exception e) { continue; }
            if (v > apkActual(c)) mejor = Math.max(mejor, v); else f.delete();
        }
        return mejor;
    }

    interface Avance { void va(int porcentaje); }

    /** Baja la APK v por partes; solo queda con su nombre final si llegó completa. */
    static boolean bajarApk(Context c, int v, Avance av) {
        File dst = apkArchivo(c, v);
        if (dst.isFile()) return true;
        dst.getParentFile().mkdirs();
        File parte = new File(dst.getPath() + ".part");
        try {
            HttpURLConnection h = (HttpURLConnection) new URL(SERVIDOR + "Acuerdate.apk?t=" + System.currentTimeMillis()).openConnection();
            h.setConnectTimeout(10000); h.setReadTimeout(60000); h.setUseCaches(false);
            if (h.getResponseCode() != 200) return false;
            long total = h.getContentLengthLong(), n = 0;
            try (InputStream in = h.getInputStream(); OutputStream o = new FileOutputStream(parte)) {
                byte[] b = new byte[65536]; int r, ult = -1;
                while ((r = in.read(b)) > 0) {
                    o.write(b, 0, r); n += r;
                    if (total > 0) { int p = (int) (100 * n / total); if (p != ult) { ult = p; av.va(p); } }
                }
            }
            if (total > 0 && n != total) { parte.delete(); return false; }
            return parte.renameTo(dst);
        } catch (Exception e) { parte.delete(); return false; }
    }

    /** Baja el .apk nuevo y lo instala encima (los datos se quedan). En Android 12+, si la app se instaló a sí misma
     * la vez anterior, Android no pide confirmar; la primera vez sí. Al terminar, Receptor vuelve a abrir la app. */
    static String instalarApk(Activity a) {
        try {
            if (!a.getPackageManager().canRequestPackageInstalls()) return "permiso";   // la pantalla abre el ajuste
            int lista = apkLista(a);   // la que ya se bajó por detrás; si no hay, se baja ahora
            byte[] apk;
            if (lista > 0) { try (InputStream in = new FileInputStream(apkArchivo(a, lista))) { apk = leer(in); } }
            else apk = bajar(SERVIDOR + "Acuerdate.apk?t=" + System.currentTimeMillis());
            PackageInstaller pi = a.getPackageManager().getPackageInstaller();
            PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            p.setAppPackageName(a.getPackageName());
            if (Build.VERSION.SDK_INT >= 31) p.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
            if (Build.VERSION.SDK_INT >= 34) p.setRequestUpdateOwnership(true);
            prefs(a).edit().putLong("reabrir", System.currentTimeMillis()).commit();
            int id = pi.createSession(p);
            try (PackageInstaller.Session s = pi.openSession(id)) {
                try (OutputStream o = s.openWrite("acuerdate.apk", 0, apk.length)) { o.write(apk); s.fsync(o); }
                Intent i = new Intent(a, Resultado.class);
                int fl = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
                s.commit(PendingIntent.getBroadcast(a, 77, i, fl).getIntentSender());
            }
            return "ok";
        } catch (Exception e) { return "No se pudo bajar la actualización: " + e.getMessage(); }
    }

    /** Android avisa aquí; si pide confirmación, se la mostramos a la persona; si falla, se lo decimos (antes fallaba callado). */
    public static class Resultado extends BroadcastReceiver {
        @Override public void onReceive(Context c, Intent i) {
            int st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, -99);
            if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                Intent confirmar = i.getParcelableExtra(Intent.EXTRA_INTENT);
                if (confirmar != null) { confirmar.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); c.startActivity(confirmar); }
            } else if (st != PackageInstaller.STATUS_SUCCESS) {
                prefs(c).edit().remove("reabrir").apply();
                String m = i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
                android.util.Log.w("Acuerdate", "instalar apk: estado " + st + " " + m);
                android.widget.Toast.makeText(c, st == PackageInstaller.STATUS_FAILURE_ABORTED ? "Actualización cancelada" : "No se pudo instalar la actualización (" + st + "): " + m, android.widget.Toast.LENGTH_LONG).show();
            }
        }
    }
}
