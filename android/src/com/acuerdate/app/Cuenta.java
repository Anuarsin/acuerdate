package com.acuerdate.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.HandlerThread;
import org.json.JSONObject;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/**
 * Cuenta en la nube: copia de los datos (tareas, gym, pasos) en el servidor de Acuérdate.
 * Si desinstalas o cambias de celular, entras con tu correo y vuelve todo.
 * Cada documento lleva la hora de su último cambio ("act"): gana el más nuevo.
 */
public class Cuenta {
    static final String API = "https://acuerdate-cuentas.vercel.app/api/";
    static final String[] CLAVES = {"datos", "gym", "pasos"};

    static SharedPreferences p(Context c) { return c.getSharedPreferences("cuenta", Context.MODE_PRIVATE); }
    static boolean conectada(Context c) { return p(c).getString("token", null) != null; }

    // ---------- leer y escribir lo que hay en el celular ----------
    static String local(Context c, String clave) {
        if ("datos".equals(clave)) return c.getSharedPreferences("acuerdate", Context.MODE_PRIVATE).getString("datos", "{}");
        if ("gym".equals(clave)) return c.getSharedPreferences("gym", Context.MODE_PRIVATE).getString("datos", "{}");
        try { return new JSONObject().put("dias", new JSONObject(c.getSharedPreferences("pasos", Context.MODE_PRIVATE).getString("dias", "{}"))).toString(); }
        catch (Exception e) { return "{}"; }
    }
    static void aplicar(Context c, String clave, JSONObject d) throws Exception {
        if ("datos".equals(clave)) c.getSharedPreferences("acuerdate", Context.MODE_PRIVATE).edit().putString("datos", d.toString()).commit();
        else if ("gym".equals(clave)) c.getSharedPreferences("gym", Context.MODE_PRIVATE).edit().putString("datos", d.toString()).commit();
        else {   // pasos: se juntan los días; si un día está en los dos lados, queda el número mayor
            SharedPreferences sp = c.getSharedPreferences("pasos", Context.MODE_PRIVATE);
            JSONObject mios = new JSONObject(sp.getString("dias", "{}")), suyos = d.optJSONObject("dias");
            if (suyos != null) for (java.util.Iterator<String> it = suyos.keys(); it.hasNext(); ) { String k = it.next(); mios.put(k, Math.max(mios.optInt(k), suyos.optInt(k))); }
            sp.edit().putString("dias", mios.toString()).commit();
        }
    }
    static boolean vacioLocal(Context c) {
        try {
            JSONObject d = new JSONObject(local(c, "datos")), g = new JSONObject(local(c, "gym"));
            return (d.optJSONArray("tareas") == null || d.optJSONArray("tareas").length() == 0) && (g.optJSONArray("ses") == null || g.optJSONArray("ses").length() == 0) && !g.has("perfil");
        } catch (Exception e) { return true; }
    }
    static String huella(String s) {
        try { byte[] h = MessageDigest.getInstance("SHA-256").digest(s.getBytes("UTF-8")); StringBuilder b = new StringBuilder(); for (int i = 0; i < 12; i++) b.append(String.format("%02x", h[i])); return b.toString(); }
        catch (Exception e) { return String.valueOf(s.hashCode()); }
    }
    static void marcar(Context c, String clave, long act) { p(c).edit().putString("h_" + clave, huella(local(c, clave))).putLong("act_" + clave, act).apply(); }

