package dev.andliu.blueberry.shield

import kotlin.math.max

/**
 * The pure part of the Android focus shield: no Android imports, so it runs in
 * plain JVM unit tests (app/src/test/.../ShieldLogicTest.kt).
 *
 * Times are epoch milliseconds from the web app's one clock (useFocusTimer).
 */

/** One running focus session, as the service and the store see it. */
data class ShieldSessionState(
    val id: String,
    val endsAt: Long,
    val strict: Boolean,
    /** The opaque string JS holds; kept so status() hands back what begin() got. */
    val selection: String?,
    val startedAt: Long,
) {
    val blocked: Set<String> get() = SelectionCodec.decode(selection)
}

/**
 * The opaque app selection JS stores and passes back. JS never parses it.
 * Format: "android:v1:" then package names joined by commas, sorted.
 * An explicit empty choice is "android:v1:" (no apps); null means cancelled.
 */
object SelectionCodec {
    const val PREFIX = "android:v1:"
    private val PACKAGE = Regex("^[A-Za-z][A-Za-z0-9_]*(\\.[A-Za-z][A-Za-z0-9_]*)+$")

    fun encode(packages: Collection<String>): String =
        PREFIX + packages.filter { PACKAGE.matches(it) }.distinct().sorted().joinToString(",")

    /** Anything not ours (an iOS token, garbage, null) decodes to no apps. */
    fun decode(selection: String?): Set<String> {
        if (selection == null || !selection.startsWith(PREFIX)) return emptySet()
        return selection.removePrefix(PREFIX).split(',').filter { PACKAGE.matches(it) }.toSet()
    }
}

object ShieldRules {
    /** Longest session begin() accepts. The open-ended preset is 600 min. */
    const val MAX_SESSION_MS = 24L * 60 * 60 * 1000

    fun isActive(s: ShieldSessionState?, now: Long): Boolean = s != null && now < s.endsAt

    fun remainingMs(s: ShieldSessionState, now: Long): Long = max(0L, s.endsAt - now)

    /** Null when the session can start, else why not (the plugin rejects with it). */
    fun validate(id: String?, endsAt: Long?, now: Long): String? = when {
        id.isNullOrBlank() -> "session.id is missing"
        endsAt == null -> "session.endsAt is missing"
        endsAt <= now -> "session.endsAt is in the past"
        endsAt - now > MAX_SESSION_MS -> "session.endsAt is more than 24 hours away"
        else -> null
    }

    /** Cover the foreground app? Never Blueberry itself, never after time is up. */
    fun shouldCover(foreground: String?, s: ShieldSessionState?, now: Long, ownPackage: String): Boolean =
        foreground != null && foreground != ownPackage && isActive(s, now) && foreground in s!!.blocked

    /**
     * "12 min left" on the cover screen. Rounds up, so the last 30 seconds read
     * "1 min left" and never "0 min left".
     */
    fun leftLabel(remainingMs: Long): String {
        val minutes = ((remainingMs + 59_999) / 60_000).coerceAtLeast(1)
        if (minutes < 60) return "$minutes min left"
        val h = minutes / 60
        val m = minutes % 60
        return if (m == 0L) "$h h left" else "$h h $m min left"
    }

    /**
     * FocusShield's ShieldAuth. Granted needs both usage access (to see the
     * foreground app) and draw-over-apps (to cover it). Before the first ask
     * it is notDetermined; after an ask that did not grant both, denied.
     */
    fun auth(usageAccess: Boolean, overlay: Boolean, asked: Boolean): String = when {
        usageAccess && overlay -> "granted"
        asked -> "denied"
        else -> "notDetermined"
    }
}

/**
 * Turns the stream of foreground apps into cover decisions. A blocked app
 * counts as one attempt each time it comes to the front, not once per poll.
 */
class CoverDecider(private val ownPackage: String) {
    private var covering: String? = null

    data class Decision(val cover: Boolean, val newAttempt: Boolean)

    fun update(foreground: String?, s: ShieldSessionState?, now: Long): Decision {
        if (!ShieldRules.shouldCover(foreground, s, now, ownPackage)) {
            // The launcher, Blueberry or an allowed app is in front: the cover goes.
            if (foreground != null) covering = null
            return Decision(cover = false, newAttempt = false)
        }
        val fresh = covering != foreground
        covering = foreground
        return Decision(cover = true, newAttempt = fresh)
    }

    fun reset() {
        covering = null
    }
}
