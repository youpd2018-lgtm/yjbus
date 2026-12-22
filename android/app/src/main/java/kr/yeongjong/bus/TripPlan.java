package kr.yeongjong.bus;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;

/** 내 오늘/내일 회차(포인트 시간) 계산. 웹 앱(script_local_alarm.js)과 같은 규칙: 오전=첫 회차~교대(노란색) 회차, 오후=교대 다음~마지막 */
final class TripPlan {
    private static final String BASE = "https://youpd2018-lgtm.github.io/yjbus/data/timetable/tt/";
    private static final long MAX_AGE = 6L * 3600 * 1000;

    /** 한 회차의 포인트 시간(분, 자정 기준, 없으면 -1)과 장소 */
    static final class Trip {
        int[] t = {-1, -1, -1};
        String[] place = {"", "", ""};
        long dayStart;
        int no;   // 회차 번호(1부터)
        int first() { for (int i = 0; i < 3; i++) if (t[i] >= 0) return t[i]; return -1; }
        int last() { for (int i = 2; i >= 0; i--) if (t[i] >= 0) return t[i]; return -1; }
        int mid() { return (t[0] >= 0 && t[1] >= 0 && t[2] >= 0) ? t[1] : -1; }
        long depAt() { return dayStart + first() * 60000L; }
        long endAt() { return dayStart + last() * 60000L; }
    }

    /** 시간표에서 한 지점 */
    static final class Point {
        long at;
        String kind, place;
    }

    private static File cacheFile(Context c, String name) {
        return new File(c.getFilesDir(), "tt_" + Integer.toHexString(name.hashCode()) + ".json");
    }

    private static String read(File f) {
        try (BufferedReader r = new BufferedReader(new InputStreamReader(new FileInputStream(f), StandardCharsets.UTF_8))) {
            StringBuilder sb = new StringBuilder();
            char[] b = new char[8192]; int n;
            while ((n = r.read(b)) > 0) sb.append(b, 0, n);
            return sb.toString();
        } catch (Exception e) { return null; }
    }

    private static String load(Context c, String name, boolean net) {
        File f = cacheFile(c, name);
        boolean fresh = f.exists() && System.currentTimeMillis() - f.lastModified() < MAX_AGE;
        if (net && !fresh) {
            HttpURLConnection h = null;
            try {
                String url = BASE + URLEncoder.encode(name, "UTF-8").replace("+", "%20") + ".json";
                h = (HttpURLConnection) new URL(url).openConnection();
                h.setConnectTimeout(10000); h.setReadTimeout(15000);
                if (h.getResponseCode() == 200) {
                    StringBuilder sb = new StringBuilder();
                    try (BufferedReader r = new BufferedReader(new InputStreamReader(h.getInputStream(), StandardCharsets.UTF_8))) {
                        char[] b = new char[8192]; int n;
                        while ((n = r.read(b)) > 0) sb.append(b, 0, n);
                    }
                    new JSONObject(sb.toString());
                    try (FileOutputStream o = new FileOutputStream(f)) { o.write(sb.toString().getBytes(StandardCharsets.UTF_8)); }
                }
            } catch (Exception ignored) {
            } finally { if (h != null) h.disconnect(); }
        }
        return f.exists() ? read(f) : null;
    }

    private static int toMin(String s) {
        if (s == null) return -1;
        s = s.trim();
        if (s.length() < 4 || s.indexOf(':') < 1) return -1;
        try {
            int i = s.indexOf(':');
            return Integer.parseInt(s.substring(0, i)) * 60 + Integer.parseInt(s.substring(i + 1, Math.min(i + 3, s.length())));
        } catch (Exception e) { return -1; }
    }

