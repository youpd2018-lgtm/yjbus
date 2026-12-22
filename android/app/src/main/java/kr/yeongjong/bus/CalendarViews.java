package kr.yeongjong.bus;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;

import java.util.Calendar;

/** 주간·월간 위젯 그리기. 한 주는 월요일부터 일요일까지 */
final class CalendarViews {
    private static final int AM = 0xFF7DD3FC, PM = 0xFFFDBA74, OFF = 0xFF86EFAC, SUN = 0xFFF87171, SAT = 0xFF93C5FD, DAY = 0xFFE2E8F0, DIM = 0xFF64748B;
    private static final String[] HEAD = {"월", "화", "수", "목", "금", "토", "일"};

    /** 월요일=0 … 일요일=6 */
    private static int col(Calendar c) { return (c.get(Calendar.DAY_OF_WEEK) + 5) % 7; }

    private static int dowColor(int col) { return col == 6 ? SUN : col == 5 ? SAT : DAY; }

    private static String route(ShiftStore.Day d) { return d.route.replace("평일", "").replace("휴일", "").trim(); }

    /** 주간·월간 위젯이 홈 화면에 있으면, 시작·교대 시간을 보여 줄 날들의 시간표를 미리 받아 둔다. 별도 스레드에서 */
    static void prefetch(Context ctx) {
        AppWidgetManager m = AppWidgetManager.getInstance(ctx);
        boolean week = m.getAppWidgetIds(new ComponentName(ctx, ShiftWidgetWeek.class)).length > 0;
        boolean month = m.getAppWidgetIds(new ComponentName(ctx, ShiftWidgetMonth.class)).length > 0;
        if (!week && !month) return;
        ShiftStore.Book book = new ShiftStore.Book(ctx);
        Calendar c = Calendar.getInstance();
        c.add(Calendar.DAY_OF_MONTH, -col(c));
        for (int i = 0; i < 7; i++) { TripPlan.prefetch(ctx, book.get(Dates.ymd(c))); c.add(Calendar.DAY_OF_MONTH, 1); }
        if (!month) return;
        c = Calendar.getInstance();
        int last = c.getActualMaximum(Calendar.DAY_OF_MONTH);
        for (int i = 1; i <= last; i++) { c.set(Calendar.DAY_OF_MONTH, i); TripPlan.prefetch(ctx, book.get(Dates.ymd(c))); }
    }

    /** 근무 글자(노선 / 오전·오후 순번 / 시작 시간 / 교대 시간). 휴무나 연차 등은 첫 줄에만, 근무표가 없으면 "-" */
    private static void fill(Context ctx, RemoteViews v, ShiftStore.Day d, boolean showSeq) {
        String a = "", b = "";
        TripPlan.Summary s = TripPlan.summary(ctx, d);
        int ca = 0xFFFFFFFF;
        if (d.off) { a = "휴무"; ca = OFF; }
        else if (d.empty) {
            a = d.workType.isEmpty() || "정상".equals(d.workType) ? "-" : d.workType;
            ca = "-".equals(a) ? DIM : OFF;
        } else { a = route(d); b = (d.time + " " + d.seq.replace("순번", "")).trim(); }
        v.setTextViewText(R.id.c_route, a);
        v.setTextColor(R.id.c_route, ca);
        v.setTextViewText(R.id.c_seq, b);
        v.setViewVisibility(R.id.c_seq, showSeq ? View.VISIBLE : View.GONE);
        v.setTextColor(R.id.c_seq, d.time.contains("오전") ? AM : PM);
        v.setTextViewText(R.id.c_start, s.start);
        v.setTextViewText(R.id.c_swap, s.handover);
    }

    private static void common(Context ctx, RemoteViews v, String title) {
        v.setTextViewText(R.id.cal_title, ShiftStore.who(ctx).isEmpty() ? "앱을 열어 로그인하면 근무가 보여요" : title);
        v.setOnClickPendingIntent(R.id.root, Notifier.openApp(ctx));
    }

