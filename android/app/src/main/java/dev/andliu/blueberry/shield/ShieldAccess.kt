package dev.andliu.blueberry.shield

import android.app.AppOpsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Process
import android.provider.Settings
import com.getcapacitor.JSObject
import java.lang.ref.WeakReference

/** The two special permissions the shield needs, and where to grant them. */
object ShieldAccess {
    /** Usage access: lets the service see which app is in front. */
    fun hasUsageAccess(context: Context): Boolean {
        val ops = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            // Deprecated in SDK 37 in favour of checkOpRawNoThrow, which does not exist below it.
            @Suppress("DEPRECATION")
            ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
        } else {
            @Suppress("DEPRECATION")
            ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
        }
        return if (mode == AppOpsManager.MODE_DEFAULT) {
            context.checkCallingOrSelfPermission(android.Manifest.permission.PACKAGE_USAGE_STATS) ==
                PackageManager.PERMISSION_GRANTED
        } else {
            mode == AppOpsManager.MODE_ALLOWED
        }
    }

    /** Draw over other apps: lets the service put the Bloom cover on top. */
    fun hasOverlay(context: Context): Boolean = Settings.canDrawOverlays(context)

    fun auth(context: Context, store: ShieldStore): String =
        ShieldRules.auth(hasUsageAccess(context), hasOverlay(context), store.asked)

    fun usageSettings(context: Context): Intent =
        Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).apply {
            // Android 10+ opens Blueberry's own row; older ones show the list.
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) data = Uri.parse("package:" + context.packageName)
        }

    fun overlaySettings(context: Context): Intent =
        Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + context.packageName))
}

/**
 * The service and the plugin live in one process; this is how the service
 * reaches JS. When the web view is gone the event is simply dropped, except
 * "ended", which Capacitor holds until a listener attaches.
 */
object ShieldBus {
    @Volatile
    private var plugin: WeakReference<BlueberryShieldPlugin>? = null

    fun attach(p: BlueberryShieldPlugin) {
        plugin = WeakReference(p)
    }

    fun emit(kind: String, at: Long, extra: (JSObject) -> Unit = {}) {
        val data = JSObject().put("kind", kind).put("at", at)
        extra(data)
        plugin?.get()?.emit(data, retain = kind == "ended")
    }
}
