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
import java.util.Locale;

/** 홈 화면 위젯: 오늘 근무(크게) + 내일 근무(작게) + 로고 앱 열기 단추 */
public class ShiftWidget extends AppWidgetProvider {
    static final String ACTION_REFRESH = "kr.yeongjong.bus.REFRESH";
    private static final String[] DOW = {"일", "월", "화", "수", "목", "금", "토"};

    @Override
    public void onReceive(final Context ctx, final Intent intent) {
        String a = intent.getAction();
        if (a == null) return;
        final boolean net = AppWidgetManager.ACTION_APPWIDGET_UPDATE.equals(a) || ACTION_REFRESH.equals(a)
            || Intent.ACTION_BOOT_COMPLETED.equals(a) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(a);
        final PendingResult pr = goAsync();
        new Thread(() -> {
            try {
                if (net) ShiftStore.fetchRemote(ctx);
                redraw(ctx);
            } finally { pr.finish(); }
        }).start();
    }

    /** 앱을 열 때: 서버 근무표를 새로 받고 다시 그리기 */
    static void refreshWithNetwork(final Context ctx) {
        new Thread(() -> { ShiftStore.fetchRemote(ctx); redraw(ctx); }).start();
    }

    static void redraw(Context ctx) {
        AppWidgetManager m = AppWidgetManager.getInstance(ctx);
        int[] ids = m.getAppWidgetIds(new ComponentName(ctx, ShiftWidget.class));
        if (ids.length == 0) return;
        RemoteViews v = build(ctx);
        for (int id : ids) m.updateAppWidget(id, v);
        scheduleMidnight(ctx);
    }

    private static String ymd(Calendar c) {
        return String.format(Locale.KOREA, "%04d-%02d-%02d", c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH));
    }

    private static String md(Calendar c) {
        return String.format(Locale.KOREA, "%d/%d(%s)", c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH), DOW[c.get(Calendar.DAY_OF_WEEK) - 1]);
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

    private static RemoteViews build(Context ctx) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_shift);
        Calendar t = Calendar.getInstance();
        Calendar n = Calendar.getInstance();
        n.add(Calendar.DAY_OF_MONTH, 1);

        if (ShiftStore.who(ctx).isEmpty()) {
            v.setTextViewText(R.id.today_label, "오늘");
            v.setTextViewText(R.id.today_main, "앱을 열어 로그인");
            v.setTextViewText(R.id.today_sub, "한 번 열면 근무가 보여요");
            v.setTextViewText(R.id.tomorrow_label, "내일");
            v.setTextViewText(R.id.tomorrow_main, "-");
        } else {
            ShiftStore.Day a = ShiftStore.lookup(ctx, ymd(t));
            ShiftStore.Day b = ShiftStore.lookup(ctx, ymd(n));
            v.setTextViewText(R.id.today_label, "오늘 " + md(t));
            v.setTextViewText(R.id.today_main, main(a));
            v.setTextViewText(R.id.today_sub, sub(a));
            v.setViewVisibility(R.id.today_sub, sub(a).isEmpty() ? View.GONE : View.VISIBLE);
            String bm = main(b), bs = sub(b);
            v.setTextViewText(R.id.tomorrow_label, "내일 " + md(n));
            v.setTextViewText(R.id.tomorrow_main, bs.isEmpty() ? bm : bm + "  ·  " + bs);
        }

        PendingIntent open = PendingIntent.getActivity(ctx, 0,
            new Intent(ctx, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        v.setOnClickPendingIntent(R.id.open_btn, open);
        v.setOnClickPendingIntent(R.id.root, open);
        return v;
    }

    /** 자정 직후에 위젯 날짜가 바뀌도록 알람 예약(정확한 시각이 필요 없는 알람) */
    private static void scheduleMidnight(Context ctx) {
        try {
            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            Calendar c = Calendar.getInstance();
            c.add(Calendar.DAY_OF_MONTH, 1);
            c.set(Calendar.HOUR_OF_DAY, 0); c.set(Calendar.MINUTE, 2); c.set(Calendar.SECOND, 0); c.set(Calendar.MILLISECOND, 0);
            Intent i = new Intent(ctx, ShiftWidget.class).setAction(ACTION_REFRESH);
            PendingIntent pi = PendingIntent.getBroadcast(ctx, 1, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            am.set(AlarmManager.RTC, c.getTimeInMillis(), pi);
        } catch (Exception ignored) { }
    }
}
