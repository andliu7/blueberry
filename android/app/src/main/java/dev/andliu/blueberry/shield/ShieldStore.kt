package dev.andliu.blueberry.shield

import android.content.Context

/**
 * The running session and the schedule rules, in SharedPreferences, so the
 * service can pick a session back up after Android restarts it and status()
 * can answer after the app is relaunched mid-session.
 */
class ShieldStore(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)

    fun load(): ShieldSessionState? {
        val id = prefs.getString(K_ID, null) ?: return null
        return ShieldSessionState(
            id = id,
            endsAt = prefs.getLong(K_ENDS, 0L),
            strict = prefs.getBoolean(K_STRICT, false),
            selection = prefs.getString(K_SEL, null),
            startedAt = prefs.getLong(K_STARTED, 0L),
        )
    }

    fun save(s: ShieldSessionState) {
        prefs.edit()
            .putString(K_ID, s.id)
            .putLong(K_ENDS, s.endsAt)
            .putBoolean(K_STRICT, s.strict)
            .putString(K_SEL, s.selection)
            .putLong(K_STARTED, s.startedAt)
            .apply()
    }

    fun clear() {
        prefs.edit().remove(K_ID).remove(K_ENDS).remove(K_STRICT).remove(K_SEL).remove(K_STARTED).apply()
    }

    /** True once requestAuthorization has sent the student to settings. */
    var asked: Boolean
        get() = prefs.getBoolean(K_ASKED, false)
        set(v) {
            prefs.edit().putBoolean(K_ASKED, v).apply()
        }

    /** schedule() rules as JSON, kept for a later piece that runs them while closed. */
    var scheduleJson: String?
        get() = prefs.getString(K_SCHEDULE, null)
        set(v) {
            prefs.edit().putString(K_SCHEDULE, v).apply()
        }

    companion object {
        const val FILE = "blueberry_shield"
        private const val K_ID = "session.id"
        private const val K_ENDS = "session.endsAt"
        private const val K_STRICT = "session.strict"
        private const val K_SEL = "session.selection"
        private const val K_STARTED = "session.startedAt"
        private const val K_ASKED = "auth.asked"
        private const val K_SCHEDULE = "schedule.rules"
    }
}
