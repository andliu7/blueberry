package dev.andliu.blueberry.widgets;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

/**
 * What the widget draws, decided from WidgetData (src/native/contracts.ts) and
 * the clock. Pure: no Android imports, so the JVM unit tests drive it.
 *
 *  - EMPTY: the app has never written (or wrote garbage). Dashes and a note.
 *  - FRESH: written within a day. Numbers as written.
 *  - STALE: older than a day. Numbers greyed, "Open Blueberry to refresh".
 *
 * Focus minutes are "today" minutes, so a write from an earlier local day shows
 * 0 even while it is still fresh (a session at 23:50, looked at at 00:10).
 */
public final class WidgetModel {

    public enum State { EMPTY, FRESH, STALE }

    public static final long STALE_AFTER_MS = 24L * 60 * 60 * 1000;
    public static final String DEFAULT_MOOD = "calm";

    public final State state;
    public final int streak;
    public final int cardsDue;
    public final int focusMinutesToday;
    /** One of happy, calm, sleepy, proud, worried. */
    public final String bloomMood;

    private WidgetModel(State state, int streak, int cardsDue, int focusMinutesToday, String bloomMood) {
        this.state = state;
        this.streak = streak;
        this.cardsDue = cardsDue;
        this.focusMinutesToday = focusMinutesToday;
        this.bloomMood = bloomMood;
    }

    public static WidgetModel empty() {
        return new WidgetModel(State.EMPTY, 0, 0, 0, DEFAULT_MOOD);
    }

    /**
     * @param raw the parsed fields, or null when nothing readable is stored
     * @param nowMs epoch ms
     * @param zone the phone's zone, for "today"
     */
    public static WidgetModel from(Raw raw, long nowMs, ZoneId zone) {
        if (raw == null || raw.version != 1 || raw.updatedAt <= 0) return empty();
        long age = nowMs - raw.updatedAt;
        State state = age > STALE_AFTER_MS ? State.STALE : State.FRESH;
        boolean sameDay = localDay(raw.updatedAt, zone).equals(localDay(nowMs, zone));
        return new WidgetModel(
            state,
            count(raw.streak),
            count(raw.cardsDue),
            sameDay ? count(raw.focusMinutesToday) : 0,
            // A stale mood is a guess about yesterday; Bloom just rests.
            state == State.STALE ? DEFAULT_MOOD : mood(raw.bloomMood));
    }

    /** Unknown or missing moods draw calm, so a newer app never breaks an older widget. */
    public static String mood(String m) {
        if (m == null) return DEFAULT_MOOD;
        switch (m) {
            case "happy":
            case "calm":
            case "sleepy":
            case "proud":
            case "worried":
                return m;
            default:
                return DEFAULT_MOOD;
        }
    }

    static int count(double n) {
        if (Double.isNaN(n) || n <= 0) return 0;
        if (n >= Integer.MAX_VALUE) return Integer.MAX_VALUE;
        return (int) Math.floor(n);
    }

    static LocalDate localDay(long ms, ZoneId zone) {
        return Instant.ofEpochMilli(ms).atZone(zone).toLocalDate();
    }

    /** The JSON fields as read, before any judgement. */
    public static final class Raw {
        public final int version;
        public final double streak;
        public final double cardsDue;
        public final double focusMinutesToday;
        public final String bloomMood;
        public final long updatedAt;

        public Raw(int version, double streak, double cardsDue, double focusMinutesToday, String bloomMood, long updatedAt) {
            this.version = version;
            this.streak = streak;
            this.cardsDue = cardsDue;
            this.focusMinutesToday = focusMinutesToday;
            this.bloomMood = bloomMood;
            this.updatedAt = updatedAt;
        }
    }
}
