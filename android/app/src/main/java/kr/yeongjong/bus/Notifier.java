package kr.yeongjong.bus;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Calendar;

/** 알림 만들기: 중요 알림(소리·화면 위 팝업)과 운행 중 알림(잠금 화면에 보이는 조용한 알림) */
final class Notifier {
    static final String CH_ALERT = "alert";
    static final String CH_RUN = "run";
    static final int ID_RUN = 100, ID_HOUR = 101, ID_SHIFT = 102, ID_NOTICE = 103;

    static void channels(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        NotificationChannel a = new NotificationChannel(CH_ALERT, "중요 알림", NotificationManager.IMPORTANCE_HIGH);
        a.setDescription("첫 운행 1시간 전, 근무표 변경, 새 공고");
        a.enableVibration(true);
        nm.createNotificationChannel(a);
        NotificationChannel r = new NotificationChannel(CH_RUN, "운행 중 안내", NotificationManager.IMPORTANCE_LOW);
        r.setDescription("잠금 화면에 다음 출발·포인트 시간을 보여 줍니다");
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
            Notification n = builder(c, CH_ALERT).setContentTitle(title).setContentText(text)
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

    /** 새 공고가 올라왔는지 확인(별도 스레드) */
    static void checkNotices(Context c) {
        HttpURLConnection h = null;
        try {
            h = (HttpURLConnection) new URL("https://youpd2018-lgtm.github.io/yjbus/data/notices/index.json?r=" + (System.currentTimeMillis() / 300000L)).openConnection();
            h.setConnectTimeout(10000); h.setReadTimeout(15000);
            if (h.getResponseCode() != 200) return;
            StringBuilder sb = new StringBuilder();
            try (BufferedReader r = new BufferedReader(new InputStreamReader(h.getInputStream(), StandardCharsets.UTF_8))) {
                char[] b = new char[8192]; int n;
                while ((n = r.read(b)) > 0) sb.append(b, 0, n);
            }
            JSONArray items = new JSONObject(sb.toString()).optJSONArray("items");
            if (items == null || items.length() == 0) return;
            JSONObject top = items.getJSONObject(0);
            String key = top.optString("date") + "|" + top.optString("title");
            SharedPreferences sp = c.getSharedPreferences("yj", Context.MODE_PRIVATE);
            String seen = sp.getString("notice_seen", null);
            sp.edit().putString("notice_seen", key).apply();
            if (seen != null && !seen.equals(key)) alert(c, ID_NOTICE, "새 공고", top.optString("title"));
        } catch (Exception ignored) {
        } finally { if (h != null) h.disconnect(); }
    }
}
