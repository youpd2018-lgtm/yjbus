package kr.yeongjong.bus;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;

import java.util.Calendar;

/** 위젯 2(오늘·내일). 다른 위젯 세 개도 여기 redraw 에서 함께 다시 그린다 */
public class ShiftWidget extends AppWidgetProvider {
    static final String ACTION_REFRESH = "kr.yeongjong.bus.REFRESH";

    @Override
    public void onReceive(final Context ctx, final Intent intent) {
        String a = intent.getAction();
        if (a == null) return;
        final boolean net = AppWidgetManager.ACTION_APPWIDGET_UPDATE.equals(a) || ACTION_REFRESH.equals(a)
            || Intent.ACTION_BOOT_COMPLETED.equals(a) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)
            || "android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED".equals(a);   // 허용을 켜면 바로 알람을 다시 맞춘다
        final PendingResult pr = goAsync();
        new Thread(() -> {
            try {
                if (net) Sync.runAll(ctx); else redraw(ctx);
            } finally { pr.finish(); }
        }).start();
    }

    static void redraw(Context ctx) {
        AppWidgetManager m = AppWidgetManager.getInstance(ctx);
        int[] ids = m.getAppWidgetIds(new ComponentName(ctx, ShiftWidget.class));
        int[] small = m.getAppWidgetIds(new ComponentName(ctx, ShiftWidgetSmall.class));
        int[] week = m.getAppWidgetIds(new ComponentName(ctx, ShiftWidgetWeek.class));
        int[] full = m.getAppWidgetIds(new ComponentName(ctx, ShiftWidgetFull.class));
        if (ids.length + small.length + week.length + full.length == 0) return;
        for (int id : small) m.updateAppWidget(id, WidgetViews.small(ctx, m.getAppWidgetOptions(id)));
        for (int id : ids) m.updateAppWidget(id, WidgetViews.medium(ctx, m.getAppWidgetOptions(id)));
        for (int id : week) m.updateAppWidget(id, WidgetViews.week(ctx, m.getAppWidgetOptions(id)));
        for (int id : full) m.updateAppWidget(id, WidgetViews.full(ctx, m.getAppWidgetOptions(id)));
        scheduleNextTick(ctx);
    }

    /** 다음 포인트 시각(또는 자정) 직후에 위젯이 다시 그려지도록 알람 예약(정확하지 않아도 되는 알람) */
    private static void scheduleNextTick(Context ctx) {
        try {
            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            Calendar c = Calendar.getInstance();
            c.add(Calendar.DAY_OF_MONTH, 1);
            c.set(Calendar.HOUR_OF_DAY, 0); c.set(Calendar.MINUTE, 2); c.set(Calendar.SECOND, 0); c.set(Calendar.MILLISECOND, 0);
            long at = c.getTimeInMillis();
            long now = System.currentTimeMillis();
            TripPlan.Point p = TripPlan.nextPoint(TripPlan.points(TripPlan.upcoming(ctx, false)), now);
            if (p != null && p.at + 30000L < at) at = p.at + 30000L;
            Intent i = new Intent(ctx, ShiftWidget.class).setAction(ACTION_REFRESH);
            PendingIntent pi = PendingIntent.getBroadcast(ctx, 1, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            am.set(AlarmManager.RTC, at, pi);
        } catch (Exception ignored) { }
    }
}
