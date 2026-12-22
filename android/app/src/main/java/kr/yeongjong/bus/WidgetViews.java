package kr.yeongjong.bus;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;

import java.util.Calendar;

/**
 * 위젯 네 가지 그리기. 아이폰 위젯과 같은 디자인(검은 행선지판 + 초록).
 * 들어가는 것은 노선·순번, 시작 시간, 출발지, 교대 시간, 차량 번호뿐이다(사용자 지시: 이 밖의 정보는 넣지 않음).
 * 한 주는 월요일부터 일요일까지.
 */
final class WidgetViews {
    private static final int AMBER = 0xFFFFC23D, INK = 0xFFFFFFFF, GRAY = 0xC7FFFFFF, RED = 0xFFFFC9C2;
    private static final String[] HEAD = {"월", "화", "수", "목", "금", "토", "일"};
    private static final String[][] SHORT = {{"T1장기주차장", "T1장기"}, {"영종아레나", "아레나"}, {"공영차고지", "공영차고"}, {"우미린후문", "우미린"},
        {"서희스타옆문", "서희스타"}, {"신현여중후문", "신현여중"}, {"신명스카이뷰후문", "신명"}, {"힐스테이트", "힐스"}};

    /** 하루에 보여 줄 글자. work=근무하는 날 */
    private static final class Info {
        boolean work;
        String route = "", seq = "", start = "", place = "", swap = "", bus = "", note = "";
        String name() { return (route + " " + seq).trim(); }
    }

    private static Info info(Context ctx, ShiftStore.Day d) {
        Info o = new Info();
        if (d.off) { o.note = "휴무"; return o; }
        if (d.empty) { o.note = d.workType.isEmpty() || "정상".equals(d.workType) ? "미등록" : d.workType; return o; }
        TripPlan.Summary s = TripPlan.summary(ctx, d);
        o.work = true;
        o.route = d.route.replace("평일", "").replace("휴일", "").trim();
        o.seq = d.seq; o.bus = d.bus;
        o.start = s.start; o.place = s.place; o.swap = s.handover;
        return o;
    }

    /** 월요일=0 … 일요일=6 */
    private static int col(Calendar c) { return (c.get(Calendar.DAY_OF_WEEK) + 5) % 7; }

    private static String shortPlace(String p) {
        for (String[] s : SHORT) if (s[0].equals(p)) return s[1];
        return p.length() > 4 ? p.substring(0, 4) : p;
    }

    /** 위젯 크기(dp). 세로 화면 기준, 모르면 기본값 */
    private static float opt(Bundle o, String key, float def) { int v = o == null ? 0 : o.getInt(key, 0); return v > 0 ? v : def; }
    private static float width(Bundle o, float def) { return opt(o, AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, def); }
    private static float height(Bundle o, float def) { return opt(o, AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, def); }
    private static float scale(float a, float b, float max) { return Math.max(0.6f, Math.min(max, Math.min(a, b))); }

    private static void size(RemoteViews v, int id, float dp) { v.setTextViewTextSize(id, TypedValue.COMPLEX_UNIT_DIP, dp); }

    /** 글자를 넣고, 폭(dp)을 넘을 것 같으면 그만큼만 작게 */
    private static void put(RemoteViews v, int id, String s, float dp, float room) {
        float units = 0;
        for (int i = 0; i < s.length(); i++) { char c = s.charAt(i); units += c > 0x1100 ? 0.95f : c == ' ' || c == ':' ? 0.3f : 0.6f; }
        size(v, id, units * dp > room ? room / units : dp);
        v.setTextViewText(id, s);
        v.setViewVisibility(id, s.isEmpty() ? View.GONE : View.VISIBLE);
    }

    private static RemoteViews layout(Context ctx, int id) { return new RemoteViews(ctx.getPackageName(), id); }

