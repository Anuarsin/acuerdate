package com.acuerdate.app;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;

/** Todo se guarda en el celular (SharedPreferences) como un JSON:
 *  { tareas: [ {id, t, n, cuando, imp, rep, ins, hecha, creada, sig, avisos} ], aj: {...}, ver }
 *  cuando = hora del aviso en ms (0 = sin hora) · sig = próximo "insistir" · hecha = ms en que se hizo (0 = pendiente) */
public final class Datos {
    private static final String PREFS = "acuerdate", CLAVE = "datos";

    public static synchronized JSONObject leer(Context c) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        JSONObject d;
        try { d = new JSONObject(p.getString(CLAVE, "{}")); } catch (Exception e) { d = new JSONObject(); }
        try {
            if (!d.has("tareas")) d.put("tareas", new JSONArray());
            JSONObject aj = d.optJSONObject("aj");
            if (aj == null) { aj = new JSONObject(); d.put("aj", aj); }
            if (!aj.has("manana")) aj.put("manana", "08:00");
            if (!aj.has("noche")) aj.put("noche", "21:00");
            if (!aj.has("silIni")) aj.put("silIni", "22:30");
            if (!aj.has("silFin")) aj.put("silFin", "07:00");
            if (!aj.has("fija")) aj.put("fija", true);
            if (!aj.has("resumen")) aj.put("resumen", true);
            if (!d.has("ver")) d.put("ver", 0);
            if (!aj.has("pantalla")) aj.put("pantalla", true);
            if (!d.has("pr")) {   // primera vez con puntos: te regala lo que ya habías hecho
                JSONArray ts = d.getJSONArray("tareas"); int n = 0;
                for (int i = 0; i < ts.length(); i++) if (ts.optJSONObject(i) != null && ts.optJSONObject(i).optLong("hecha") > 0) n++;
                d.put("pr", new JSONObject().put("pts", n * 10).put("hechas", n));
            }
        } catch (Exception ignored) { }
        return d;
    }

    public static synchronized void guardar(Context c, JSONObject d) {
        try { d.put("ver", d.optLong("ver") + 1); } catch (Exception ignored) { }
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(CLAVE, d.toString()).commit();
        Cuenta.pronto(c);   // copia en la nube unos segundos después
    }

    public static long version(Context c) { return leer(c).optLong("ver"); }

    static JSONObject buscar(JSONObject d, String id) {
        JSONArray a = d.optJSONArray("tareas");
        for (int i = 0; a != null && i < a.length(); i++) {
            JSONObject t = a.optJSONObject(i);
            if (t != null && id.equals(t.optString("id"))) return t;
        }
        return null;
    }
}
