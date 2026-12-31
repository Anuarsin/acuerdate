package com.acuerdate.app;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;

/**
 * Vigilante de respaldo: Android lo despierta cada ~15 minutos aunque la app esté cerrada.
 * Si una alarma se perdió (algunos celulares las borran para ahorrar batería), lanza los avisos atrasados
 * y vuelve a programar la próxima. Sobrevive a reinicios. También mira si te respondieron en las reseñas.
 */
public class Vigia extends JobService {
    static final int ID = 7;

    static void asegurar(Context c) {
        try {
            JobScheduler js = c.getSystemService(JobScheduler.class);
            if (js.getPendingJob(ID) != null) return;
            js.schedule(new JobInfo.Builder(ID, new ComponentName(c, Vigia.class))
                .setPeriodic(15 * 60_000L).setPersisted(true).build());
        } catch (Exception ignored) { }
    }

    @Override public boolean onStartJob(final JobParameters p) {
        final Context c = getApplicationContext();
        new Thread(new Runnable() { public void run() {
            try { Motor.canales(c); Motor.alarma(c); } catch (Exception ignored) { }
            Respuestas.mirar(c, null);
            jobFinished(p, false);
        } }).start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters p) { return true; }
}
