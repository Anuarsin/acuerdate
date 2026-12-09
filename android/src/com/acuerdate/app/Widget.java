package com.acuerdate.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONObject;
import java.util.List;

/** Widget de la pantalla de inicio: lo pendiente siempre a la vista y un botón para anotar. */
public class Widget extends AppWidgetProvider {
    private static final int[] FILAS = {R.id.w1, R.id.w2, R.id.w3, R.id.w4};

    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { actualizar(c); }

    public static void actualizar(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, Widget.class));
        if (ids == null || ids.length == 0) return;
        long ahora = System.currentTimeMillis();
        List<JSONObject> p = Motor.pendientes(Datos.leer(c));
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        if (p.isEmpty()) {
            v.setTextViewText(R.id.wTitulo, "Todo al día");
            v.setTextViewText(R.id.wSub, "Anota lo que tengas en la cabeza");
        } else {
            String[] r = Motor.resumenCorto(p, ahora);
            v.setTextViewText(R.id.wTitulo, r[0]);
            v.setTextViewText(R.id.wSub, r[1]);
        }
        for (int i = 0; i < FILAS.length; i++) {
            if (i < p.size()) {
                JSONObject t = p.get(i); long w = t.optLong("cuando");
                String cuando = w == 0 ? "" : w <= ahora ? "  · atrasado" : Motor.mismoDia(w, ahora) ? "  · " + Motor.hora(w)
                        : "  · " + new java.text.SimpleDateFormat("EEE d", Motor.ES).format(w);
                v.setTextViewText(FILAS[i], (w > 0 && w <= ahora ? "● " : "○ ") + t.optString("t") + cuando);
                v.setTextColor(FILAS[i], w > 0 && w <= ahora ? 0xFFE5483D : 0xFF1F2350);
                v.setViewVisibility(FILAS[i], View.VISIBLE);
            } else v.setViewVisibility(FILAS[i], View.GONE);
        }
        v.setOnClickPendingIntent(R.id.wRaiz, Motor.abrir(c, "hoy", 41));
        v.setOnClickPendingIntent(R.id.wMas, Motor.abrir(c, "nuevo", 42));
        m.updateAppWidget(ids, v);
    }
}
