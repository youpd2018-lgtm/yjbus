package kr.yeongjong.bus;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;

/** 작은 위젯(3×1 칸): 오늘 노선·순번, 시작·교대 시간, 내일 근무를 작은 글씨로 */
public class ShiftWidgetSmall extends AppWidgetProvider {
    @Override
    public void onReceive(final Context ctx, final Intent intent) {
        if (!AppWidgetManager.ACTION_APPWIDGET_UPDATE.equals(intent.getAction())) return;
        final PendingResult pr = goAsync();
        new Thread(() -> {
            try { Sync.runAll(ctx); } finally { pr.finish(); }
        }).start();
    }
}
