package kr.yeongjong.bus;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;

import java.util.List;

/** 앱이 꺼져 있어도 울리도록 시스템 알람을 맞춘다: 첫 운행 1시간 전 알림 + 교대·출발 12분 전 '운행 안내' 다시 맞추기 */
final class Alarms {
    static final String ACT_HOUR = "kr.yeongjong.bus.HOUR";
    static final String ACT_TICK = "kr.yeongjong.bus.TICK";
    static final String ACT_SHOW = "kr.yeongjong.bus.SHOW";
    static final String ACT_START = "kr.yeongjong.bus.START";
    static final long START_LEAD = 12 * 60000L, HOUR_LEAD = 60 * 60000L;

    private static PendingIntent pi(Context c, String action, int code) {
        return PendingIntent.getBroadcast(c, code, new Intent(c, AlarmReceiver.class).setAction(action),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void set(Context c, AlarmManager am, String action, int code, long at) {
        PendingIntent p = pi(c, action, code);
        if (at <= 0) { am.cancel(p); return; }
        // 알람 시계 방식: 절전 모드에서도 정확한 시각에 울린다. 안드로이드 12부터는 [알람 및 리마인더]를 허용한 앱만 쓸 수 있다
        try { am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, Notifier.openApp(c)), p); }
        catch (SecurityException e) {   // 허용하지 않은 폰: 조금 늦을 수 있지만 알림은 오게 한다
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);
        }
    }

    static void scheduleAll(Context c) {
        try {
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            long now = System.currentTimeMillis();
            List<TripPlan.Trip> trips = TripPlan.upcoming(c, false);

            long next = 0;
            for (TripPlan.Trip t : trips) {
                long at = t.depAt() - START_LEAD;
                if (at > now && (next == 0 || at < next)) next = at;
            }
            for (int d = 0; d < 2; d++) {   // 교대 시각에 카운트를 다음 회차로 바꾼다
                TripPlan.Now n = TripPlan.nowOf(c, Dates.ymd(Dates.plusDays(d)), now);
                if (n == null || n.handAt < n.showFrom) continue;
                if (n.handAt > now && (next == 0 || n.handAt < next)) next = n.handAt;
            }
            set(c, am, ACT_START, 10, next);

            // 교대가 첫 운행보다 1시간 넘게 이르면 그 시각에 위젯만 다시 그린다
            TripPlan.Now t = TripPlan.nowOf(c, Dates.ymd(Dates.plusDays(0)), now);
            set(c, am, ACT_TICK, 12, t != null && t.handAt > now && t.handAt < t.showFrom ? t.handAt : 0);

            // 첫 운행 1시간 전: 오늘 첫 회차(아직 안 지났으면), 아니면 내일 첫 회차
            long hour = 0;
            for (int d = 0; d < 2 && hour == 0; d++) {
                List<TripPlan.Trip> day = TripPlan.forDate(c, Dates.ymd(Dates.plusDays(d)), false);
                if (!day.isEmpty()) {
                    long at = day.get(0).depAt() - HOUR_LEAD;
                    if (at > now) hour = at;
                }
            }
            set(c, am, ACT_HOUR, 11, hour);
        } catch (Exception ignored) { }
    }
}
