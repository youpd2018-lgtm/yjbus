package kr.yeongjong.bus;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import java.util.List;

public class AlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(final Context c, Intent i) {
        final String a = i.getAction();
        if (a == null) return;
        if (Alarms.ACT_SHOW.equals(a)) { AlarmService.pingLater(); return; }
        final PendingResult pr = goAsync();
        new Thread(() -> {
            try {
                if (Alarms.ACT_TICK.equals(a)) {
                    ShiftWidget.redraw(c);
                } else if (Alarms.ACT_HOUR.equals(a)) {
                    List<TripPlan.Trip> day = TripPlan.forDate(c, Dates.ymd(Dates.plusDays(0)), false);
                    if (!day.isEmpty()) {
                        TripPlan.Trip t = day.get(0);
                        // 내일 알람이 오늘 울릴 일은 없지만, 시각이 크게 어긋나면 알리지 않는다
                        long diff = t.depAt() - System.currentTimeMillis();
                        if (diff > 0 && diff < 90 * 60000L && !AlarmService.startHour(c))
                            Notifier.alert(c, Notifier.ID_HOUR, "첫 운행 1시간 전이에요",
                                Dates.hm(t.depAt()) + " " + t.place[0] + " 출발");
                    }
                } else if (Alarms.ACT_START.equals(a)) {
                    try {
                        Intent s = new Intent(c, AlarmService.class);
                        if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(s); else c.startService(s);
                    } catch (Exception e) {
                        // 백그라운드 시작이 막힌 폰: 알림으로만 알려 준다
                        List<TripPlan.Point> pts = TripPlan.points(TripPlan.upcoming(c, false));
                        TripPlan.Point p = TripPlan.nextPoint(pts, System.currentTimeMillis());
                        if (p != null) Notifier.alert(c, Notifier.ID_HOUR, "곧 " + p.kind + " " + Dates.hm(p.at), p.place);
                    }
                }
                Alarms.scheduleAll(c);
            } finally { pr.finish(); }
        }).start();
    }
}
