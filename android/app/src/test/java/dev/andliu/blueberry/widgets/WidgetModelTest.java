package dev.andliu.blueberry.widgets;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import java.time.ZoneId;
import java.time.ZonedDateTime;
import org.junit.Test;

public class WidgetModelTest {

    private static final ZoneId ZONE = ZoneId.of("America/New_York");
    private static final long NOON = ZonedDateTime.of(2026, 12, 1, 12, 0, 0, 0, ZONE).toInstant().toEpochMilli();
    private static final long HOUR = 60L * 60 * 1000;

    private static WidgetModel.Raw raw(long updatedAt, String mood) {
        return new WidgetModel.Raw(1, 12, 5, 25, mood, updatedAt);
    }

    @Test
    public void nothingStoredIsEmpty() {
        assertEquals(WidgetModel.State.EMPTY, WidgetModel.from(null, NOON, ZONE).state);
    }

    @Test
    public void unknownVersionIsEmpty() {
        WidgetModel.Raw r = new WidgetModel.Raw(2, 12, 5, 25, "happy", NOON);
        assertEquals(WidgetModel.State.EMPTY, WidgetModel.from(r, NOON, ZONE).state);
    }

    @Test
    public void freshWriteShowsNumbersAndMood() {
        WidgetModel m = WidgetModel.from(raw(NOON - HOUR, "proud"), NOON, ZONE);
        assertEquals(WidgetModel.State.FRESH, m.state);
        assertEquals(12, m.streak);
        assertEquals(5, m.cardsDue);
        assertEquals(25, m.focusMinutesToday);
        assertEquals("proud", m.bloomMood);
    }

    @Test
    public void yesterdaysFocusMinutesShowZero() {
        long lateLastNight = ZonedDateTime.of(2026, 11, 30, 23, 50, 0, 0, ZONE).toInstant().toEpochMilli();
        WidgetModel m = WidgetModel.from(raw(lateLastNight, "calm"), NOON, ZONE);
        assertEquals(WidgetModel.State.FRESH, m.state);
        assertEquals(0, m.focusMinutesToday);
        assertEquals(12, m.streak);
    }

    @Test
    public void olderThanADayIsStaleAndBloomRests() {
        WidgetModel m = WidgetModel.from(raw(NOON - 25 * HOUR, "worried"), NOON, ZONE);
        assertEquals(WidgetModel.State.STALE, m.state);
        assertEquals("calm", m.bloomMood);
    }

    @Test
    public void unknownMoodDrawsCalm() {
        assertEquals("calm", WidgetModel.from(raw(NOON, "ecstatic"), NOON, ZONE).bloomMood);
        assertEquals("calm", WidgetModel.mood(null));
        assertEquals("sleepy", WidgetModel.mood("sleepy"));
    }

    @Test
    public void countsAreWholeAndNonNegative() {
        WidgetModel.Raw r = new WidgetModel.Raw(1, -3, 4.9, Double.NaN, "happy", NOON);
        WidgetModel m = WidgetModel.from(r, NOON, ZONE);
        assertEquals(0, m.streak);
        assertEquals(4, m.cardsDue);
        assertEquals(0, m.focusMinutesToday);
    }

    @Test
    public void routesAreAFixedList() {
        assertEquals("#/app/focus", WidgetRoutes.hashFor(WidgetRoutes.FOCUS));
        assertNull(WidgetRoutes.hashFor("javascript:alert(1)"));
        assertNull(WidgetRoutes.hashFor(null));
        assertNull(WidgetRoutes.scriptFor("#/app/admin"));
    }
}