    static RemoteViews week(Context ctx) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_week);
        ShiftStore.Book book = new ShiftStore.Book(ctx);
        String today = Dates.ymd(Calendar.getInstance());
        Calendar c = Calendar.getInstance();
        c.add(Calendar.DAY_OF_MONTH, -col(c));
        String from = (c.get(Calendar.MONTH) + 1) + "/" + c.get(Calendar.DAY_OF_MONTH), to = "";
        v.removeAllViews(R.id.cal_days);
        for (int i = 0; i < 7; i++) {
            String key = Dates.ymd(c);
            to = (c.get(Calendar.MONTH) + 1) + "/" + c.get(Calendar.DAY_OF_MONTH);
            RemoteViews x = new RemoteViews(ctx.getPackageName(), R.layout.widget_week_cell);
            x.setTextViewText(R.id.c_dow, HEAD[i]);
            x.setTextColor(R.id.c_dow, dowColor(i));
            x.setTextViewText(R.id.c_date, String.valueOf(c.get(Calendar.DAY_OF_MONTH)));
            x.setTextColor(R.id.c_date, dowColor(i));
            fill(ctx, x, book.get(key), true);
            if (key.equals(today)) x.setInt(R.id.c_root, "setBackgroundResource", R.drawable.today_bg);
            v.addView(R.id.cal_days, x);
            c.add(Calendar.DAY_OF_MONTH, 1);
        }
        common(ctx, v, "이번 주 근무  " + from + " ~ " + to);
        return v;
    }

    static RemoteViews month(Context ctx, Bundle opt) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_month);
        ShiftStore.Book book = new ShiftStore.Book(ctx);
        String today = Dates.ymd(Calendar.getInstance());
        Calendar c = Calendar.getInstance();
        int month = c.get(Calendar.MONTH), last = c.getActualMaximum(Calendar.DAY_OF_MONTH);
        String title = c.get(Calendar.YEAR) + "년 " + (month + 1) + "월 근무";
        c.set(Calendar.DAY_OF_MONTH, 1);
        int lead = col(c), rows = (lead + last + 6) / 7;
        // 세로 화면의 실제 높이로 한 칸 높이를 셈해, 낮으면 순번 줄을 빼서 시작·교대 시간이 잘리지 않게, 넉넉하면 글자를 키운다
        int h = opt == null ? 0 : opt.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
        boolean showSeq = h == 0 || (h - 70) / rows >= 73, big = h > 0 && (h - 70) / rows >= 86;
        c.add(Calendar.DAY_OF_MONTH, -lead);
        v.removeAllViews(R.id.cal_weeks);
        int off = 0, work = 0;
        for (int r = 0; r < rows; r++) {
            RemoteViews line = new RemoteViews(ctx.getPackageName(), R.layout.widget_month_row);
            for (int i = 0; i < 7; i++) {
                RemoteViews x = new RemoteViews(ctx.getPackageName(), R.layout.widget_month_cell);
                if (c.get(Calendar.MONTH) == month) {
                    String key = Dates.ymd(c);
                    ShiftStore.Day d = book.get(key);
                    if (d.off) off++; else if (!d.empty) work++;
                    x.setTextViewText(R.id.c_date, String.valueOf(c.get(Calendar.DAY_OF_MONTH)));
                    x.setTextColor(R.id.c_date, dowColor(i));
                    fill(ctx, x, d, showSeq);
                    if (big) {
                        x.setTextViewTextSize(R.id.c_date, TypedValue.COMPLEX_UNIT_DIP, 12);
                        x.setTextViewTextSize(R.id.c_route, TypedValue.COMPLEX_UNIT_DIP, 15);
                        for (int id : new int[]{R.id.c_seq, R.id.c_start, R.id.c_swap}) x.setTextViewTextSize(id, TypedValue.COMPLEX_UNIT_DIP, 13);
                    }
                    if (key.equals(today)) x.setInt(R.id.c_root, "setBackgroundResource", R.drawable.today_bg);
                }
                line.addView(R.id.cal_row, x);
                c.add(Calendar.DAY_OF_MONTH, 1);
            }
            v.addView(R.id.cal_weeks, line);
        }
        common(ctx, v, title);
        v.setTextViewText(R.id.cal_count, work + off == 0 ? "" : "근무 " + work + "일 · 휴무 " + off + "일");
        return v;
    }
}
