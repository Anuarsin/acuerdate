package com.acuerdate.app;

import android.Manifest;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import org.json.JSONObject;
import java.util.Iterator;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/** Pasos con el sensor del celular (cuenta aunque la app esté cerrada: el chip los guarda desde que se encendió).
 *  Cada vez que leemos, la diferencia con la lectura anterior se suma al día de hoy.
 *  Se lee al abrir la app, en cada alarma y a las 11:58 p.m. para cerrar bien el día. */
public final class Pasos {
    private static final String PREFS = "pasos";

    public static boolean hayPermiso(Context c) {
        return Build.VERSION.SDK_INT < 29 || c.checkSelfPermission(Manifest.permission.ACTIVITY_RECOGNITION) == PackageManager.PERMISSION_GRANTED;
    }
    public static boolean haySensor(Context c) {
        SensorManager sm = c.getSystemService(SensorManager.class);
        return sm != null && sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) != null;
    }

    /** guarda una lectura del contador (pasos desde que se encendió el celular) */
    public static synchronized void registrar(Context c, float valor) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        try {
            JSONObject dias = new JSONObject(p.getString("dias", "{}"));
            float ult = p.getFloat("ult", -1);
            String hoy = Motor.dia(System.currentTimeMillis());
            if (ult >= 0) {
                float delta = valor - ult;
                if (delta < 0) delta = valor;          // el celular se reinició
                if (delta > 0 && delta < 60000) dias.put(hoy, dias.optInt(hoy) + Math.round(delta));
            } else if (!dias.has(hoy)) dias.put(hoy, 0);
            // guardar solo ~13 meses
            if (dias.length() > 400) {
                String min = Motor.dia(System.currentTimeMillis() - 400L * 86_400_000L);
                for (Iterator<String> it = dias.keys(); it.hasNext(); ) if (it.next().compareTo(min) < 0) it.remove();
            }
            p.edit().putFloat("ult", valor).putString("dias", dias.toString()).apply();
        } catch (Exception ignored) { }
    }

    /** lee el sensor una vez y espera como máximo 3 segundos (para las alarmas) */
    public static void leerAhora(final Context c) {
        if (!hayPermiso(c) || !haySensor(c)) return;
        final SensorManager sm = c.getSystemService(SensorManager.class);
        final CountDownLatch listo = new CountDownLatch(1);
        HandlerThread hilo = new HandlerThread("pasos"); hilo.start();
        SensorEventListener l = new SensorEventListener() {
            public void onSensorChanged(SensorEvent e) { if (listo.getCount() > 0) { registrar(c, e.values[0]); listo.countDown(); } }
            public void onAccuracyChanged(Sensor s, int a) { }
        };
        try {
            sm.registerListener(l, sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER), SensorManager.SENSOR_DELAY_NORMAL, new Handler(hilo.getLooper()));
            listo.await(3, TimeUnit.SECONDS);
        } catch (Exception ignored) { }
        finally { sm.unregisterListener(l); hilo.quitSafely(); }
    }

    public static String json(Context c) {
        JSONObject o = new JSONObject();
        try {
            SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            o.put("perm", hayPermiso(c)); o.put("sensor", haySensor(c));
            o.put("dias", new JSONObject(p.getString("dias", "{}")));
        } catch (Exception ignored) { }
        return o.toString();
    }
}
