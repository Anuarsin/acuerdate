package com.acuerdate.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;
import android.provider.Settings;
import org.json.JSONArray;
import org.json.JSONObject;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

/** El cerebro: decide cuándo avisar, insiste hasta que marques "Hecho", respeta las horas de silencio,
 *  manda el plan de la mañana y el repaso de la noche, y mantiene la notificación fija y el widget al día. */
public final class Motor {
    static final String CANAL_AVISO = "avisos", CANAL_IMP = "importantes", CANAL_RES = "resumen", CANAL_FIJA = "fija", CANAL_CALLADO = "callados", CANAL_RESPALDO = "callados_alto", CANAL_RESP = "respuestas";
    static final int ID_FIJA = 1, ID_RES = 2;
    static final long MIN = 60_000L;
    static final Locale ES = new Locale("es");

    // ---------- canales ----------
    public static void canales(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        AudioAttributes aa = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
        NotificationChannel a = new NotificationChannel(CANAL_AVISO, "Recordatorios", NotificationManager.IMPORTANCE_HIGH);
        a.setDescription("Cuando llega la hora de algo y cuando te insiste");
        a.enableVibration(true); a.setVibrationPattern(new long[]{0, 250, 150, 250});
        a.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION), aa);
        NotificationChannel b = new NotificationChannel(CANAL_IMP, "Importantes", NotificationManager.IMPORTANCE_HIGH);
        b.setDescription("Lo que marcaste como importante: suena y vibra más fuerte");
        b.enableVibration(true); b.setVibrationPattern(new long[]{0, 600, 200, 600, 200, 600});
        b.enableLights(true); b.setLightColor(0xFFE5483D);
        b.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION), aa);
        NotificationChannel r = new NotificationChannel(CANAL_RES, "Plan del día y repaso", NotificationManager.IMPORTANCE_DEFAULT);
        r.setDescription("Lo que tienes hoy (mañana) y lo que viene (noche)");
        NotificationChannel f = new NotificationChannel(CANAL_FIJA, "Pendientes siempre a la vista", NotificationManager.IMPORTANCE_LOW);
        f.setDescription("Notificación fija y silenciosa con lo que tienes pendiente");
        f.setShowBadge(false);
        NotificationChannel q = new NotificationChannel(CANAL_CALLADO, "Recordatorios con la isla", NotificationManager.IMPORTANCE_LOW);
        q.setDescription("Cuando estás usando el celular te aviso con la isla de arriba; esta notificación queda guardada en silencio");
        // la isla ya sonó: si no pudo mostrarse, el aviso sale arriba (heads-up) pero sin volver a sonar ni vibrar
        NotificationChannel h = new NotificationChannel(CANAL_RESPALDO, "Recordatorios (respaldo de la isla)", NotificationManager.IMPORTANCE_HIGH);
        h.setDescription("Si la isla no alcanza a aparecer, el aviso sale arriba en silencio (ya sonó)");
        h.setSound(null, null); h.enableVibration(false); h.setVibrationPattern(null);
        nm.createNotificationChannel(a); nm.createNotificationChannel(b); nm.createNotificationChannel(r); nm.createNotificationChannel(f); nm.createNotificationChannel(q);
        nm.createNotificationChannel(h);
        NotificationChannel s = new NotificationChannel(CANAL_RESP, "Respuestas", NotificationManager.IMPORTANCE_HIGH);
        s.setDescription("Cuando alguien responde a tu reseña o a tu comentario");
        nm.createNotificationChannel(s);
    }

    // ---------- utilidades de tiempo ----------
    static int[] hm(String s) {
        try { String[] p = s.split(":"); return new int[]{Integer.parseInt(p[0]), Integer.parseInt(p[1])}; }
        catch (Exception e) { return new int[]{8, 0}; }
    }
    static long hoyA(long base, String hhmm) {
        int[] x = hm(hhmm); Calendar k = Calendar.getInstance(); k.setTimeInMillis(base);
        k.set(Calendar.HOUR_OF_DAY, x[0]); k.set(Calendar.MINUTE, x[1]); k.set(Calendar.SECOND, 0); k.set(Calendar.MILLISECOND, 0);
        return k.getTimeInMillis();
    }
    static long proximaA(long ahora, String hhmm) { long t = hoyA(ahora, hhmm); return t > ahora ? t : t + 86_400_000L; }
    static String dia(long t) { return new SimpleDateFormat("yyyy-MM-dd", ES).format(t); }
    static String hora(long t) { return new SimpleDateFormat("h:mm a", ES).format(t).replace("a. m.", "a.m.").replace("p. m.", "p.m."); }
    static boolean mismoDia(long a, long b) { return dia(a).equals(dia(b)); }

    /** ¿t cae en las horas de silencio? (ej. 22:30 a 07:00) */
    static boolean enSilencio(JSONObject aj, long t) {
        int[] i = hm(aj.optString("silIni", "22:30")), f = hm(aj.optString("silFin", "07:00"));
        Calendar k = Calendar.getInstance(); k.setTimeInMillis(t);
        int m = k.get(Calendar.HOUR_OF_DAY) * 60 + k.get(Calendar.MINUTE), mi = i[0] * 60 + i[1], mf = f[0] * 60 + f[1];
        if (mi == mf) return false;
        return mi < mf ? (m >= mi && m < mf) : (m >= mi || m < mf);
    }
    static long finSilencio(JSONObject aj, long t) { return proximaA(t, aj.optString("silFin", "07:00")); }

    static long intervalo(JSONObject t) {
        String s = t.optString("ins", t.optBoolean("imp") ? "fuerte" : "normal");
        if ("suave".equals(s)) return 60 * MIN;
        if ("fuerte".equals(s)) return 5 * MIN;
        return 20 * MIN;
    }

    /** próxima repetición después de "ahora" */
    static long siguiente(long cuando, String rep, long ahora) {
        Calendar k = Calendar.getInstance(); k.setTimeInMillis(cuando);
        int guarda = 0;
        do {
            if ("dia".equals(rep)) k.add(Calendar.DAY_OF_MONTH, 1);
            else if ("lab".equals(rep)) { do k.add(Calendar.DAY_OF_MONTH, 1); while (k.get(Calendar.DAY_OF_WEEK) == Calendar.SATURDAY || k.get(Calendar.DAY_OF_WEEK) == Calendar.SUNDAY); }
            else if ("sem".equals(rep)) k.add(Calendar.DAY_OF_MONTH, 7);
            else if ("mes".equals(rep)) k.add(Calendar.MONTH, 1);
            else if ("ano".equals(rep)) k.add(Calendar.YEAR, 1);
            else return 0;
        } while (k.getTimeInMillis() <= ahora && ++guarda < 5000);
        return k.getTimeInMillis();
    }

    static boolean pendiente(JSONObject t) { return t != null && t.optLong("hecha") == 0; }
    static long avisoDe(JSONObject t) { long s = t.optLong("sig"); return s > 0 ? s : t.optLong("cuando"); }

    static List<JSONObject> pendientes(JSONObject d) {
        List<JSONObject> l = new ArrayList<>();
        JSONArray a = d.optJSONArray("tareas");
        for (int i = 0; a != null && i < a.length(); i++) { JSONObject t = a.optJSONObject(i); if (pendiente(t)) l.add(t); }
        Collections.sort(l, new Comparator<JSONObject>() {
            public int compare(JSONObject x, JSONObject y) {
                long a1 = x.optLong("cuando"), b1 = y.optLong("cuando");
                if (a1 == 0 && b1 == 0) return Long.compare(x.optLong("creada"), y.optLong("creada"));
                if (a1 == 0) return 1; if (b1 == 0) return -1;
                return Long.compare(a1, b1);
            }
        });
        return l;
    }

    // ---------- intents ----------
    static PendingIntent abrir(Context c, String que, int req) {
        Intent i = new Intent(c, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (que != null) i.putExtra("abrir", que);
        return PendingIntent.getActivity(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    static PendingIntent accionPI(Context c, String id, String tipo, int req) {
        Intent i = new Intent(c, Receptor.class).setAction("com.acuerdate.ACCION").putExtra("id", id).putExtra("tipo", tipo);
        return PendingIntent.getBroadcast(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    static int nid(String id) { return 1000 + ((id.hashCode() & 0x7fffffff) % 900000); }

    // ---------- cuando suena la alarma ----------
    /** alarma y botones nunca leen/guardan a la vez (antes uno pisaba al otro y "posponer" no se quedaba) */
    public static void alarma(Context c) {
        Pasos.leerAhora(c);
        synchronized (Datos.class) { alarma0(c); }
    }
    private static void alarma0(Context c) {
        long ahora = System.currentTimeMillis();
        JSONObject d = Datos.leer(c), aj = d.optJSONObject("aj");
        boolean cambio = false;
        // ¿lo estás usando? (pantalla encendida y desbloqueada) → la isla arriba a la izquierda, sin sacarte de la app
        android.os.PowerManager pm = c.getSystemService(android.os.PowerManager.class);
        android.app.KeyguardManager km = c.getSystemService(android.app.KeyguardManager.class);
        boolean enUso = pm != null && pm.isInteractive() && km != null && !km.isKeyguardLocked();
        boolean burbuja = enUso && (aj == null || aj.optBoolean("pantalla", true)) && Isla.puede(c);
        JSONObject primero = null; int vencidas = 0; boolean fuerteB = false;
        List<String> avisadas = new ArrayList<>();
        try {
            for (JSONObject t : pendientes(d)) if (t.optLong("cuando") > 0 && t.optLong("cuando") <= ahora + 15_000) vencidas++;
            for (JSONObject t : pendientes(d)) {
                long cuando = t.optLong("cuando");
                if (cuando == 0 || cuando > ahora + 15_000) continue;
                long toca = avisoDe(t);
                if (toca > ahora + 15_000) continue;
                int n = t.optInt("avisos");
                // en horas de silencio solo suena el primer aviso de lo importante; lo demás espera a la mañana
                boolean silencio = enSilencio(aj, ahora);
                if (!silencio || (n == 0 && t.optBoolean("imp"))) {
                    avisar(c, t, ahora, aj, burbuja, enUso); t.put("avisos", n + 1); avisadas.add(t.optString("id"));
                    if (primero == null) primero = t;
                    fuerteB |= t.optBoolean("imp") || n >= 3;
                }
                long sig = ahora + intervalo(t);
                if (enSilencio(aj, sig)) sig = finSilencio(aj, sig);
                t.put("sig", sig);
                cambio = true;
            }
            if (aj.optBoolean("resumen", true)) {
                String hoy = dia(ahora);
                long m = hoyA(ahora, aj.optString("manana")), no = hoyA(ahora, aj.optString("noche"));
                if (ahora >= m - 15_000 && ahora - m < 3 * 3600_000L && !hoy.equals(aj.optString("resM"))) {
                    resumenManana(c, d, ahora); aj.put("resM", hoy); cambio = true;
                }
                if (ahora >= no - 15_000 && ahora - no < 3 * 3600_000L && !hoy.equals(aj.optString("resN"))) {
                    resumenNoche(c, d, ahora); aj.put("resN", hoy); cambio = true;
                }
            }
        } catch (Exception ignored) { }
        if (cambio) Datos.guardar(c, d);
        // suena y vibra ya; la isla abre con lo que acaba de sonar (primero) y cuenta solo lo de esta tanda o de las últimas 24 h
        if (burbuja && primero != null) Isla.mostrar(c, fuerteB, primero.optString("id"), avisadas);
        reprogramar(c);
    }

    static void avisar(Context c, JSONObject t, long ahora, JSONObject aj, boolean burbuja, boolean enUso) {
        avisar(c, t, ahora, aj, burbuja, enUso, null);
    }

    /** canal: null = el de siempre (callado con la isla, importante o normal) */
    static void avisar(Context c, JSONObject t, long ahora, JSONObject aj, boolean burbuja, boolean enUso, String canal) {
        String id = t.optString("id");
        int n = t.optInt("avisos");
        boolean fuerte = t.optBoolean("imp") || n >= 3;   // si lo ignoras 3 veces, sube de tono
        long cuando = t.optLong("cuando");
        String txt;
        long tarde = (ahora - cuando) / MIN;
        boolean enCurso = t.has("empezo");
        if (enCurso) txt = "¿Cómo vas? Empezaste a las " + hora(t.optLong("empezo")) + " · " + hace((ahora - t.optLong("empezo")) / MIN);
        else if (tarde < 2) txt = "Es ahora";
        else txt = "Era para las " + hora(cuando) + (mismoDia(cuando, ahora) ? "" : " del " + new SimpleDateFormat("d 'de' MMM", ES).format(cuando)) + " · " + hace(tarde);
        if (n > 0) txt += " · aviso " + (n + 1);
        String nota = t.optString("n").trim();
        Notification.Builder b = new Notification.Builder(c, canal != null ? canal : burbuja ? CANAL_CALLADO : fuerte ? CANAL_IMP : CANAL_AVISO)
                .setGroup("recordatorios")
                .setSmallIcon(R.drawable.ic_aviso)
                .setColor(0xFFE5483D)
                .setContentTitle(enCurso ? "¿Cómo vas con " + t.optString("t") + "?" : t.optString("t"))
                .setContentText(txt)
                .setStyle(new Notification.BigTextStyle().bigText(nota.isEmpty() ? txt : txt + "\n" + nota))
                .setCategory(Notification.CATEGORY_REMINDER)
                .setWhen(cuando).setShowWhen(true)
                .setContentIntent(abrir(c, id, nid(id)))
                .setAutoCancel(false)
                .addAction(new Notification.Action.Builder(null, enCurso ? "✓ Terminé" : "✓ Hecho", accionPI(c, id, "hecho", nid(id) + 1)).build())
                .addAction(new Notification.Action.Builder(null, enCurso ? "Sigo en eso" : "Ya lo estoy haciendo", accionPI(c, id, "haciendo", nid(id) + 5)).build())
                .addAction(new Notification.Action.Builder(null, "En 15 min", accionPI(c, id, "p15", nid(id) + 2)).build());
        // que salte en la pantalla: con el celular bloqueado (pantalla completa) y encima de lo que estés usando
        // con el celular bloqueado: pantalla completa (10 s, sin poder tocar opciones por accidente); en uso: solo la isla
        Intent pi = null;
        if (!burbuja && (aj == null || aj.optBoolean("pantalla", true))) {
            pi = new Intent(c, Pantalla.class).putExtra("id", id).putExtra("bloq", !enUso).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            b.setFullScreenIntent(PendingIntent.getActivity(c, nid(id) + 4, pi, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE), true);
        }
        c.getSystemService(NotificationManager.class).notify(nid(id), b.build());
        if (pi != null && !enUso && Settings.canDrawOverlays(c)) try { c.startActivity(pi); } catch (Exception ignored) { }
    }

    /**
     * la isla no pudo mostrarse (WebView lento o caído). Solo la tarea que sonó (nunca otra), solo si sonó hace ≤ 5 s,
     * y en un canal alto pero callado: sale arriba sin volver a sonar ni vibrar. Si pasó más, no hace nada: la
     * notificación callada ya está en la barra.
     */
    static void respaldoIsla(Context c, String id, long msDesdeQueSono) {
        if (id == null || id.isEmpty() || msDesdeQueSono > 5000) return;
        synchronized (Datos.class) {
            long ahora = System.currentTimeMillis();
            JSONObject d = Datos.leer(c), t = Datos.buscar(d, id);
            if (t == null || !pendiente(t) || t.optLong("cuando") > ahora + 15_000) return;
            try {
                JSONObject aj = new JSONObject(d.optJSONObject("aj").toString());
                aj.put("pantalla", false);                       // sin full-screen intent: estás usando el celular
                avisar(c, t, ahora, aj, false, true, CANAL_RESPALDO);
            } catch (Exception ignored) { }
        }
    }

    static String hace(long min) {
        if (min < 60) return "hace " + min + " min";
        long h = min / 60;
        if (h < 24) return "hace " + h + (h == 1 ? " hora" : " horas");
        long d = h / 24;
        return "hace " + d + (d == 1 ? " día" : " días");
    }

    static void resumenManana(Context c, JSONObject d, long ahora) {
        int atr = 0, hoy = 0, sin = 0; StringBuilder sb = new StringBuilder();
        for (JSONObject t : pendientes(d)) {
            long w = t.optLong("cuando");
            if (w == 0) { sin++; continue; }
            if (w < ahora && !mismoDia(w, ahora)) { atr++; if (sb.length() < 400) sb.append("• ").append(t.optString("t")).append(" (atrasado)\n"); }
            else if (mismoDia(w, ahora)) { hoy++; if (sb.length() < 400) sb.append("• ").append(hora(w)).append("  ").append(t.optString("t")).append("\n"); }
        }
        String titulo;
        if (atr + hoy == 0) titulo = sin > 0 ? "Hoy no tienes nada con hora. Tienes " + sin + " sin hora" : "Hoy no tienes nada pendiente";
        else titulo = "Hoy tienes " + (hoy + atr) + (hoy + atr == 1 ? " cosa" : " cosas") + (atr > 0 ? " (" + atr + " atrasada" + (atr > 1 ? "s" : "") + ")" : "");
        if (sin > 0 && atr + hoy > 0) sb.append("Y ").append(sin).append(" sin hora: dales una hora en la app");
        publicarResumen(c, titulo, sb.length() > 0 ? sb.toString().trim() : "Toca para ver o anotar algo");
    }

    static void resumenNoche(Context c, JSONObject d, long ahora) {
        int man = 0, atr = 0; StringBuilder sb = new StringBuilder();
        long manana = ahora + 86_400_000L;
        for (JSONObject t : pendientes(d)) {
            long w = t.optLong("cuando");
            if (w > 0 && w < ahora) atr++;
            if (w > 0 && mismoDia(w, manana)) { man++; if (sb.length() < 400) sb.append("• ").append(hora(w)).append("  ").append(t.optString("t")).append("\n"); }
        }
        String titulo = atr > 0 ? "Te quedan " + atr + " sin hacer de hoy. ¿Las pasas a mañana?"
                : "Repaso de la noche: ¿algo que no hayas anotado?";
        String cuerpo = (man > 0 ? "Mañana: \n" + sb : "Mañana no tienes nada anotado.\n") + "Vacía tu mente: anota lo que tengas pendiente.";
        publicarResumen(c, titulo, cuerpo.trim());
    }

    static void publicarResumen(Context c, String titulo, String cuerpo) {
        Notification.Builder b = new Notification.Builder(c, CANAL_RES)
                .setSmallIcon(R.drawable.ic_aviso).setColor(0xFF2A2F6B)
                .setContentTitle(titulo).setContentText(cuerpo.split("\n")[0])
                .setStyle(new Notification.BigTextStyle().bigText(cuerpo))
                .setContentIntent(abrir(c, "hoy", 11)).setAutoCancel(true)
                .addAction(new Notification.Action.Builder(null, "Anotar algo", abrir(c, "nuevo", 12)).build());
        c.getSystemService(NotificationManager.class).notify(ID_RES, b.build());
    }

    // ---------- botones de los avisos ----------
    public static int accion(Context c, String id, String tipo) { synchronized (Datos.class) { return accion0(c, id, tipo); } }
    private static int accion0(Context c, String id, String tipo) {
        long ahora = System.currentTimeMillis();
        JSONObject d = Datos.leer(c), t = Datos.buscar(d, id);
        if (t == null) return 0;
        int gano = 0;
        try {
            if ("haciendo".equals(tipo)) {
                // "Ya lo estoy haciendo": guarda cuándo empezó y la hora original, y en 1 hora pregunta cómo va
                if (!t.has("empezo")) { t.put("empezo", ahora); t.put("orig", t.optLong("cuando")); }
                t.put("cuando", ahora + 60 * MIN);
                t.put("sig", 0); t.put("avisos", 0);
                Datos.guardar(c, d);
                c.getSystemService(NotificationManager.class).cancel(nid(id));
                reprogramar(c);
                return 0;
            }
            if ("nohare".equals(tipo)) {
                // "Ya no lo haré": sin puntos. Si se repite, salta solo esta vez; si no, sale de pendientes.
                if (t.has("orig")) t.put("cuando", t.optLong("orig"));
                t.remove("empezo"); t.remove("orig");
                String rep = t.optString("rep");
                long sig = rep.isEmpty() || t.optLong("cuando") == 0 ? 0 : siguiente(t.optLong("cuando"), rep, ahora);
                if (sig > 0) t.put("cuando", sig); else { t.put("hecha", ahora); t.put("nohare", 1); }
                t.put("pos", 0); t.put("sig", 0); t.put("avisos", 0);
                Datos.guardar(c, d);
                c.getSystemService(NotificationManager.class).cancel(nid(id));
                reprogramar(c);
                return 0;
            }
            if ("hecho".equals(tipo)) {
                if (t.optLong("hecha") != 0) return 0;
                gano = premiar(d, t, ahora);
                if (t.has("orig")) t.put("cuando", t.optLong("orig"));   // la próxima repetición sale de la hora original
                t.remove("empezo"); t.remove("orig");
                String rep = t.optString("rep");
                long sig = rep.isEmpty() || t.optLong("cuando") == 0 ? 0 : siguiente(t.optLong("cuando"), rep, ahora);
                if (sig > 0) { t.put("cuando", sig); t.put("ultimaVez", ahora); }
                else t.put("hecha", ahora);
                t.put("pos", 0);
            } else {
                if (tipo.startsWith("p")) t.put("cuando", ahora + Integer.parseInt(tipo.substring(1)) * MIN);
                else if ("noche".equals(tipo)) t.put("cuando", proximaA(ahora, "20:00"));
                else if ("manana".equals(tipo)) t.put("cuando", hoyA(ahora + 86_400_000L, "09:00"));
                t.put("pos", t.optInt("pos") + 1);   // pospuesto: pierde el bono de puntualidad
            }
            t.put("sig", 0); t.put("avisos", 0);
        } catch (Exception ignored) { }
        Datos.guardar(c, d);
        c.getSystemService(NotificationManager.class).cancel(nid(id));
        reprogramar(c);
        return gano;
    }

    // ---------- puntos, racha y estadísticas para los logros ----------
    static JSONObject pr(JSONObject d) {
        JSONObject p = d.optJSONObject("pr");
        if (p == null) { p = new JSONObject(); try { d.put("pr", p); } catch (Exception ignored) { } }
        return p;
    }
    static void suma(JSONObject o, String k, int n) throws Exception { o.put(k, o.optInt(k) + n); }

    /** 10 por hacerlo, +10 si fue a tiempo y sin posponer, +5 si era importante, +1 por cada día de racha (hasta 10) */
    static int premiar(JSONObject d, JSONObject t, long ahora) throws Exception {
        JSONObject p = pr(d);
        long cuando = t.has("orig") ? t.optLong("orig") : t.optLong("cuando");
        long momento = t.has("empezo") ? t.optLong("empezo") : ahora;   // si dijo "ya lo estoy haciendo", cuenta cuándo empezó
        boolean sinPosponer = t.optInt("pos") == 0;
        boolean aTiempo = cuando > 0 && momento <= cuando + 15 * MIN && sinPosponer;
        boolean primero = cuando > 0 && t.optInt("avisos") <= 1 && sinPosponer;
        boolean imp = t.optBoolean("imp");
        Calendar k = Calendar.getInstance(); k.setTimeInMillis(ahora);
        boolean temprano = k.get(Calendar.HOUR_OF_DAY) < 9;
        String hoy = dia(ahora), ayer = dia(ahora - 86_400_000L), ult = p.optString("ultDia");
        int racha = p.optInt("racha");
        if (!hoy.equals(ult)) racha = ayer.equals(ult) ? racha + 1 : 1;
        int g = 10 + (aTiempo ? 10 : 0) + (imp ? 5 : 0) + Math.min(racha, 10);
        p.put("racha", racha); p.put("mejor", Math.max(racha, p.optInt("mejor"))); p.put("ultDia", hoy);
        suma(p, "pts", g); suma(p, "hechas", 1);
        if (aTiempo) suma(p, "aTiempo", 1);
        if (primero) suma(p, "alPrimero", 1);
        if (imp) suma(p, "imp", 1);
        if (temprano) suma(p, "temprano", 1);
        p.put("ult", new JSONObject().put("id", t.optString("id")).put("g", g).put("aT", aTiempo).put("pr", primero).put("imp", imp).put("tem", temprano));
        return g;
    }

    /** "Deshacer" después de marcar hecho: devuelve los puntos */
    static void quitarPremio(JSONObject d, String id) {
        JSONObject p = pr(d), u = p.optJSONObject("ult");
        if (u == null || !id.equals(u.optString("id"))) return;
        try {
            suma(p, "pts", -u.optInt("g")); suma(p, "hechas", -1);
            if (u.optBoolean("aT")) suma(p, "aTiempo", -1);
            if (u.optBoolean("pr")) suma(p, "alPrimero", -1);
            if (u.optBoolean("imp")) suma(p, "imp", -1);
            if (u.optBoolean("tem")) suma(p, "temprano", -1);
            p.remove("ult");
        } catch (Exception ignored) { }
    }

    // ---------- programar la próxima alarma ----------
    public static void reprogramar(Context c) {
        long ahora = System.currentTimeMillis();
        JSONObject d = Datos.leer(c), aj = d.optJSONObject("aj");
        long prox = Long.MAX_VALUE, otra = Long.MAX_VALUE;   // prox: recordatorios; otra: resúmenes y pasos
        boolean hayVencidas = false;
        for (JSONObject t : pendientes(d)) if (t.optLong("cuando") > 0 && t.optLong("cuando") <= ahora + 15_000) hayVencidas = true;
        Isla.refrescar(c, hayVencidas);   // la isla se entera; si ya no queda nada, se despide sola
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        for (JSONObject t : pendientes(d)) {
            if (t.optLong("cuando") == 0) continue;
            prox = Math.min(prox, Math.max(avisoDe(t), ahora + 1000));
        }
        // quitar avisos de cosas que ya se hicieron o se borraron
        try {
            JSONArray a = d.optJSONArray("tareas");
            java.util.HashSet<Integer> vivos = new java.util.HashSet<>();
            for (JSONObject t : pendientes(d)) vivos.add(nid(t.optString("id")));
            for (android.service.notification.StatusBarNotification s : nm.getActiveNotifications())
                if (s.getId() >= 1000 && !vivos.contains(s.getId())) nm.cancel(s.getId());
        } catch (Exception ignored) { }
        if (aj.optBoolean("resumen", true)) {
            otra = Math.min(otra, proximaA(ahora, aj.optString("manana")));
            otra = Math.min(otra, proximaA(ahora, aj.optString("noche")));
        }
        if (Pasos.hayPermiso(c) && Pasos.haySensor(c)) otra = Math.min(otra, proximaA(ahora, "23:58"));   // cerrar los pasos del día
        AlarmManager am = c.getSystemService(AlarmManager.class);
        boolean exactas = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
        // Recordatorios: alarma tipo despertador. Es la única que todas las marcas (Xiaomi, Samsung, Oppo...)
        // respetan aunque la app esté cerrada y el celular en reposo profundo.
        PendingIntent pi = PendingIntent.getBroadcast(c, 1, new Intent(c, Receptor.class).setAction("com.acuerdate.ALARMA"), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        am.cancel(pi);
        if (prox != Long.MAX_VALUE) {
            try {
                if (exactas) am.setAlarmClock(new AlarmManager.AlarmClockInfo(prox, abrir(c, "hoy", 32)), pi);
                else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, prox, pi);
            } catch (Exception e) { am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, prox, pi); }
        }
        // resúmenes de la mañana/noche y cierre de pasos: alarma exacta normal (no hace falta el ícono de despertador)
        PendingIntent pi2 = PendingIntent.getBroadcast(c, 2, new Intent(c, Receptor.class).setAction("com.acuerdate.ALARMA"), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        am.cancel(pi2);
        if (otra != Long.MAX_VALUE) {
            try { if (exactas) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, otra, pi2); else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, otra, pi2); }
            catch (Exception ignored) { }
        }
        Vigia.asegurar(c);
        fija(c, d, ahora);
        Widget.actualizar(c);
    }

    // ---------- la notificación fija (silenciosa, siempre a la vista) ----------
    static void fija(Context c, JSONObject d, long ahora) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        List<JSONObject> p = pendientes(d);
        if (!d.optJSONObject("aj").optBoolean("fija", true) || p.isEmpty()) { nm.cancel(ID_FIJA); return; }
        String[] r = resumenCorto(p, ahora);
        Notification.Builder b = new Notification.Builder(c, CANAL_FIJA)
                .setSmallIcon(R.drawable.ic_aviso).setColor(0xFF2A2F6B)
                .setContentTitle(r[0]).setContentText(r[1])
                .setStyle(new Notification.BigTextStyle().bigText(r[2]))
                .setOngoing(true).setShowWhen(false).setOnlyAlertOnce(true)
                .setCategory(Notification.CATEGORY_STATUS)
                .setContentIntent(abrir(c, "hoy", 21))
                .addAction(new Notification.Action.Builder(null, "Anotar algo", abrir(c, "nuevo", 22)).build());
        nm.notify(ID_FIJA, b.build());
    }

    /** [título, una línea, lista] — lo usan la notificación fija y el widget */
    static String[] resumenCorto(List<JSONObject> p, long ahora) {
        int atr = 0, hoy = 0, sin = 0;
        JSONObject sigt = null;
        StringBuilder sb = new StringBuilder();
        for (JSONObject t : p) {
            long w = t.optLong("cuando");
            if (w == 0) sin++;
            else if (w <= ahora) atr++;
            else if (mismoDia(w, ahora)) hoy++;
            if (w > ahora && sigt == null) sigt = t;
        }
        int n = 0;
        for (JSONObject t : p) {
            if (n++ >= 5) break;
            long w = t.optLong("cuando");
            sb.append(w == 0 ? "○ " : w <= ahora ? "● " : "◦ ").append(t.optString("t"));
            if (w > 0) sb.append("  ").append(w <= ahora ? "atrasado" : mismoDia(w, ahora) ? hora(w) : new SimpleDateFormat("EEE d, h:mm a", ES).format(w));
            sb.append("\n");
        }
        if (p.size() > 5) sb.append("y ").append(p.size() - 5).append(" más");
        String titulo;
        if (atr > 0) titulo = atr + (atr == 1 ? " atrasada" : " atrasadas") + (hoy > 0 ? " y " + hoy + " para hoy" : "");
        else if (hoy > 0) titulo = hoy + (hoy == 1 ? " cosa para hoy" : " cosas para hoy");
        else titulo = p.size() + (p.size() == 1 ? " pendiente" : " pendientes");
        String linea = sigt != null ? "Sigue: " + sigt.optString("t") + ", " + (mismoDia(sigt.optLong("cuando"), ahora) ? hora(sigt.optLong("cuando")) : new SimpleDateFormat("EEE d", ES).format(sigt.optLong("cuando")))
                : (sin > 0 ? sin + " sin hora: dales una hora" : "Toca para ver");
        return new String[]{titulo, linea, sb.toString().trim()};
    }

    /** prueba con la app cerrada: suena en 1 minuto con la misma alarma tipo despertador */
    public static void pruebaCerrada(Context c) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        PendingIntent pi = PendingIntent.getBroadcast(c, 3, new Intent(c, Receptor.class).setAction("com.acuerdate.PRUEBA"), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        long t = System.currentTimeMillis() + 60_000;
        try { am.setAlarmClock(new AlarmManager.AlarmClockInfo(t, abrir(c, "hoy", 33)), pi); }
        catch (Exception e) { am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, pi); }
    }
    static void pruebaSuena(Context c) {
        JSONObject aj = Datos.leer(c).optJSONObject("aj");
        Notification.Builder b = new Notification.Builder(c, CANAL_IMP)
                .setSmallIcon(R.drawable.ic_aviso).setColor(0xFFE5483D)
                .setContentTitle("¡Funciona con la app cerrada!")
                .setContentText("Así te van a llegar los recordatorios aunque no abras la app.")
                .setCategory(Notification.CATEGORY_REMINDER).setAutoCancel(true)
                .setContentIntent(abrir(c, "hoy", 34));
        Intent pi = null;
        if (aj == null || aj.optBoolean("pantalla", true)) {
            pi = new Intent(c, Pantalla.class).putExtra("id", "__prueba").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            b.setFullScreenIntent(PendingIntent.getActivity(c, 35, pi, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE), true);
        }
        c.getSystemService(NotificationManager.class).notify(999, b.build());
        if (pi != null && Settings.canDrawOverlays(c)) try { c.startActivity(pi); } catch (Exception ignored) { }
    }

    public static void prueba(Context c) {
        Notification.Builder b = new Notification.Builder(c, CANAL_AVISO)
                .setSmallIcon(R.drawable.ic_aviso).setColor(0xFFE5483D)
                .setContentTitle("Así te voy a avisar")
                .setContentText("Si no tocas Hecho, te vuelvo a avisar hasta que lo hagas.")
                .setCategory(Notification.CATEGORY_REMINDER).setAutoCancel(true)
                .setContentIntent(abrir(c, "hoy", 31));
        c.getSystemService(NotificationManager.class).notify(ID_RES + 5, b.build());
    }
}
