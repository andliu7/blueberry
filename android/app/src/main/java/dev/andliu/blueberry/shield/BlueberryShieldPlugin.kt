package dev.andliu.blueberry.shield

import android.Manifest
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.activity.result.ActivityResult
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONObject

/**
 * The Android side of FocusShield (src/native/contracts.ts, BlueberryShieldPlugin;
 * wrapped for the UI by src/lib/focusShield/nativeShield.ts).
 *
 * Blocking = usage access to see the app in front + a foreground service that
 * covers a chosen app with the Bloom "Focus session on" screen. No
 * AccessibilityService and no QUERY_ALL_PACKAGES (Play policy, see
 * reports/native-dec01/NOTES-android-blocking.md).
 */
@CapacitorPlugin(name = "BlueberryShield")
class BlueberryShieldPlugin : Plugin() {
    private lateinit var store: ShieldStore

    override fun load() {
        store = ShieldStore(context)
        ShieldBus.attach(this)
        // A relaunch in the middle of a session: make sure the cover is running.
        val s = store.load()
        if (ShieldRules.isActive(s, System.currentTimeMillis())) {
            FocusShieldService.startIfUseful(context, s!!)
        } else if (s != null) {
            store.clear()
        }
    }

    fun emit(data: JSObject, retain: Boolean) {
        notifyListeners("shieldEvent", data, retain)
    }

    @PluginMethod
    fun capabilities(call: PluginCall) {
        val granted = ShieldAccess.auth(context, store) == "granted"
        call.resolve(
            JSObject()
                .put("blockOtherApps", granted)
                .put("pickApps", true)
                // Schedules are stored but not yet run while the app is closed.
                .put("scheduleWhileClosed", false)
                .put("detectLeave", true),
        )
    }

    @PluginMethod
    fun authorization(call: PluginCall) {
        call.resolve(JSObject().put("auth", ShieldAccess.auth(context, store)))
    }

    /** Sends the student to settings for whichever permission is missing, one at a time. */
    @PluginMethod
    fun requestAuthorization(call: PluginCall) {
        store.asked = true
        when {
            !ShieldAccess.hasUsageAccess(context) -> openSettings(call, ShieldAccess.usageSettings(context), "afterUsageSettings")
            !ShieldAccess.hasOverlay(context) -> openSettings(call, ShieldAccess.overlaySettings(context), "afterOverlaySettings")
            else -> resolveAuth(call)
        }
    }

    @ActivityCallback
    private fun afterUsageSettings(call: PluginCall?, @Suppress("UNUSED_PARAMETER") result: ActivityResult) {
        if (call == null) return
        // Usage access granted, overlay still missing: go straight to the second switch.
        if (ShieldAccess.hasUsageAccess(context) && !ShieldAccess.hasOverlay(context)) {
            openSettings(call, ShieldAccess.overlaySettings(context), "afterOverlaySettings")
        } else {
            resolveAuth(call)
        }
    }

    @ActivityCallback
    private fun afterOverlaySettings(call: PluginCall?, @Suppress("UNUSED_PARAMETER") result: ActivityResult) {
        if (call != null) resolveAuth(call)
    }

    private fun openSettings(call: PluginCall, intent: Intent, callback: String) {
        try {
            startActivityForResult(call, intent, callback)
        } catch (e: ActivityNotFoundException) {
            // Some OEM builds lack the per-app page; fall back to the general list.
            try {
                startActivityForResult(call, Intent(intent.action), callback)
            } catch (e2: ActivityNotFoundException) {
                resolveAuth(call)
            }
        }
    }

    private fun resolveAuth(call: PluginCall) {
        val auth = ShieldAccess.auth(context, store)
        if (auth == "granted") askForNotifications()
        call.resolve(JSObject().put("auth", auth))
    }

    /**
     * Android 13+ hides the session countdown notification (and its End button)
     * until the student allows notifications. Asked once blocking is granted, from
     * the same tap; blocking works either way, so the answer is not awaited.
     */
    private fun askForNotifications() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) return
        val host = activity ?: return
        host.runOnUiThread {
            ActivityCompat.requestPermissions(host, arrayOf(Manifest.permission.POST_NOTIFICATIONS), NOTIFY_REQUEST)
        }
    }

    private companion object {
        const val NOTIFY_REQUEST = 0x5b1e
    }

    /** The installed-apps picker. Resolves { selection: null } on cancel. */
    @PluginMethod
    fun pickApps(call: PluginCall) {
        val intent = Intent(context, AppPickerActivity::class.java)
            .putExtra(AppPickerActivity.EXTRA_SELECTION, call.getString("current"))
        startActivityForResult(call, intent, "afterPick")
    }

    @ActivityCallback
    private fun afterPick(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        val selection = if (result.resultCode == android.app.Activity.RESULT_OK) {
            result.data?.getStringExtra(AppPickerActivity.EXTRA_SELECTION)
        } else {
            null
        }
        call.resolve(JSObject().put("selection", selection ?: JSONObject.NULL))
    }

    @PluginMethod
    fun begin(call: PluginCall) {
        val session = call.getObject("session")
        val now = System.currentTimeMillis()
        val id = session?.getString("id")
        val endsAt = session?.let { if (it.has("endsAt")) it.getLong("endsAt") else null }
        val problem = ShieldRules.validate(id, endsAt, now)
        if (problem != null) {
            call.reject(problem)
            return
        }
        val selection = session!!.optString("blockSelection").takeUnless { session.isNull("blockSelection") || it.isEmpty() }
        val s = ShieldSessionState(
            id = id!!,
            endsAt = endsAt!!,
            strict = session.optBoolean("strict", false),
            selection = selection,
            startedAt = now,
        )
        store.save(s)
        // Without both permissions or without chosen apps there is nothing to cover;
        // the session still runs, and left/returned still reach JS.
        FocusShieldService.startIfUseful(context, s)
        call.resolve()
    }

    @PluginMethod
    fun end(call: PluginCall) {
        val reason = call.getString("reason", "student")!!
        FocusShieldService.finish(context, if (reason == "time") "time" else "student")
        call.resolve()
    }

    @PluginMethod
    fun schedule(call: PluginCall) {
        val rules = call.getArray("rules", JSArray())!!
        store.scheduleJson = rules.toString()
        call.resolve()
    }

    @PluginMethod
    fun status(call: PluginCall) {
        val now = System.currentTimeMillis()
        val s = store.load()
        if (!ShieldRules.isActive(s, now)) {
            if (s != null) FocusShieldService.finish(context, "time")
            call.resolve(JSObject().put("active", false).put("session", JSONObject.NULL))
            return
        }
        val session = JSObject()
            .put("id", s!!.id)
            .put("endsAt", s.endsAt)
            .put("strict", s.strict)
            .put("blockSelection", s.selection ?: JSONObject.NULL)
        call.resolve(JSObject().put("active", true).put("session", session))
    }

    // The student leaving Blueberry, as the web shield reports page visibility.
    override fun handleOnPause() {
        if (::store.isInitialized && ShieldRules.isActive(store.load(), System.currentTimeMillis())) {
            ShieldBus.emit("left", System.currentTimeMillis())
        }
    }

    override fun handleOnResume() {
        if (::store.isInitialized && ShieldRules.isActive(store.load(), System.currentTimeMillis())) {
            ShieldBus.emit("returned", System.currentTimeMillis())
        }
    }
}