    /** date 날짜의 내 회차 목록. net=true면 시간표를 인터넷에서 새로 받음(별도 스레드에서만) */
    static List<Trip> forDate(Context c, String date, boolean net) {
        List<Trip> out = new ArrayList<>();
        ShiftStore.Day d = ShiftStore.lookup(c, date);
        if (d.off || d.empty || d.routeFull.isEmpty() || d.seq.isEmpty()) return out;
        if (!"정상".equals(d.workType.trim()) && !"대타".equals(d.workType.trim())) return out;
        String json = load(c, d.routeFull + "_" + d.seq, net);
        if (json == null) return out;
        try {
            JSONArray rounds = new JSONObject(json).getJSONArray("rounds");
            int n = rounds.length();
            if (n == 0) return out;
            int yellow = -1;
            for (int i = 0; i < n && yellow < 0; i++) {
                JSONObject r = rounds.getJSONObject(i);
                for (int k = 1; k <= 3; k++) if ("yellow".equals(r.optString("c" + k))) { yellow = i; break; }
            }
            if (yellow < 0 && n >= 3) yellow = 2;
            boolean am = d.time.contains("오전");
            int from, to;
            if (am) { from = 0; to = yellow < 0 ? n - 1 : yellow; }
            else { from = yellow < 0 ? 0 : yellow + 1; if (from >= n) from = Math.max(yellow, 0); to = n - 1; }
            long ds = Dates.dayStart(date);
            int prev = -1;
            for (int i = from; i <= to; i++) {
                JSONObject r = rounds.getJSONObject(i);
                JSONArray pl = r.optJSONArray("places");
                Trip t = new Trip();
                t.dayStart = ds;
                t.no = i + 1;
                for (int k = 0; k < 3; k++) {
                    t.t[k] = toMin(r.optString("time" + (k + 1)));
                    if (t.t[k] >= 0) {
                        if (prev >= 0 && t.t[k] < prev - 120) t.t[k] += 1440;   // 자정을 넘긴 시간(웹 화면과 같은 규칙)
                        prev = t.t[k];
                    }
                    if (pl != null && k < pl.length()) t.place[k] = pl.optString(k);
                }
                if (t.first() >= 0) out.add(t);
            }
        } catch (Exception ignored) { }
        return out;
    }

    /** 메인 화면과 같은 규칙의 시작·종료·교대(노란색) 시간(화면에 보이는 글자 그대로). 없으면 빈 문자열 */
    static final class Summary { String start = "", end = "", handover = "", place = ""; }

    private static String firstTime(JSONObject r) {
        for (int k = 1; k <= 3; k++) { String v = r.optString("time" + k).trim(); if (!v.isEmpty()) return v; }
        return "";
    }

    /** 그 회차가 출발하는 곳(첫 시간이 적힌 칸의 장소) */
    private static String firstPlace(JSONObject r) {
        JSONArray pl = r.optJSONArray("places");
        for (int k = 1; k <= 3; k++) if (!r.optString("time" + k).trim().isEmpty()) return pl == null ? "" : pl.optString(k - 1).trim();
        return "";
    }

    private static String lastTime(JSONObject r) {
        for (int k = 3; k >= 1; k--) { String v = r.optString("time" + k).trim(); if (!v.isEmpty()) return v; }
        return "";
    }

    static Summary summary(Context c, String date) { return summary(c, ShiftStore.lookup(c, date)); }

    static Summary summary(Context c, ShiftStore.Day d) {
        Summary out = new Summary();
        if (d.off || d.empty || d.routeFull.isEmpty() || d.seq.isEmpty()) return out;
        String json = load(c, d.routeFull + "_" + d.seq, false);
        if (json == null) return out;
        try {
            JSONArray rounds = new JSONObject(json).getJSONArray("rounds");
            int n = rounds.length();
            if (n == 0) return out;
            int yi = -1; String yt = "";
            for (int i = 0; i < n && yi < 0; i++) {
                JSONObject r = rounds.getJSONObject(i);
                for (int k = 1; k <= 3; k++) if ("yellow".equals(r.optString("c" + k))) { yi = i; yt = r.optString("time" + k).trim(); break; }
            }
            if (yi < 0 && n >= 3) { yi = 2; yt = lastTime(rounds.getJSONObject(2)); }
            out.handover = yt;
            if (d.time.contains("오전")) {
                out.start = firstTime(rounds.getJSONObject(0));
                out.place = firstPlace(rounds.getJSONObject(0));
                out.end = yt;
            } else {
                int ps = yi + 1;
                JSONObject first = ps < n ? rounds.getJSONObject(ps) : yi >= 0 ? rounds.getJSONObject(yi) : null;
                if (first != null) { out.start = firstTime(first); out.place = firstPlace(first); }
                out.end = lastTime(rounds.getJSONObject(n - 1));
            }
        } catch (Exception ignored) { }
        return out;
    }

