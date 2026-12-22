package kr.yeongjong.bus;

import android.content.Context;

/** 서버(GitHub) 최신 자료 받기 + 알람 다시 맞추기 + 위젯 다시 그리기. 반드시 별도 스레드에서 */
final class Sync {
    static void runAll(Context c) {
        try {
            ShiftStore.fetchRemote(c);
            TripPlan.prefetch(c);
            CalendarViews.prefetch(c);
        } catch (Exception ignored) { }
        Alarms.scheduleAll(c);
        ShiftWidget.redraw(c);
    }

    static void async(final Context c) {
        new Thread(() -> runAll(c)).start();
    }
}
