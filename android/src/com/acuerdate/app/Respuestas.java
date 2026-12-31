package com.acuerdate.app;

import android.app.Notification;
import android.app.NotificationManager;
import android.content.Context;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Avisa cuando alguien responde a tu reseña o a tu comentario. No hay servidor de avisos (push): se pregunta desde
 * Vigia (cada ~15 min con la app cerrada) y desde la pantalla (cada 30 s con la app abierta).
 * La última respuesta ya vista queda junto a la cuenta: al salir o entrar con otra se empieza de nuevo.
 */
final class Respuestas {
    static final String ETIQUETA = "respuesta";

    /** abierta: la reseña que se está viendo ahora (de esa no se avisa), o null */
    static synchronized void mirar(Context c, String abierta) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (abierta != null && !abierta.isEmpty()) nm.cancel(ETIQUETA, num(abierta));
        if (!Cuenta.conectada(c)) return;
        JSONObject aj = Datos.leer(c).optJSONObject("aj");
        boolean quiere = aj.optBoolean("respuestas", true);
        if (quiere && Motor.enSilencio(aj, System.currentTimeMillis())) return;   // de noche no: queda para cuando termine el silencio
        try {
            String token = Cuenta.p(c).getString("token", ""), desde = Cuenta.p(c).getString("resp_vista", null);
            JSONObject r = Cuenta.pedir(c, "POST", "resenas", new JSONObject().put("a", "avisos").put("desde", desde == null ? JSONObject.NULL : desde));
            if (!r.has("ultima") || !token.equals(Cuenta.p(c).getString("token", ""))) return;   // cambió de cuenta mientras preguntaba
            Cuenta.p(c).edit().putString("resp_vista", r.getString("ultima")).commit();
            if (!quiere || desde == null) return;   // la primera vez solo se anota por dónde va
            JSONArray l = r.optJSONArray("nuevas");
            Map<String, JSONArray> por = new LinkedHashMap<>();
            for (int i = 0; l != null && i < l.length(); i++) {
                JSONObject x = l.getJSONObject(i); String id = x.getString("resena");
                if (id.equals(abierta)) continue;
                if (!por.containsKey(id)) por.put(id, new JSONArray());
                por.get(id).put(x);
            }
            Motor.canales(c);
            for (Map.Entry<String, JSONArray> e : por.entrySet()) avisar(c, nm, e.getKey(), e.getValue());
        } catch (Exception ignored) { }   // sin internet: se intenta en la próxima
    }

    private static void avisar(Context c, NotificationManager nm, String resena, JSONArray l) throws Exception {
        JSONObject u = l.getJSONObject(l.length() - 1);
        String titulo = l.length() == 1 ? u.getString("nombre") + (u.optBoolean("mia") ? " respondió a tu comentario" : " respondió a tu reseña") : l.length() + " respuestas nuevas";
        Notification.Builder b = new Notification.Builder(c, Motor.CANAL_RESP)
                .setSmallIcon(R.drawable.ic_aviso).setColor(0xFF2A2F6B).setContentTitle(titulo)
                .setContentText(l.length() == 1 ? u.getString("texto") : u.getString("nombre") + ": " + u.getString("texto"))
                .setCategory(Notification.CATEGORY_SOCIAL).setAutoCancel(true)
                .setContentIntent(Motor.abrir(c, "resena:" + resena, 700_000_000 + num(resena)));
        if (l.length() == 1) b.setStyle(new Notification.BigTextStyle().bigText(u.getString("texto")));
        else {
            Notification.InboxStyle s = new Notification.InboxStyle();
            for (int i = Math.max(0, l.length() - 6); i < l.length(); i++) s.addLine(l.getJSONObject(i).getString("nombre") + ": " + l.getJSONObject(i).getString("texto"));
            b.setStyle(s);
        }
        nm.notify(ETIQUETA, num(resena), b.build());
    }
    private static int num(String id) { try { return (int) (Long.parseLong(id) % 100_000_000L); } catch (Exception e) { return 0; } }
}