    /** 잠금 화면에 보여 줄 오늘 근무의 지금 상태. 메인 화면의 카운트와 같은 규칙 */
    static final class Now {
        ShiftStore.Day day;
        Summary sum;
        long showFrom, endAt, target;   // target: 세고 있는 시각(운행 중이면 0)
        long handAt;                    // 오후 근무의 교대 시각(없으면 0)
        String label = "";
        boolean active(long now) { return now >= showFrom && now < endAt + 90000L; }
    }

    static final long SHOW_LEAD = 2 * 3600000L;   // 근무(오후는 교대) 2시간 전부터 보인다

    /** 오늘 근무. 자정을 넘겨 운행 중이면 어제 근무. 근무가 없으면 null */
    static Now now(Context c, long now) {
        Now a = nowOf(c, Dates.ymd(Dates.plusDays(-1)), now);
        return a != null && a.active(now) ? a : nowOf(c, Dates.ymd(Dates.plusDays(0)), now);
    }

    static Now nowOf(Context c, String date, long now) {
        List<Trip> trips = forDate(c, date, false);
        if (trips.isEmpty()) return null;
        Now n = new Now();
        n.day = ShiftStore.lookup(c, date);
        n.sum = summary(c, n.day);
        Trip first = trips.get(0);
        int hand = toMin(n.sum.handover);
        if (!n.day.time.contains("오전") && hand >= 0) {
            long at = first.dayStart + hand * 60000L;
            if (at < first.depAt()) n.handAt = at;
        }
        n.showFrom = (n.handAt > 0 ? n.handAt : first.depAt()) - SHOW_LEAD;
        n.endAt = trips.get(trips.size() - 1).endAt();
        if (now < n.handAt) { n.target = n.handAt; n.label = "교대까지 남은 시간"; return n; }
        for (Trip t : trips) {
            if (now < t.depAt()) { n.target = t.depAt(); n.label = t.no + "회차 출발까지 남은 시간"; return n; }
            if (now < t.endAt()) { n.label = t.no + "회차"; return n; }
        }
        return n;   // 마지막 회차까지 끝남: label 이 비어 있다
    }

    /** 오늘 + 내일 회차 */
    static List<Trip> upcoming(Context c, boolean net) {
        List<Trip> all = new ArrayList<>();
        all.addAll(forDate(c, Dates.ymd(Dates.plusDays(0)), net));
        all.addAll(forDate(c, Dates.ymd(Dates.plusDays(1)), net));
        return all;
    }

    static void prefetch(Context c) { upcoming(c, true); }

    /** 이 근무의 시간표를 인터넷에서 받아 둔다(이미 새것이면 받지 않음) */
    static void prefetch(Context c, ShiftStore.Day d) {
        if (!d.off && !d.empty && !d.routeFull.isEmpty() && !d.seq.isEmpty()) load(c, d.routeFull + "_" + d.seq, true);
    }

    /** 회차의 포인트(출발·기점·도착)들 */
    static List<Point> points(List<Trip> trips) {
        List<Point> out = new ArrayList<>();
        for (Trip t : trips) {
            int f = t.first(), l = t.last();
            for (int k = 0; k < 3; k++) {
                if (t.t[k] < 0) continue;
                Point p = new Point();
                p.at = t.dayStart + t.t[k] * 60000L;
                p.kind = t.t[k] == f ? "출발" : (t.t[k] == l ? "도착" : "기점");
                p.place = t.place[k];
                out.add(p);
            }
        }
        return out;
    }

    /** 지금 이후 첫 포인트(없으면 null) */
    static Point nextPoint(List<Point> pts, long now) {
        Point best = null;
        for (Point p : pts) if (p.at > now && (best == null || p.at < best.at)) best = p;
        return best;
    }
}