    private static void clicks(Context ctx, RemoteViews v, boolean refresh) {
        v.setOnClickPendingIntent(R.id.root, Notifier.openApp(ctx));
        if (refresh) v.setOnClickPendingIntent(R.id.refresh, PendingIntent.getBroadcast(ctx, 2,
            new Intent(ctx, ShiftWidget.class).setAction(ShiftWidget.ACTION_REFRESH), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
    }

    private static final int[] A = {R.id.a_word, R.id.a_note, R.id.a_big, R.id.a_place, R.id.a_name, R.id.a_swap, R.id.a_bus};
    private static final int[] B = {R.id.b_word, R.id.b_note, R.id.b_big, R.id.b_place, R.id.b_name, R.id.b_swap, R.id.b_bus};

    /** 오늘 또는 내일 한 칸. f = 글자 크기 {오늘, 날짜, 시작, 출발지, 노선, 교대·차량} */
    private static void day(RemoteViews v, int[] id, String word, String note, Info d, float[] f, float k, float room) {
        put(v, id[0], word, f[0] * k, room);
        put(v, id[1], note, f[1] * k, room - f[0] * 2.4f * k);
        boolean login = d == null;
        put(v, id[2], login ? "로그인" : !d.work ? d.note : d.start.isEmpty() ? d.name() : d.start, (login || !d.work || d.start.isEmpty() ? 0.75f : 1f) * f[2] * k, room);
        put(v, id[3], login ? "앱을 열어 주세요" : d.place, f[3] * k, room);
        if (id[4] != 0) put(v, id[4], login || d.start.isEmpty() ? "" : d.name(), f[4] * k, room);
        put(v, id[5], login || d.swap.isEmpty() ? "" : "교대 " + d.swap, f[5] * k, room);
        put(v, id[6], login ? "" : d.bus, f[5] * k, room);
    }

    private static String date(Calendar c) { return c.get(Calendar.DAY_OF_MONTH) + "일 (" + Dates.DOW[c.get(Calendar.DAY_OF_WEEK) - 1] + ")"; }

    /** 1. 작은 위젯: 위 오늘(크게), 아래 내일(작게) */
    static RemoteViews small(Context ctx, Bundle o) {
        RemoteViews v = layout(ctx, R.layout.widget_small);
        float w = width(o, 162), k = scale(w / 162f, height(o, 162) / 162f, 1.3f), room = w - 32;
        boolean in = !ShiftStore.who(ctx).isEmpty();
        Info a = in ? info(ctx, ShiftStore.lookup(ctx, Dates.ymd(Calendar.getInstance()))) : null;
        Info b = in ? info(ctx, ShiftStore.lookup(ctx, Dates.ymd(Dates.plusDays(1)))) : null;
        int[] ia = A.clone(), ib = B.clone(); ia[4] = 0; ib[4] = 0;
        day(v, ia, "오늘", a != null && a.work ? a.name() : date(Calendar.getInstance()), a, new float[]{13, 13, 34, 16, 0, 13}, k, room);
        day(v, ib, "내일", b != null && b.work ? b.name() : date(Dates.plusDays(1)), b, new float[]{13, 13, 14, 14, 0, 12}, k, room);
        if (b == null) v.setViewVisibility(R.id.b_place, View.GONE);
        clicks(ctx, v, false);
        return v;
    }

    /** 2. 오늘(검은 판) · 내일(초록) */
    static RemoteViews medium(Context ctx, Bundle o) {
        RemoteViews v = layout(ctx, R.layout.widget_medium);
        float w = width(o, 342), k = scale(w / 342f, height(o, 162) / 162f, 1.35f), room = w / 2 - 32;
        boolean in = !ShiftStore.who(ctx).isEmpty();
        float[] f = {15, 13, 36, 18, 15, 15};
        day(v, A, "오늘", date(Calendar.getInstance()), in ? info(ctx, ShiftStore.lookup(ctx, Dates.ymd(Calendar.getInstance()))) : null, f, k, room);
        day(v, B, "내일", date(Dates.plusDays(1)), in ? info(ctx, ShiftStore.lookup(ctx, Dates.ymd(Dates.plusDays(1)))) : null, f, k, room);
        clicks(ctx, v, true);
        return v;
    }

    private static String md(Calendar c) { return (c.get(Calendar.MONTH) + 1) + "/" + c.get(Calendar.DAY_OF_MONTH); }

    /** 3. 이번 주: 낮고 넓으면 요일마다 세로 한 칸, 길게 늘이면 하루에 한 줄 */
    static RemoteViews week(Context ctx, Bundle o) { return height(o, 190) < 270 ? weekColumns(ctx, o) : weekRows(ctx, o); }

    private static RemoteViews weekColumns(Context ctx, Bundle o) {
        RemoteViews v = layout(ctx, R.layout.widget_week_cols);
        float w = width(o, 342), cw = (w - 20) / 7f, k = scale(cw / 45f, (height(o, 190) - 54) / 122f, 1.25f);
        ShiftStore.Book book = new ShiftStore.Book(ctx);
        String today = Dates.ymd(Calendar.getInstance());
        Calendar c = Calendar.getInstance();
        c.add(Calendar.DAY_OF_MONTH, -col(c));
        String from = md(c), to = "";
        v.removeAllViews(R.id.cal_rows);
        for (int i = 0; i < 7; i++) {
            String key = Dates.ymd(c);
            to = md(c);
            Info d = info(ctx, book.get(key));
            RemoteViews x = layout(ctx, R.layout.widget_week_cell);
            put(x, R.id.c_dow, HEAD[i], 12 * k, 99);
            x.setTextColor(R.id.c_dow, i == 6 ? RED : INK);
            put(x, R.id.c_date, String.valueOf(c.get(Calendar.DAY_OF_MONTH)), 12 * k, 99);
            put(x, R.id.c_route, d.work ? d.route : d.note, (d.work ? 17 : 14) * k, cw - 3);
            x.setTextColor(R.id.c_route, d.work ? INK : GRAY);
            put(x, R.id.c_seq, d.seq, 11.5f * k, cw - 3);
            put(x, R.id.c_start, d.start, 16 * k, cw - 3);
            put(x, R.id.c_place, shortPlace(d.place), 12 * k, cw - 3);
            put(x, R.id.c_swap, d.swap, 14 * k, cw - 3);
            put(x, R.id.c_bus, d.bus, 11.5f * k, cw - 3);
            if (key.equals(today)) x.setInt(R.id.c_root, "setBackgroundResource", R.drawable.w_today);
            v.addView(R.id.cal_rows, x);
            c.add(Calendar.DAY_OF_MONTH, 1);
        }
        title(ctx, v, "이번 주", from + " ~ " + to);
        return v;
    }

    private static RemoteViews weekRows(Context ctx, Bundle o) {
        RemoteViews v = layout(ctx, R.layout.widget_week);
        float w = width(o, 342), k = scale(w / 342f, (height(o, 358) - 72) / 7f / 41f, 1.25f);
        ShiftStore.Book book = new ShiftStore.Book(ctx);
        String today = Dates.ymd(Calendar.getInstance());
        Calendar c = Calendar.getInstance();
        c.add(Calendar.DAY_OF_MONTH, -col(c));
        String from = md(c), to = "";
        v.removeAllViews(R.id.cal_rows);
        for (int i = 0; i < 7; i++) {
            String key = Dates.ymd(c);
            to = md(c);
            Info d = info(ctx, book.get(key));
            RemoteViews x = layout(ctx, R.layout.widget_week_row);
            put(x, R.id.r_dow, HEAD[i], 15 * k, 99);
            x.setTextColor(R.id.r_dow, i == 6 ? RED : INK);
            put(x, R.id.r_date, String.valueOf(c.get(Calendar.DAY_OF_MONTH)), 13 * k, 99);
            put(x, R.id.r_name, d.work ? d.name() : d.note, 15 * k, 0.30f * w);
            x.setTextColor(R.id.r_name, d.work ? INK : GRAY);
            put(x, R.id.r_bus, d.bus, 13 * k, 99);
            put(x, R.id.r_start, d.start, 20 * k, 0.27f * w);
            put(x, R.id.r_place, d.place, 13 * k, 0.27f * w);
            put(x, R.id.r_swap, d.swap, 15 * k, 99);
            put(x, R.id.r_word, d.swap.isEmpty() ? "" : "교대", 12 * k, 99);
            if (key.equals(today)) x.setInt(R.id.r_root, "setBackgroundResource", R.drawable.w_today);
            v.addView(R.id.cal_rows, x);
            c.add(Calendar.DAY_OF_MONTH, 1);
        }
        title(ctx, v, "이번 주", from + " ~ " + to);
        return v;
    }

    private static void title(Context ctx, RemoteViews v, String t, String note) {
        boolean in = !ShiftStore.who(ctx).isEmpty();
        v.setTextViewText(R.id.cal_title, in ? t : "앱을 열어 로그인해 주세요");
        v.setTextViewText(R.id.cal_note, in ? note : "");
        clicks(ctx, v, true);
    }

    /** 4. 이번 달 달력 */
    static RemoteViews month(Context ctx, Bundle o) {
        RemoteViews v = layout(ctx, R.layout.widget_month);
        ShiftStore.Book book = new ShiftStore.Book(ctx);
        String today = Dates.ymd(Calendar.getInstance());
        Calendar c = Calendar.getInstance();
        int month = c.get(Calendar.MONTH), last = c.getActualMaximum(Calendar.DAY_OF_MONTH);
        c.set(Calendar.DAY_OF_MONTH, 1);
        int lead = col(c), rows = (lead + last + 6) / 7;
        float w = width(o, 342), cw = (w - 24) / 7f, ch = (height(o, 554) - 78) / rows;
        // 칸이 낮으면 순번 줄, 그다음 차량 줄을 빼서 시작·출발지·교대는 늘 보이게 한다
        boolean seq = ch >= 74, bus = ch >= 60;
        float k = scale(cw / 45f, ch / (seq ? 95f : bus ? 75f : 60f), 1.25f);
        c.add(Calendar.DAY_OF_MONTH, -lead);
        v.removeAllViews(R.id.cal_rows);
        for (int r = 0; r < rows; r++) {
            RemoteViews line = layout(ctx, R.layout.widget_month_row);
            for (int i = 0; i < 7; i++) {
                RemoteViews x = layout(ctx, R.layout.widget_month_cell);
                if (c.get(Calendar.MONTH) == month) {
                    String key = Dates.ymd(c);
                    Info d = info(ctx, book.get(key));
                    put(x, R.id.c_date, String.valueOf(c.get(Calendar.DAY_OF_MONTH)), 10.5f * k, cw);
                    x.setTextColor(R.id.c_date, i == 6 ? RED : GRAY);
                    put(x, R.id.c_route, d.work ? d.route : "미등록".equals(d.note) ? "" : d.note, 12.5f * k, cw * 0.64f);
                    x.setTextColor(R.id.c_route, d.work ? INK : GRAY);
                    put(x, R.id.c_seq, seq ? d.seq : "", 11 * k, cw);
                    put(x, R.id.c_start, d.start, 15 * k, cw - 2);
                    put(x, R.id.c_place, shortPlace(d.place), 11 * k, cw - 2);
                    put(x, R.id.c_swap, d.swap, 13 * k, cw - 2);
                    put(x, R.id.c_bus, bus ? d.bus : "", 11 * k, cw);
                    if (key.equals(today)) x.setInt(R.id.c_root, "setBackgroundResource", R.drawable.w_today);
                }
                line.addView(R.id.cal_row, x);
                c.add(Calendar.DAY_OF_MONTH, 1);
            }
            v.addView(R.id.cal_rows, line);
        }
        title(ctx, v, (month + 1) + "월", "");
        return v;
    }

    /** 주간·월간 위젯이 홈 화면에 있으면, 보여 줄 날들의 시간표를 미리 받아 둔다. 별도 스레드에서 */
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
}
