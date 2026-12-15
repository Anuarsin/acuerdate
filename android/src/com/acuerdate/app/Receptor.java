package com.acuerdate.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Recibe: la alarma, los botones de los avisos (Hecho / Posponer) y el reinicio del celular. */
public class Receptor extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        final PendingResult pr = goAsync();
        final Context ctx = c.getApplicationContext();
        final String a = i.getAction() == null ? "" : i.getAction();
        final String id = i.getStringExtra("id"), tipo = i.getStringExtra("tipo");
        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)) reabrir(ctx);
        new Thread(new Runnable() { public void run() {
            try {
                Motor.canales(ctx);
                if ("com.acuerdate.ACCION".equals(a) && id != null) Motor.accion(ctx, id, tipo);
                else if ("com.acuerdate.ALARMA".equals(a)) Motor.alarma(ctx);
                else if ("com.acuerdate.PRUEBA".equals(a)) Motor.pruebaSuena(ctx);
                else Motor.alarma(ctx);   // reinicio, cambio de hora, app actualizada
            } finally { pr.finish(); }
        }}).start();
    }

    /** Si la actualización la pidió la persona desde la app (hace menos de 10 min), la vuelve a abrir sola. */
    static void reabrir(Context c) {
        android.content.SharedPreferences p = Nube.prefs(c);
        long t = p.getLong("reabrir", 0);
        if (t == 0 || System.currentTimeMillis() - t > 600000) return;
        p.edit().remove("reabrir").commit();
        try { c.startActivity(new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP)); } catch (Exception ignored) { }
    }
}
