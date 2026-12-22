package kr.yeongjong.bus;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.widget.RemoteViews;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

/**
 * 운행 안내 서비스(안드로이드 앱 전용).
 * - 화면이 꺼지거나 다른 앱을 쓰는 동안 웹 화면 대신 출발·기점·도착 알림음을 낸다(앱 화면이 보일 땐 웹이 내므로 조용).
 * - 잠금 화면 알림에 다음 포인트 시간(다음 출발 등)과 남은 시간을 보여 준다.
 * - 위치(GPS)는 전혀 쓰지 않는다.
 */
public class AlarmService extends Service {
    private static final class Ev { long at; String sound; }

    private final Handler h = new Handler(Looper.getMainLooper());
    private PowerManager.WakeLock wl;
    private List<Ev> evs = new ArrayList<>();
    private int pos = 0;
    private long lastSync = 0;
    private boolean started = false;
    static volatile AlarmService inst;

    /** 메인 화면에서 새 카운트 글자를 받으면 잠금 화면 알림도 바로 맞춘다 */
    static void pingRefresh() {
        final AlarmService s = inst;
        if (s != null) s.h.post(s::refreshNotification);
    }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        inst = this;
        Notification n = buildNotification(null);
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(Notifier.ID_RUN, n, android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            else startForeground(Notifier.ID_RUN, n);
        } catch (Exception e) { stopSelf(); return START_NOT_STICKY; }
        if (!started) {
            started = true;
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "yjbus:run");
        }
        h.removeCallbacksAndMessages(null);
        new Thread(() -> {
            Sync.runAll(getApplicationContext());
            h.post(this::rebuild);
        }).start();
        return START_NOT_STICKY;
    }

    private void add(List<Ev> l, long at, String sound) { Ev e = new Ev(); e.at = at; e.sound = sound; l.add(e); }

    private void rebuild() {
        List<Ev> l = new ArrayList<>();
        long now = System.currentTimeMillis();
        for (TripPlan.Trip t : TripPlan.upcoming(this, false)) {
            int f = t.first(), e = t.last(), m = t.mid();
            long dep = t.depAt(), end = t.endAt();
            add(l, dep - 600000L, "pre_10min_voice");
            add(l, dep - 60000L, "pre_start_voice");
            for (int s = 5; s >= 1; s--) add(l, dep - s * 1000L, "count_tick");
            add(l, dep, "depart_ding");
            if (m >= 0 && m != f && m != e) {
                long mid = t.dayStart + m * 60000L;
                for (int s = 3; s >= 1; s--) add(l, mid - s * 1000L, "count_tick");
                add(l, mid, "base_chime");
                for (int s = 1; s <= 3; s++) add(l, mid + s * 1000L, "count_tick");
            }
            if (e != f) {
                for (int s = 5; s >= 1; s--) add(l, end - s * 1000L, "count_tick");
                add(l, end, "arrive_chime");
            }
            add(l, end + 60000L, "post_end_voice");
            for (int k = 0; k < 3; k++) if (t.t[k] >= 0) add(l, t.dayStart + t.t[k] * 60000L + 1000L, null); // 알림 새로고침
        }
        Collections.sort(l, new Comparator<Ev>() { @Override public int compare(Ev a, Ev b) { return Long.compare(a.at, b.at); } });
        evs = l;
        pos = 0;
        while (pos < evs.size() && evs.get(pos).at < now - 3000) pos++;
        refreshNotification();
        loop();
    }

    private void loop() {
        long now = System.currentTimeMillis();
        // 15분마다 최신 자료 확인
        if (now - lastSync > 15 * 60000L) {
            lastSync = now;
            new Thread(() -> { Sync.runAll(getApplicationContext()); h.post(this::refreshNotification); }).start();
        }
        if (pos >= evs.size() || evs.get(pos).at - now > 90 * 60000L) { finish(); return; }
        Ev e = evs.get(pos);
        long wait = e.at - now;
        // 쉬는 동안엔 화면이 꺼져도 CPU를 깨워 둔다(최대 100분)
        try { if (wl != null && !wl.isHeld()) wl.acquire(100 * 60000L); } catch (Exception ignored) { }
        if (wait > 30000) { h.postDelayed(this::loop, 30000); return; }   // 30초마다 상태 확인
        h.postDelayed(() -> fire(), Math.max(wait, 0));
    }

    private void fire() {
        long now = System.currentTimeMillis();
        while (pos < evs.size() && evs.get(pos).at <= now + 200) {
            Ev e = evs.get(pos++);
            if (e.sound != null && now - e.at < 3000) play(e.sound);
        }
        refreshNotification();
        ShiftWidget.redraw(getApplicationContext());
        loop();
    }

    private void play(String name) {
        if (MainActivity.visible || !ShiftStore.sfxOn(this)) return;   // 화면이 켜져 있으면 웹이 소리를 냄
        try {
            int id = getResources().getIdentifier(name, "raw", getPackageName());
            if (id == 0) return;
            MediaPlayer mp = MediaPlayer.create(this, id);
            if (mp == null) return;
            mp.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            mp.setOnCompletionListener(MediaPlayer::release);
            mp.start();
        } catch (Exception ignored) { }
    }

    private void finish() {
        Alarms.scheduleAll(getApplicationContext());
        stopForeground(true);
        stopSelf();
    }

    private Notification buildNotification(TripPlan.Point next) {
        Notification.Builder b = Notifier.builder(this, Notifier.CH_RUN).setOngoing(true).setOnlyAlertOnce(true);
        if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        long cdTarget = ShiftStore.cdTarget(this);
        if (cdTarget > 0 && Build.VERSION.SDK_INT >= 24) {
            // 메인 화면의 카운트 상자를 그대로: 위에 상태 글자, 아래에 큰 카운트다운(시스템이 1초마다 알아서 줄임)
            RemoteViews rv = new RemoteViews(getPackageName(), R.layout.notif_countdown);
            String lab = ShiftStore.cdLabel(this);
            rv.setTextViewText(R.id.cd_label, lab.isEmpty() ? "남은 시간" : lab);
            long base = SystemClock.elapsedRealtime() + (cdTarget - System.currentTimeMillis());
            rv.setChronometer(R.id.cd_time, base, null, true);
            rv.setChronometerCountDown(R.id.cd_time, true);
            b.setStyle(new Notification.DecoratedCustomViewStyle()).setCustomContentView(rv).setContentTitle("영종운수");
            return b.build();
        }
        if (next == null) {
            b.setContentTitle("영종운수 운행 안내").setContentText("근무 정보를 확인하는 중…");
        } else {
            b.setContentTitle("다음 " + next.kind + " " + Dates.hm(next.at))
             .setContentText(next.place.isEmpty() ? "탭하면 앱이 열려요" : next.place);
            b.setWhen(next.at).setShowWhen(true).setUsesChronometer(true);
            if (Build.VERSION.SDK_INT >= 24) b.setChronometerCountDown(true);
            // 이어지는 포인트 시간들(잠금 화면에서 펼치면 보임)
            List<TripPlan.Point> pts = TripPlan.points(TripPlan.upcoming(this, false));
            Collections.sort(pts, new Comparator<TripPlan.Point>() { @Override public int compare(TripPlan.Point a, TripPlan.Point c) { return Long.compare(a.at, c.at); } });
            StringBuilder sb = new StringBuilder();
            int shown = 0;
            for (TripPlan.Point p : pts) {
                if (p.at < next.at) continue;
                if (shown++ >= 5) break;
                sb.append(p.kind).append(' ').append(Dates.hm(p.at));
                if (!p.place.isEmpty()) sb.append("  ").append(p.place);
                sb.append('\n');
            }
            b.setStyle(new Notification.BigTextStyle().bigText(sb.toString().trim()));
        }
        return b.build();
    }

    private void refreshNotification() {
        try {
            List<TripPlan.Point> pts = TripPlan.points(TripPlan.upcoming(this, false));
            TripPlan.Point next = TripPlan.nextPoint(pts, System.currentTimeMillis());
            getSystemService(NotificationManager.class).notify(Notifier.ID_RUN, buildNotification(next));
        } catch (Exception ignored) { }
    }

    @Override public void onDestroy() {
        if (inst == this) inst = null;
        h.removeCallbacksAndMessages(null);
        try { if (wl != null && wl.isHeld()) wl.release(); } catch (Exception ignored) { }
        super.onDestroy();
    }

    /** 지금 곧(또는 운행 중) 안내가 필요한지 */
    static boolean needed(Context c) {
        long now = System.currentTimeMillis();
        List<TripPlan.Trip> trips = TripPlan.upcoming(c, false);
        for (TripPlan.Trip t : trips) {
            if (t.endAt() + 6 * 60000L > now && t.depAt() - 90 * 60000L < now) return true;
        }
        return false;
    }
}
