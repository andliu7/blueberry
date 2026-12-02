package dev.andliu.blueberry.shield

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.PixelFormat
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.view.LayoutInflater
import android.view.View
import android.view.WindowManager
import android.widget.TextView
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import dev.andliu.blueberry.MainActivity
import dev.andliu.blueberry.R

/**
 * Runs only while a focus session with chosen apps is on. Once a second it
 * reads the newest "app came to the front" usage event; when that app is on
 * the block list it lays the Bloom "Focus session on" screen over it. Stops
 * itself, and clears everything, when the time is up or end() is called.
 */
class FocusShieldService : Service() {
    private val handler = Handler(Looper.getMainLooper())
    private lateinit var store: ShieldStore
    private lateinit var decider: CoverDecider
    private var foreground: String? = null
    private var lastQuery = 0L
    private var cover: View? = null
    private var session: ShieldSessionState? = null

    private val tick = object : Runnable {
        override fun run() {
            poll()
            if (session != null) handler.postDelayed(this, POLL_MS)
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        store = ShieldStore(this)
        decider = CoverDecider(packageName)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_END) {
            // The notification's End button (never shown in strict mode). Reason "system":
            // JS did not ask for this stop, and src/native/shield.ts forwards only
            // system-ended events, so the page's timer hears it and ends too.
            finish(this, "system")
            return START_NOT_STICKY
        }
        val s = store.load()
        val now = System.currentTimeMillis()
        if (!ShieldRules.isActive(s, now)) {
            if (s != null) finish(this, "time")
            stopSelf()
            return START_NOT_STICKY
        }
        startInForeground(s!!)
        val restart = session?.id != s.id
        session = s
        if (restart) {
            decider.reset()
            lastQuery = now - LOOKBACK_MS
            handler.removeCallbacks(tick)
            handler.post(tick)
        }
        // Android may restart the service after killing the process; the store says what to resume.
        return START_STICKY
    }

    override fun onDestroy() {
        handler.removeCallbacks(tick)
        session = null
        hideCover()
        super.onDestroy()
    }

    private fun poll() {
        val s = session ?: return
        val now = System.currentTimeMillis()
        if (!ShieldRules.isActive(s, now)) {
            finish(this, "time")
            return
        }
        foreground = newestForeground(now) ?: foreground
        val d = decider.update(foreground, s, now)
        if (d.cover) {
            showCover(s, now)
            if (d.newAttempt) ShieldBus.emit("blockedAttempt", now) { it.put("label", labelOf(foreground)) }
        } else {
            hideCover()
        }
    }

    /** The app most recently brought to the front since the last poll, or null if none moved. */
    private fun newestForeground(now: Long): String? {
        val usm = getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
        val events = usm.queryEvents(lastQuery, now)
        lastQuery = now
        var newest: String? = null
        val e = UsageEvents.Event()
        while (events.hasNextEvent()) {
            events.getNextEvent(e)
            if (e.eventType == UsageEvents.Event.ACTIVITY_RESUMED) newest = e.packageName
        }
        return newest
    }

    private fun labelOf(pkg: String?): String? = try {
        if (pkg == null) null else packageManager.getApplicationLabel(packageManager.getApplicationInfo(pkg, 0)).toString()
    } catch (e: Exception) {
        null
    }

    private fun showCover(s: ShieldSessionState, now: Long) {
        if (!ShieldAccess.hasOverlay(this)) return
        val view = cover ?: LayoutInflater.from(this).inflate(R.layout.shield_cover, null).also { v ->
            v.findViewById<View>(R.id.shield_back).setOnClickListener {
                hideCover()
                startActivity(
                    Intent(this, MainActivity::class.java)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT),
                )
            }
            v.findViewById<View>(R.id.shield_home).setOnClickListener {
                hideCover()
                startActivity(
                    Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                )
            }
            val params = WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.OPAQUE,
            )
            (getSystemService(Context.WINDOW_SERVICE) as WindowManager).addView(v, params)
            cover = v
        }
        view.findViewById<TextView>(R.id.shield_left).text = ShieldRules.leftLabel(ShieldRules.remainingMs(s, now))
    }

    private fun hideCover() {
        val v = cover ?: return
        cover = null
        try {
            (getSystemService(Context.WINDOW_SERVICE) as WindowManager).removeView(v)
        } catch (e: IllegalArgumentException) {
            // Already detached.
        }
    }

    private fun startInForeground(s: ShieldSessionState) {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            nm.createNotificationChannel(
                NotificationChannel(CHANNEL, getString(R.string.shield_channel), NotificationManager.IMPORTANCE_LOW),
            )
        }
        val open = PendingIntent.getActivity(
            this, 0, Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val b = NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_shield_bloom)
            .setContentTitle(getString(R.string.shield_title))
            .setContentText(getString(R.string.shield_notification_text))
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setWhen(s.endsAt)
            .setShowWhen(true)
            .setUsesChronometer(true)
            .setChronometerCountDown(true)
            .setContentIntent(open)
            .setCategory(NotificationCompat.CATEGORY_PROGRESS)
        if (!s.strict) {
            val end = PendingIntent.getService(
                this, 1, Intent(this, FocusShieldService::class.java).setAction(ACTION_END),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
            )
            b.addAction(0, getString(R.string.shield_end), end)
        }
        val n: Notification = b.build()
        ServiceCompat.startForeground(
            this, NOTIFICATION_ID, n,
            if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE else 0,
        )
    }

    companion object {
        private const val CHANNEL = "focus_shield"
        private const val NOTIFICATION_ID = 4207
        private const val ACTION_END = "dev.andliu.blueberry.shield.END"
        private const val POLL_MS = 1000L
        private const val LOOKBACK_MS = 10_000L

        /** Starts the cover service when it can do something: both permissions and at least one app. */
        fun startIfUseful(context: Context, s: ShieldSessionState) {
            if (s.blocked.isEmpty()) return
            if (ShieldAccess.auth(context, ShieldStore(context)) != "granted") return
            ContextCompat.startForegroundService(context, Intent(context, FocusShieldService::class.java))
        }

        /** The one clean stop: clears the store, stops the service (which drops the cover), tells JS. */
        fun finish(context: Context, reason: String) {
            val store = ShieldStore(context)
            val had = store.load() != null
            store.clear()
            context.stopService(Intent(context, FocusShieldService::class.java))
            if (had) ShieldBus.emit("ended", System.currentTimeMillis()) { it.put("reason", reason) }
        }
    }
}