    // ---------- servidor ----------
    static JSONObject pedir(Context c, String metodo, String ruta, JSONObject cuerpo) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL(API + ruta).openConnection();
        h.setConnectTimeout(12000); h.setReadTimeout(30000); h.setRequestMethod(metodo);
        String t = p(c).getString("token", null);
        if (t != null) h.setRequestProperty("Authorization", "Bearer " + t);
        if (cuerpo != null) {
            h.setDoOutput(true); h.setRequestProperty("Content-Type", "application/json");
            try (OutputStream o = h.getOutputStream()) { o.write(cuerpo.toString().getBytes("UTF-8")); }
        }
        int cod = h.getResponseCode();
        InputStream in = cod < 400 ? h.getInputStream() : h.getErrorStream();
        JSONObject r = new JSONObject(new String(Nube.leer(in), "UTF-8"));
        if (cod == 401 && !ruta.equals("cuenta")) { p(c).edit().remove("token").putBoolean("vencio", true).apply(); }
        if (cod >= 400) throw new Exception(r.optString("error", "Error " + cod));
        return r;
    }

    /** sube lo que cambió aquí y baja lo que cambió en otro celular. Devuelve true si llegaron datos nuevos. */
    static synchronized boolean sincronizar(Context c) throws Exception {
        if (!conectada(c)) return false;
        JSONObject docs = pedir(c, "GET", "datos", null).getJSONObject("docs"), subir = new JSONObject();
        boolean llego = false; long ahora = System.currentTimeMillis();
        for (String k : CLAVES) {
            boolean cambioAqui = !huella(local(c, k)).equals(p(c).getString("h_" + k, ""));
            JSONObject nube = docs.optJSONObject(k);
            long actNube = nube == null ? 0 : nube.optLong("act");
            if (nube != null && actNube > p(c).getLong("act_" + k, 0) && !cambioAqui) {
                aplicar(c, k, nube.getJSONObject("datos")); marcar(c, k, actNube); llego = true;
            } else if (cambioAqui || nube == null) {
                subir.put(k, new JSONObject().put("datos", new JSONObject(local(c, k))).put("act", Math.max(ahora, actNube + 1)));
            }
        }
        if (subir.length() > 0) {
            pedir(c, "POST", "datos", new JSONObject().put("docs", subir));
            for (java.util.Iterator<String> it = subir.keys(); it.hasNext(); ) { String k = it.next(); marcar(c, k, subir.getJSONObject(k).getLong("act")); }
        }
        p(c).edit().putLong("ult", System.currentTimeMillis()).apply();
        if (llego) Motor.reprogramar(c);
        return llego;
    }

    /** identificador fijo de este celular (sobrevive a cerrar sesión) */
    static String dispositivo(Context c) {
        SharedPreferences n = Nube.prefs(c);
        String id = n.getString("dispositivo", null);
        if (id == null) { id = java.util.UUID.randomUUID().toString(); n.edit().putString("dispositivo", id).apply(); }
        return id;
    }
    static String nombreCelular() {
        String m = android.os.Build.MANUFACTURER, mo = android.os.Build.MODEL;
        if (mo.toLowerCase().startsWith(m.toLowerCase())) return mo;
        return m.substring(0, 1).toUpperCase() + m.substring(1) + " " + mo;
    }

    /** crear, entrar o recuperar (con código de rescate). Devuelve {ok, rescate?} o {preguntar: true} si la cuenta y el celular tienen cosas distintas. */
    static JSONObject entrar(Context c, String accion, String correo, String clave, String codigo, boolean confianza) throws Exception {
        JSONObject r = pedir(c, "POST", "cuenta", new JSONObject().put("accion", accion).put("correo", correo).put("clave", clave).put("codigo", codigo)
            .put("dispositivo", dispositivo(c)).put("nombre", nombreCelular()).put("confianza", confianza));
        p(c).edit().clear().putString("token", r.getString("token")).putString("correo", r.getString("correo")).putBoolean("confianza", confianza).commit();
        JSONObject res = new JSONObject().put("ok", true);
        if (r.has("rescate")) res.put("rescate", r.getString("rescate"));
        if ("crear".equals(accion)) { elegir(c, "celular"); return res; }
        JSONObject docs = pedir(c, "GET", "datos", null).getJSONObject("docs");
        if (docs.length() == 0) { elegir(c, "celular"); return res; }
        if (vacioLocal(c)) { elegir(c, "nube"); return res.put("llego", true); }
        return res.put("ok", false).put("preguntar", true);
    }
    static JSONObject rescateNuevo(Context c, String clave) throws Exception {
        return new JSONObject().put("rescate", pedir(c, "POST", "cuenta", new JSONObject().put("accion", "rescate").put("clave", clave)).getString("rescate"));
    }
    static JSONObject dispositivos(Context c) throws Exception { return pedir(c, "GET", "dispositivos", null); }
    static JSONObject quitar(Context c, String id) throws Exception {
        pedir(c, "POST", "dispositivos", new JSONObject().put("accion", "quitar").put("id", id));
        return dispositivos(c);
    }
    static JSONObject confiar(Context c, String id, boolean si) throws Exception {
        JSONObject r = pedir(c, "POST", "dispositivos", new JSONObject().put("accion", "confianza").put("id", id).put("confianza", si));
        if (r.has("token")) p(c).edit().putString("token", r.getString("token")).putBoolean("confianza", si).apply();
        return dispositivos(c);
    }

    /** "nube": quedarse con lo de la cuenta. "celular": subir lo de este celular a la cuenta. */
    static void elegir(Context c, String cual) throws Exception {
        JSONObject docs = pedir(c, "GET", "datos", null).getJSONObject("docs");
        long ahora = System.currentTimeMillis();
        if ("nube".equals(cual)) {
            for (String k : CLAVES) { JSONObject n = docs.optJSONObject(k); if (n != null) { aplicar(c, k, n.getJSONObject("datos")); marcar(c, k, n.optLong("act")); } }
            Motor.reprogramar(c);
        } else {
            JSONObject subir = new JSONObject();
            for (String k : CLAVES) { JSONObject n = docs.optJSONObject(k); subir.put(k, new JSONObject().put("datos", new JSONObject(local(c, k))).put("act", Math.max(ahora, n == null ? 0 : n.optLong("act") + 1))); }
            pedir(c, "POST", "datos", new JSONObject().put("docs", subir));
            for (String k : CLAVES) marcar(c, k, subir.getJSONObject(k).getLong("act"));
        }
        p(c).edit().putLong("ult", System.currentTimeMillis()).apply();
    }

    static void borrar(Context c, String clave) throws Exception {
        pedir(c, "POST", "cuenta", new JSONObject().put("accion", "borrar").put("clave", clave));
        p(c).edit().clear().commit();
    }
    static void salir(Context c) { p(c).edit().clear().commit(); }

    static String estado(Context c) {
        try { return new JSONObject().put("correo", p(c).getString("correo", "")).put("conectada", conectada(c)).put("vencio", p(c).getBoolean("vencio", false)).put("confianza", p(c).getBoolean("confianza", true)).put("ult", p(c).getLong("ult", 0)).put("error", p(c).getString("error", "")).toString(); }
        catch (Exception e) { return "{}"; }
    }

    // ---------- copia automática unos segundos después de cada cambio ----------
    private static Handler hilo;
    static synchronized void pronto(final Context ctx) {
        final Context c = ctx.getApplicationContext();
        if (!conectada(c)) return;
        if (hilo == null) { HandlerThread t = new HandlerThread("cuenta"); t.start(); hilo = new Handler(t.getLooper()); }
        hilo.removeCallbacksAndMessages(null);
        hilo.postDelayed(new Runnable() { public void run() {
            try { if (sincronizar(c)) p(c).edit().putBoolean("llego", true).apply(); p(c).edit().remove("error").apply(); }
            catch (Exception e) { p(c).edit().putString("error", String.valueOf(e.getMessage())).apply(); }
        } }, 4000);
    }
}
