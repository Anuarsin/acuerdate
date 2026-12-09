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
}
