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
import android.view.View;
import android.widget.RemoteViews;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

/**
 * 운행 안내 서비스(안드로이드 앱 전용).
 * - 화면이 꺼지거나 다른 앱을 쓰는 동안 웹 화면 대신 출발·기점·도착 알림음을 낸다(앱 화면이 보일 땐 웹이 내므로 조용).
 * - 잠금 화면에는 오늘 근무만 보여 준다: 근무 일정과 몇 회차 출발까지 남은 시간(메인 화면의 카운트와 같은 규칙).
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

    static void pingLater() {
        final AlarmService s = inst;
        if (s != null) s.h.postDelayed(s::refreshNotification, 1500);
    }

    private long hourUntil = 0;   // 이때까지 '첫 운행 1시간 전' 글자를 함께 보인다

    /** 첫 운행 1시간 전: 카운트 카드가 소리와 함께 처음 나타난다. 알림을 하나만 써서 다른 알림과 묶여 가려지지 않는다. 못 띄우면 false */
    static boolean startHour(Context c) {
        try {
            Intent s = new Intent(c, AlarmService.class).putExtra("hour", true);
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(s); else c.startService(s);
            return true;
        } catch (Exception e) { return false; }
    }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        inst = this;
        boolean hour = intent != null && intent.getBooleanExtra("hour", false);
        if (hour) hourUntil = System.currentTimeMillis() + 60000L;
        Notification n = buildNotification(hour);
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
        TripPlan.Now cur = TripPlan.now(this, now);
        if (cur != null && cur.handAt > 0) add(l, cur.handAt + 1000L, null);
        Collections.sort(l, new Comparator<Ev>() { @Override public int compare(Ev a, Ev b) { return Long.compare(a.at, b.at); } });
        evs = l;
        pos = 0;
        while (pos < evs.size() && evs.get(pos).at < now - 3000) pos++;
        refreshNotification();
        if (hourUntil > now) h.postDelayed(this::refreshNotification, hourUntil - now + 500);
        loop();
    }

    private void loop() {
        long now = System.currentTimeMillis();
        // 15분마다 최신 자료 확인
        if (now - lastSync > 15 * 60000L) {
            lastSync = now;
            new Thread(() -> { Sync.runAll(getApplicationContext()); h.post(this::refreshNotification); }).start();
        }
        TripPlan.Now cur = TripPlan.now(this, now);
        if (cur == null || !cur.active(now)) { finish(); return; }
        if (pos >= evs.size()) { h.postDelayed(this::loop, 30000); return; }
        Ev e = evs.get(pos);
        long wait = e.at - now;
        // 곧 소리를 낼 때와 운행 중에만 화면이 꺼져도 CPU를 깨워 둔다. 더 오래 남았으면 출발 12분 전·교대 알람이 깨운다
        boolean near = wait < 15 * 60000L || cur.target == 0;
        try {
            if (wl != null && near && !wl.isHeld()) wl.acquire(100 * 60000L);
            else if (wl != null && !near && wl.isHeld()) wl.release();
        } catch (Exception ignored) { }
        if (wait > 30000) { h.postDelayed(this::loop, 30000); return; }   // 30초마다 상태 확인
        h.postDelayed(() -> fire(), Math.max(wait, 0));
    }

    private void fire() {
        boolean passed = false;
        long now = System.currentTimeMillis();
        while (pos < evs.size() && evs.get(pos).at <= now + 200) {
            Ev e = evs.get(pos++);
            if (e.sound == null) passed = true;
            if (e.sound != null && now - e.at < 3000) play(e.sound);
        }
        refreshNotification();
        if (passed) new Thread(() -> ShiftWidget.redraw(getApplicationContext())).start();
        loop();
    }

    private void play(String name) {
        if (MainActivity.visible || !ShiftStore.sfxOn(this)) return;   // 화면이 켜져 있으면 웹이 소리를 냄
        try {
            int id = getResources().getIdentifier(name, "raw", getPackageName());
            if (id == 0) return;
            // 알람 소리로 낸다(알람 음량을 따름). 소리 종류는 만들 때 정해야 적용된다
            MediaPlayer mp = MediaPlayer.create(this, id, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build(), android.media.AudioManager.AUDIO_SESSION_ID_GENERATE);
            if (mp == null) return;
            mp.setOnCompletionListener(MediaPlayer::release);
            mp.start();
        } catch (Exception ignored) { }
    }

    private void finish() {
        Alarms.scheduleAll(getApplicationContext());
        stopForeground(true);
        stopSelf();
    }

    /** 오늘 근무와 카운트. 시간은 시스템이 1초마다 알아서 줄인다 */
    private Notification buildNotification(boolean alert) {
        boolean hour = System.currentTimeMillis() < hourUntil;
        Notification.Builder b = Notifier.builder(this, hour ? Notifier.CH_ALERT : Notifier.CH_RUN).setOngoing(true).setOnlyAlertOnce(!alert).setShowWhen(false);
        if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        long now = System.currentTimeMillis();
        TripPlan.Now n = null;
        try { n = TripPlan.now(this, now); } catch (Exception ignored) { }
        if (n == null) return b.setContentTitle("영종운수").setContentText("오늘 근무를 확인하는 중…").build();
        String route = n.day.route.replace("평일", "").replace("휴일", "").trim();
        String head = n.label.isEmpty() ? "오늘 운행이 끝났어요" : n.label;
        String shift = (route + " " + n.day.seq).trim();
        String start = (n.sum.start + " " + n.sum.place).trim();
        String swap = n.sum.handover.isEmpty() ? "" : "교대 " + n.sum.handover;
        String big = hour ? "첫 운행 1시간 전 · " + head : head;
        b.setContentTitle(big).setContentText(shift + " · " + start).setSubText("오늘 근무").setGroup("run");
        if (Build.VERSION.SDK_INT < 24) return b.build();
        b.setStyle(new Notification.DecoratedCustomViewStyle())
         .setCustomContentView(panel(R.layout.notif_countdown, n, now, head, shift, start + (swap.isEmpty() ? "" : " ·"), swap))
         .setCustomBigContentView(panel(R.layout.notif_countdown_big, n, now, big, shift, start, swap));
        if (hour) b.setCustomHeadsUpContentView(panel(R.layout.notif_countdown_big, n, now, big, shift, start, swap));
        return b.build();
    }

    private RemoteViews panel(int layout, TripPlan.Now n, long now, String head, String shift, String start, String swap) {
        RemoteViews v = new RemoteViews(getPackageName(), layout);
        boolean count = n.target > 0;
        v.setTextViewText(R.id.cd_label, head);
        v.setViewVisibility(R.id.cd_time, count ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.cd_state, count ? View.GONE : View.VISIBLE);
        v.setTextViewText(R.id.cd_state, n.label.isEmpty() ? "운행종료" : "운행중");
        if (count) {
            v.setChronometer(R.id.cd_time, SystemClock.elapsedRealtime() + (n.target - now), null, true);
            v.setChronometerCountDown(R.id.cd_time, true);
        }
        v.setTextViewText(R.id.cd_shift, shift);
        v.setTextViewText(R.id.cd_bus, n.day.bus);
        v.setTextViewText(R.id.cd_start, start);
        v.setTextViewText(R.id.cd_swap, swap);
        return v;
    }

    private void refreshNotification() {
        try { getSystemService(NotificationManager.class).notify(Notifier.ID_RUN, buildNotification(false)); } catch (Exception ignored) { }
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
        TripPlan.Now n = TripPlan.now(c, now);
        return n != null && n.active(now);
    }
}
