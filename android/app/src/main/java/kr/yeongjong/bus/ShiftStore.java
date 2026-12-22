package kr.yeongjong.bus;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Calendar;

/** 위젯이 쓰는 근무 정보 보관·조회. 앱 화면에서 읽어 온 값(snapshot) + GitHub 근무표(remote). */
final class ShiftStore {
    private static final String PREF = "yj";
    private static final String BASE = "https://youpd2018-lgtm.github.io/yjbus/data/roster/history/drivers/";

    /** 하루치 근무. off=휴무, empty=근무표 없음 */
    static final class Day {
        boolean off, empty;
        String route = "", routeFull = "", seq = "", time = "", bus = "", workType = "";
    }

    private static SharedPreferences sp(Context c) { return c.getSharedPreferences(PREF, Context.MODE_PRIVATE); }

    /** 메인 화면 카운트 상자 글자(앱이 화면에서 내려갈 때 받아 둔 것) */
    static String cdLabel(Context c) { return sp(c).getString("cd_label", ""); }

    /** 메인 화면 카운트가 가리키던 끝 시각(밀리초). 없거나 이미 지났으면 0 */
    static long cdTarget(Context c) {
        String v = sp(c).getString("cd_value", "");
        long at = sp(c).getLong("cd_at", 0);
        if (v.isEmpty() || at == 0) return 0;
        String[] p = v.split(":");
        try {
            long sec = 0;
            for (String x : p) sec = sec * 60 + Long.parseLong(x.trim());
            long target = at + sec * 1000L;
            return target > System.currentTimeMillis() ? target : 0;
        } catch (Exception e) { return 0; }
    }

    static void savePushToken(Context c, String t) { sp(c).edit().putString("pushToken", t).apply(); }
    static String pushToken(Context c) { return sp(c).getString("pushToken", ""); }

    static boolean sfxOn(Context c) { return sp(c).getBoolean("sfx", true); }

    /** 오늘·내일 근무를 한 줄로 요약(바뀌었는지 비교용) */
    static String signature(Context c) {
        Calendar t = Calendar.getInstance();
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 3; i++) {
            Day d = lookup(c, Dates.ymd(t));
            sb.append(d.off ? "휴무" : d.empty ? "없음" : d.route + " " + d.seq + " " + d.time + " " + d.bus).append('|');
            t.add(Calendar.DAY_OF_MONTH, 1);
        }
        return sb.toString();
    }

    static String who(Context c) { return sp(c).getString("who", ""); }

    static void saveSnapshot(Context c, String json) {
        try {
            JSONObject o = new JSONObject(json);
            String who = o.optString("who", "");
            if (who.isEmpty()) return;
            SharedPreferences.Editor e = sp(c).edit();
            String old = sp(c).getString("who", "");
            if (!old.equals(who)) e.remove("remote");
            JSONObject cd = o.optJSONObject("cd");
            if (cd != null) e.putString("cd_label", cd.optString("label")).putString("cd_value", cd.optString("value")).putLong("cd_at", System.currentTimeMillis());
            e.putString("who", who).putString("snapshot", json).putBoolean("sfx", o.optBoolean("sfx", true)).apply();
        } catch (Exception ignored) { }
    }

    /** GitHub 의 내 근무 파일을 받아 보관(네트워크, 별도 스레드에서 호출) */
    static void fetchRemote(Context c) {
        String who = who(c);
        if (who.isEmpty()) return;
        HttpURLConnection h = null;
        try {
            boolean hadRemote = who.equals(sp(c).getString("remote_who", ""));
            String before = hadRemote ? signature(c) : null;
            String url = BASE + URLEncoder.encode(who, "UTF-8").replace("+", "%20") + ".json?r=" + (System.currentTimeMillis() / 300000L);
            h = (HttpURLConnection) new URL(url).openConnection();
            h.setConnectTimeout(10000);
            h.setReadTimeout(15000);
            if (h.getResponseCode() != 200) return;
            StringBuilder sb = new StringBuilder();
            try (BufferedReader r = new BufferedReader(new InputStreamReader(h.getInputStream(), StandardCharsets.UTF_8))) {
                char[] buf = new char[8192]; int n;
                while ((n = r.read(buf)) > 0) sb.append(buf, 0, n);
            }
            new JSONObject(sb.toString()); // 형식 확인
            sp(c).edit().putString("remote", sb.toString()).putString("remote_who", who).apply();
            if (before != null && !before.equals(signature(c))) Notifier.shiftChanged(c);
        } catch (Exception ignored) {
        } finally { if (h != null) h.disconnect(); }
    }

    /** date: yyyy-MM-dd. 규칙: 앱에서 직접 고친 근무 > GitHub 근무표 > 앱 화면에 있던 값 */
    static Day lookup(Context c, String date) { return new Book(c).get(date); }

    /** 근무 자료를 한 번만 읽어 두고 여러 날짜를 보는 용도(주간·월간 위젯) */
    static final class Book {
        private JSONObject snap, remote;
        Book(Context c) {
            try { snap = new JSONObject(sp(c).getString("snapshot", "{}")).optJSONObject("days"); } catch (Exception ignored) { }
            try {
                if (who(c).equals(sp(c).getString("remote_who", "")))
                    remote = new JSONObject(sp(c).getString("remote", "{}"));
            } catch (Exception ignored) { }
        }
        Day get(String date) { return find(snap, remote, date); }
    }

    private static Day find(JSONObject snap, JSONObject remote, String date) {
        Day d = new Day();
        JSONObject s = snap == null ? null : snap.optJSONObject(date);
        if (s != null && s.optBoolean("edit")) return fill(d, s);

        if (remote != null) {
            JSONObject days = remote.optJSONObject("days");
            JSONObject r = days == null ? null : days.optJSONObject(date);
            if (r != null) return fill(d, r);
            JSONArray reg = remote.optJSONArray("reg");
            if (reg != null) for (int i = 0; i < reg.length(); i++)
                if (date.equals(reg.optString(i))) { d.off = true; return d; }
        }
        if (s != null) return fill(d, s);
        d.empty = true;
        return d;
    }

    private static String clean(String v) { return v == null || "-".equals(v) ? "" : v; }

    private static Day fill(Day d, JSONObject o) {
        if ("휴무".equals(o.optString("workType"))) { d.off = true; return d; }
        d.routeFull = clean(o.optString("route"));
        d.workType = o.optString("workType");
        d.route = d.routeFull.replaceAll("\\(.*?\\)", "");
        d.seq = clean(o.optString("seq"));
        d.time = clean(o.optString("time"));
        d.bus = clean(o.optString("busNo"));
        if (d.route.isEmpty() && d.seq.isEmpty()) d.empty = true;
        return d;
    }
}
