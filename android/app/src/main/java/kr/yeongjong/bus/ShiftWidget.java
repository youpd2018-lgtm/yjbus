package kr.yeongjong.bus;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;

import java.util.Calendar;
import java.util.List;

/** 홈 화면 위젯: 오늘 근무(크게) + 다음 출발 + 내일/다음 근무(작게) + 로고 앱 열기 단추 */
public class ShiftWidget extends AppWidgetProvider {
    static final String ACTION_REFRESH = "kr.yeongjong.bus.REFRESH";

    @Override
    public void onReceive(final Context ctx, final Intent intent) {
        String a = intent.getAction();
        if (a == null) return;
        final boolean net = AppWidgetManager.ACTION_APPWIDGET_UPDATE.equals(a) || ACTION_REFRESH.equals(a)
            || Intent.ACTION_BOOT_COMPLETED.equals(a) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(a);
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
        int[] month = m.getAppWidgetIds(new ComponentName(ctx, ShiftWidgetMonth.class));
        if (ids.length + small.length + week.length + month.length == 0) return;
        if (ids.length > 0) {
            RemoteViews v = build(ctx);
            for (int id : ids) m.updateAppWidget(id, v);
        }
        if (small.length > 0) {
            RemoteViews v = buildSmall(ctx);
            for (int id : small) m.updateAppWidget(id, v);
        }
        for (int id : week) m.updateAppWidget(id, CalendarViews.week(ctx));
        for (int id : month) m.updateAppWidget(id, CalendarViews.month(ctx, m.getAppWidgetOptions(id)));
        scheduleNextTick(ctx);
    }

    private static String main(ShiftStore.Day d) {
        if (d.off) return "휴무";
        if (d.empty) return "근무표 없음";
        return (d.route + " " + d.seq).trim();
    }

    private static String sub(ShiftStore.Day d) {
        if (d.off || d.empty) return "";
        StringBuilder sb = new StringBuilder();
        if (!d.time.isEmpty()) sb.append(d.time).append(" 근무");
        if (!d.bus.isEmpty()) { if (sb.length() > 0) sb.append(" · "); sb.append("차량 ").append(d.bus); }
        return sb.toString();
    }

    /** 시작·교대 시간(모든 위젯에 반드시 보임) */
    private static String times(Context ctx, ShiftStore.Day d) {
        TripPlan.Summary s = TripPlan.summary(ctx, d);
        if (s.start.isEmpty()) return "";
        return "시작 " + s.start + (s.handover.isEmpty() ? "" : " · 교대 " + s.handover);
    }

    /** 오늘의 다음 포인트(예: 다음 출발 14:20 T1장기주차장) */
    private static String nextLine(Context ctx, ShiftStore.Day today) {
        if (today.off || today.empty) return "";
        List<TripPlan.Trip> trips = TripPlan.forDate(ctx, Dates.ymd(Calendar.getInstance()), false);
        if (trips.isEmpty()) return "";
        TripPlan.Point p = TripPlan.nextPoint(TripPlan.points(trips), System.currentTimeMillis());
        if (p == null) return "오늘 운행이 모두 끝났어요";
        return "다음 " + p.kind + " " + Dates.hm(p.at) + (p.place.isEmpty() ? "" : "  " + p.place);
    }

    /** 내일 근무. 휴무이면 그다음 근무일도 같이 보여 줌 */
    private static String tomorrowLine(Context ctx, ShiftStore.Day b) {
        String s = main(b);
        String sb = times(ctx, b);
        if (sb.isEmpty()) sb = sub(b);
        if (!sb.isEmpty()) return s + "  ·  " + sb;
        if (b.off) {
            for (int i = 2; i <= 14; i++) {
                Calendar c = Dates.plusDays(i);
                ShiftStore.Day d = ShiftStore.lookup(ctx, Dates.ymd(c));
                if (!d.off && !d.empty)
                    return "휴무  ·  다음 근무 " + Dates.md(c) + " " + main(d) + (d.time.isEmpty() ? "" : " " + d.time);
            }
        }
        return s;
    }

