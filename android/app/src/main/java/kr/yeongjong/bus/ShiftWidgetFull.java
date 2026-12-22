package kr.yeongjong.bus;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;

/** 제일 큰 위젯: 위에 이번 주 일정, 아래에 시간 카운트 */
public class ShiftWidgetFull extends AppWidgetProvider {
    @Override
    public void onReceive(final Context ctx, final Intent intent) {
        final boolean net = AppWidgetManager.ACTION_APPWIDGET_UPDATE.equals(intent.getAction());
        if (!net && !AppWidgetManager.ACTION_APPWIDGET_OPTIONS_CHANGED.equals(intent.getAction())) return;
        final PendingResult pr = goAsync();
        new Thread(() -> {
            try { if (net) Sync.runAll(ctx); else ShiftWidget.redraw(ctx); } finally { pr.finish(); }
        }).start();
    }
}
