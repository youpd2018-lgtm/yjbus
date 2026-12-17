package kr.yeongjong.bus;

import java.util.Calendar;
import java.util.Locale;

final class Dates {
    static final String[] DOW = {"일", "월", "화", "수", "목", "금", "토"};

    static String ymd(Calendar c) {
        return String.format(Locale.KOREA, "%04d-%02d-%02d", c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH));
    }

    static String md(Calendar c) {
        return String.format(Locale.KOREA, "%d/%d(%s)", c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH), DOW[c.get(Calendar.DAY_OF_WEEK) - 1]);
    }

    static String hm(long ms) {
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(ms);
        return String.format(Locale.KOREA, "%02d:%02d", c.get(Calendar.HOUR_OF_DAY), c.get(Calendar.MINUTE));
    }

    /** yyyy-MM-dd 의 그날 0시(밀리초) */
    static long dayStart(String ymd) {
        String[] p = ymd.split("-");
        Calendar c = Calendar.getInstance();
        c.clear();
        c.set(Integer.parseInt(p[0]), Integer.parseInt(p[1]) - 1, Integer.parseInt(p[2]), 0, 0, 0);
        return c.getTimeInMillis();
    }

    static Calendar plusDays(int n) {
        Calendar c = Calendar.getInstance();
        c.add(Calendar.DAY_OF_MONTH, n);
        return c;
    }
}
