package dev.andliu.blueberry.shield

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ShieldLogicTest {
    private val own = "dev.andliu.blueberry"
    private val t0 = 1_764_590_400_000L // 1 Dec 2025 12:00 UTC, any fixed epoch works
    private val min = 60_000L

    private fun session(endsIn: Long = 25 * min, apps: List<String> = listOf("com.instagram.android")) =
        ShieldSessionState("s1", t0 + endsIn, strict = false, selection = SelectionCodec.encode(apps), startedAt = t0)

    // --- timing ---

    @Test fun activeUntilTheEndInstantThenOff() {
        val s = session()
        assertTrue(ShieldRules.isActive(s, t0))
        assertTrue(ShieldRules.isActive(s, s.endsAt - 1))
        assertFalse(ShieldRules.isActive(s, s.endsAt))
        assertFalse(ShieldRules.isActive(null, t0))
    }

    @Test fun remainingNeverGoesNegative() {
        val s = session()
        assertEquals(25 * min, ShieldRules.remainingMs(s, t0))
        assertEquals(0L, ShieldRules.remainingMs(s, s.endsAt + 5 * min))
    }

    @Test fun leftLabelRoundsUpAndNeverSaysZero() {
        assertEquals("25 min left", ShieldRules.leftLabel(25 * min))
        assertEquals("12 min left", ShieldRules.leftLabel(11 * min + 1))
        assertEquals("1 min left", ShieldRules.leftLabel(30_000))
        assertEquals("1 min left", ShieldRules.leftLabel(0))
        assertEquals("1 h left", ShieldRules.leftLabel(60 * min))
        assertEquals("1 h 30 min left", ShieldRules.leftLabel(90 * min))
        assertEquals("10 h left", ShieldRules.leftLabel(600 * min))
    }

    @Test fun validateRejectsBadSessions() {
        assertNull(ShieldRules.validate("s1", t0 + 25 * min, t0))
        assertNull(ShieldRules.validate("open", t0 + 600 * min, t0)) // the open-ended preset
        assertNotNull(ShieldRules.validate("", t0 + min, t0))
        assertNotNull(ShieldRules.validate(null, t0 + min, t0))
        assertNotNull(ShieldRules.validate("s1", null, t0))
        assertNotNull(ShieldRules.validate("s1", t0, t0))
        assertNotNull(ShieldRules.validate("s1", t0 - 1, t0))
        assertNotNull(ShieldRules.validate("s1", t0 + ShieldRules.MAX_SESSION_MS + 1, t0))
    }

    // --- who gets covered ---

    @Test fun coversOnlyChosenAppsAndNeverBlueberry() {
        val s = session(apps = listOf("com.instagram.android", own))
        assertTrue(ShieldRules.shouldCover("com.instagram.android", s, t0, own))
        assertFalse(ShieldRules.shouldCover("com.android.chrome", s, t0, own))
        assertFalse(ShieldRules.shouldCover(own, s, t0, own))
        assertFalse(ShieldRules.shouldCover(null, s, t0, own))
        assertFalse(ShieldRules.shouldCover("com.instagram.android", s, s.endsAt, own))
        assertFalse(ShieldRules.shouldCover("com.instagram.android", null, t0, own))
    }

    @Test fun oneAttemptPerVisitNotPerPoll() {
        val d = CoverDecider(own)
        val s = session()
        val ig = "com.instagram.android"
        assertEquals(CoverDecider.Decision(cover = true, newAttempt = true), d.update(ig, s, t0))
        assertEquals(CoverDecider.Decision(cover = true, newAttempt = false), d.update(ig, s, t0 + 1000))
        // Home screen in between: the next open is a new attempt.
        assertEquals(CoverDecider.Decision(cover = false, newAttempt = false), d.update("com.google.android.apps.nexuslauncher", s, t0 + 2000))
        assertEquals(CoverDecider.Decision(cover = true, newAttempt = true), d.update(ig, s, t0 + 3000))
        // Time up: the cover goes even with the app still in front.
        assertEquals(CoverDecider.Decision(cover = false, newAttempt = false), d.update(ig, s, s.endsAt))
    }

    @Test fun switchingBetweenTwoBlockedAppsCountsBoth() {
        val d = CoverDecider(own)
        val s = session(apps = listOf("com.instagram.android", "com.zhiliaoapp.musically"))
        assertTrue(d.update("com.instagram.android", s, t0).newAttempt)
        assertTrue(d.update("com.zhiliaoapp.musically", s, t0 + 1000).newAttempt)
    }

    // --- the opaque selection ---

    @Test fun selectionRoundTripsSortedAndDeduped() {
        val sel = SelectionCodec.encode(listOf("com.b.app", "com.a.app", "com.b.app"))
        assertEquals("android:v1:com.a.app,com.b.app", sel)
        assertEquals(setOf("com.a.app", "com.b.app"), SelectionCodec.decode(sel))
    }

    @Test fun emptyChoiceIsNotCancel() {
        assertEquals("android:v1:", SelectionCodec.encode(emptyList()))
        assertEquals(emptySet<String>(), SelectionCodec.decode("android:v1:"))
    }

    @Test fun foreignOrBrokenSelectionsBlockNothing() {
        assertEquals(emptySet<String>(), SelectionCodec.decode(null))
        assertEquals(emptySet<String>(), SelectionCodec.decode("ios:v1:AAAAbase64tokens=="))
        assertEquals(setOf("com.ok.app"), SelectionCodec.decode("android:v1:com.ok.app,not a package,,x"))
    }

    // --- authorisation ---

    @Test fun authNeedsBothSwitches() {
        assertEquals("granted", ShieldRules.auth(usageAccess = true, overlay = true, asked = false))
        assertEquals("notDetermined", ShieldRules.auth(usageAccess = true, overlay = false, asked = false))
        assertEquals("denied", ShieldRules.auth(usageAccess = true, overlay = false, asked = true))
        assertEquals("denied", ShieldRules.auth(usageAccess = false, overlay = false, asked = true))
    }
}
