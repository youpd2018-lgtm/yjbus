package kr.yeongjong.bus;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;

/** 작은 위젯: 오늘(크게)과 내일(작게) */
public class ShiftWidgetSmall extends AppWidgetProvider {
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
