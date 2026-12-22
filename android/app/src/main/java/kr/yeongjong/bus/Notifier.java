package kr.yeongjong.bus;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;


import java.util.Calendar;

/** 알림 만들기: 중요 알림(소리·화면 위 팝업)과 운행 중 알림(잠금 화면에 보이는 조용한 알림) */
final class Notifier {
    static final String CH_ALERT = "alert";
    static final String CH_RUN = "run2";
    static final int ID_RUN = 100, ID_HOUR = 101, ID_SHIFT = 102;

    static void channels(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        NotificationChannel a = new NotificationChannel(CH_ALERT, "중요 알림", NotificationManager.IMPORTANCE_HIGH);
        a.setDescription("첫 운행 1시간 전, 근무표 변경, 관리자 알림");
        a.enableVibration(true);
        nm.createNotificationChannel(a);
        NotificationChannel r = new NotificationChannel(CH_RUN, "잠금 화면 근무 카운트", NotificationManager.IMPORTANCE_DEFAULT);
        // 등급이 LOW(조용한 알림)면 잠금 화면에서 숨기는 폰이 있다. 등급은 보통으로 두고 소리와 진동만 끈다
        r.setSound(null, null);
        r.enableVibration(false);
        if (nm.getNotificationChannel("run") != null) nm.deleteNotificationChannel("run");   // 예전 등급의 채널
        r.setDescription("잠금 화면에 오늘 근무와 다음 회차 출발까지 남은 시간을 보여 줍니다");
        r.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        r.setShowBadge(false);
        nm.createNotificationChannel(r);
    }

    static PendingIntent openApp(Context c) {
        return PendingIntent.getActivity(c, 0,
            new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    @SuppressWarnings("deprecation")
    static Notification.Builder builder(Context c, String channel) {
        channels(c);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, channel) : new Notification.Builder(c);
        b.setSmallIcon(R.drawable.ic_stat);
        b.setContentIntent(openApp(c));
        b.setVisibility(Notification.VISIBILITY_PUBLIC);
        if (Build.VERSION.SDK_INT < 26) {
            b.setPriority(CH_ALERT.equals(channel) ? Notification.PRIORITY_HIGH : Notification.PRIORITY_LOW);
            if (CH_ALERT.equals(channel)) b.setDefaults(Notification.DEFAULT_ALL);
        }
        return b;
    }

    static void alert(Context c, int id, String title, String text) {
        try {
            // 이 알림을 지우면 폰이 묶음째 지워 근무 카운트도 사라질 수 있어, 지울 때 카운트를 다시 띄운다
            PendingIntent gone = PendingIntent.getBroadcast(c, 3, new Intent(c, AlarmReceiver.class).setAction(Alarms.ACT_SHOW),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            Notification n = builder(c, CH_ALERT).setGroup("alert").setDeleteIntent(gone).setContentTitle(title).setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text)).setAutoCancel(true).build();
            c.getSystemService(NotificationManager.class).notify(id, n);
        } catch (Exception ignored) { }
    }

    static void shiftChanged(Context c) {
        Calendar t = Calendar.getInstance();
        Calendar n = Dates.plusDays(1);
        ShiftStore.Day a = ShiftStore.lookup(c, Dates.ymd(t)), b = ShiftStore.lookup(c, Dates.ymd(n));
        alert(c, ID_SHIFT, "근무표가 바뀌었어요",
            "오늘 " + brief(a) + "\n내일 " + brief(b));
    }

    static String brief(ShiftStore.Day d) {
        if (d.off) return "휴무";
        if (d.empty) return "근무표 없음";
        String s = (d.route + " " + d.seq).trim();
        return d.time.isEmpty() ? s : s + " · " + d.time;
    }
}
