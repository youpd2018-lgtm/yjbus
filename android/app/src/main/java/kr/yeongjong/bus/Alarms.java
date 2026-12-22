package kr.yeongjong.bus;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;

import java.util.List;

/** 앱이 꺼져 있어도 울리도록 시스템 알람을 맞춘다: 첫 운행 1시간 전 알림 + 근무 2시간 전·교대·출발 12분 전 '운행 안내' 시작 */
final class Alarms {
    static final String ACT_HOUR = "kr.yeongjong.bus.HOUR";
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
        // 알람 시계 방식: 절전 모드에서도 정확한 시각에 울리고 별도 권한이 필요 없다
        am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, Notifier.openApp(c)), p);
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
            for (int d = 0; d < 2; d++) {   // 잠금 화면 카운트를 켜는 시각과 교대 시각
                TripPlan.Now n = TripPlan.nowOf(c, Dates.ymd(Dates.plusDays(d)), now);
                if (n == null) continue;
                if (n.showFrom > now && (next == 0 || n.showFrom < next)) next = n.showFrom;
                if (n.handAt > now && (next == 0 || n.handAt < next)) next = n.handAt;
            }
            set(c, am, ACT_START, 10, next);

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