    /** 작은 위젯: 1줄 오늘 노선·순번, 2줄 시작·교대, 3줄 내일 */
    private static RemoteViews buildSmall(Context ctx) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_shift_small);
        Calendar t = Calendar.getInstance();
        Calendar n = Dates.plusDays(1);
        String l1, l2 = "", l3;
        if (ShiftStore.who(ctx).isEmpty()) {
            l1 = "앱을 열어 로그인"; l3 = "한 번 열면 근무가 보여요";
        } else {
            ShiftStore.Day a = ShiftStore.lookup(ctx, Dates.ymd(t));
            ShiftStore.Day b = ShiftStore.lookup(ctx, Dates.ymd(n));
            if (a.off || a.empty) {
                l1 = "오늘 " + Dates.md(t) + " " + main(a);
            } else {
                l1 = "오늘 " + Dates.md(t) + " " + main(a) + (a.time.isEmpty() ? "" : " " + a.time);
                TripPlan.Summary s = TripPlan.summary(ctx, Dates.ymd(t));
                StringBuilder sb = new StringBuilder();
                if (!s.start.isEmpty()) sb.append("시작 ").append(s.start);
                if (!s.handover.isEmpty()) { if (sb.length() > 0) sb.append(" · "); sb.append("교대 ").append(s.handover); }
                if (!s.end.isEmpty() && !s.end.equals(s.handover)) { if (sb.length() > 0) sb.append(" · "); sb.append("종료 ").append(s.end); }
                l2 = sb.toString();
            }
            String bm = main(b);
            String bt = times(ctx, b);
            l3 = bt.isEmpty() ? "내일 " + Dates.md(n) + " " + (b.off || b.empty ? bm : bm + (b.time.isEmpty() ? "" : " " + b.time))
                : "내일 " + bm.replace("평일", "").replace("휴일", "") + " · " + bt;
        }
        v.setTextViewText(R.id.s_line1, l1);
        v.setTextViewText(R.id.s_line2, l2);
        v.setViewVisibility(R.id.s_line2, l2.isEmpty() ? View.GONE : View.VISIBLE);
        v.setTextViewText(R.id.s_line3, l3);
        PendingIntent open = Notifier.openApp(ctx);
        v.setOnClickPendingIntent(R.id.open_btn, open);
        v.setOnClickPendingIntent(R.id.root, open);
        return v;
    }

    private static RemoteViews build(Context ctx) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_shift);
        Calendar t = Calendar.getInstance();
        Calendar n = Dates.plusDays(1);

        if (ShiftStore.who(ctx).isEmpty()) {
            v.setTextViewText(R.id.today_label, "오늘");
            v.setTextViewText(R.id.today_main, "앱을 열어 로그인");
            v.setTextViewText(R.id.today_sub, "한 번 열면 근무가 보여요");
            v.setViewVisibility(R.id.today_sub, View.VISIBLE);
            v.setViewVisibility(R.id.today_next, View.GONE);
            v.setTextViewText(R.id.tomorrow_label, "내일");
            v.setTextViewText(R.id.tomorrow_main, "-");
        } else {
            ShiftStore.Day a = ShiftStore.lookup(ctx, Dates.ymd(t));
            ShiftStore.Day b = ShiftStore.lookup(ctx, Dates.ymd(n));
            v.setTextViewText(R.id.today_label, "오늘 " + Dates.md(t) + (sub(a).isEmpty() ? "" : "  ·  " + sub(a)));
            v.setTextViewText(R.id.today_main, main(a));
            String tm = times(ctx, a);
            v.setTextViewText(R.id.today_sub, tm);
            v.setViewVisibility(R.id.today_sub, tm.isEmpty() ? View.GONE : View.VISIBLE);
            String nl = nextLine(ctx, a);
            v.setTextViewText(R.id.today_next, nl);
            v.setViewVisibility(R.id.today_next, nl.isEmpty() ? View.GONE : View.VISIBLE);
            v.setTextViewText(R.id.tomorrow_label, "내일 " + Dates.md(n) + (sub(b).isEmpty() ? "" : "  ·  " + sub(b)));
            v.setTextViewText(R.id.tomorrow_main, tomorrowLine(ctx, b));
        }

        PendingIntent open = Notifier.openApp(ctx);
        v.setOnClickPendingIntent(R.id.open_btn, open);
        v.setOnClickPendingIntent(R.id.root, open);
        return v;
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
