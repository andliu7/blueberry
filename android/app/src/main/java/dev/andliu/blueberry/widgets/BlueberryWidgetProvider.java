package dev.andliu.blueberry.widgets;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.res.Resources;
import android.os.Build;
import android.os.Bundle;
import android.util.SizeF;
import android.view.View;
import android.widget.RemoteViews;
import dev.andliu.blueberry.MainActivity;
import dev.andliu.blueberry.R;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.Map;

/**
 * The Blueberry home-screen widget: Bloom with today's mood, the streak, cards
 * due, focus minutes today and a Start focus button that opens the centre
 * Focus tab. RemoteViews, no Glance, so it needs no Kotlin Compose runtime.
 *
 * Two layouts share one set of view ids: widget_small (2x2: Bloom, streak,
 * Focus) and widget_medium (3x2 and up: everything). Android 12+ picks between
 * them by size itself; older versions are told on every resize.
 *
 * Redraws: every BlueberryWidgets.write() calls updateAll(); the system asks
 * every 30 min (updatePeriodMillis), which is what turns yesterday's focus
 * minutes to 0 and greys out a day-old write without the app running.
 */
public class BlueberryWidgetProvider extends AppWidgetProvider {

    /** Below this the 3x2 layout does not fit, so the small one draws. */
    static final float MEDIUM_MIN_WIDTH_DP = 170f;
    static final float MEDIUM_MIN_HEIGHT_DP = 150f;

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        WidgetModel model = load(context);
        for (int id : ids) manager.updateAppWidget(id, views(context, manager, id, model));
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle newOptions) {
        manager.updateAppWidget(id, views(context, manager, id, load(context)));
    }

    /** Redraw every placed Blueberry widget from the store. */
    public static void updateAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, BlueberryWidgetProvider.class));
        if (ids == null || ids.length == 0) return;
        WidgetModel model = load(context);
        for (int id : ids) manager.updateAppWidget(id, views(context, manager, id, model));
    }

    static WidgetModel load(Context context) {
        return WidgetModel.from(WidgetStore.readRaw(context), System.currentTimeMillis(), ZoneId.systemDefault());
    }

    private static RemoteViews views(Context context, AppWidgetManager manager, int id, WidgetModel model) {
        RemoteViews small = bind(context, R.layout.widget_small, model, id);
        RemoteViews medium = bind(context, R.layout.widget_medium, model, id);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            Map<SizeF, RemoteViews> bySize = new HashMap<>();
            bySize.put(new SizeF(0f, 0f), small);
            bySize.put(new SizeF(MEDIUM_MIN_WIDTH_DP, MEDIUM_MIN_HEIGHT_DP), medium);
            return new RemoteViews(bySize);
        }
        Bundle options = manager.getAppWidgetOptions(id);
        int w = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
        int h = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
        boolean fitsMedium = (w == 0 && h == 0) || (w >= MEDIUM_MIN_WIDTH_DP && h >= MEDIUM_MIN_HEIGHT_DP);
        return fitsMedium ? medium : small;
    }

    private static RemoteViews bind(Context context, int layout, WidgetModel model, int widgetId) {
        Resources res = context.getResources();
        RemoteViews v = new RemoteViews(context.getPackageName(), layout);
        boolean medium = layout == R.layout.widget_medium;
        boolean empty = model.state == WidgetModel.State.EMPTY;
        boolean stale = model.state == WidgetModel.State.STALE;

        v.setImageViewResource(R.id.widget_bloom, bloomFor(model.bloomMood));

        String dash = res.getString(R.string.widget_empty_value);
        int ink = res.getColor(stale ? R.color.widget_ink_soft : R.color.widget_ink, context.getTheme());
        int accent = res.getColor(stale ? R.color.widget_ink_soft : R.color.widget_accent_text, context.getTheme());

        if (medium) {
            v.setTextViewText(R.id.widget_streak_value, empty ? dash : String.valueOf(model.streak));
            v.setTextViewText(R.id.widget_cards_value, empty ? dash : String.valueOf(model.cardsDue));
            v.setTextViewText(R.id.widget_focus_value, empty ? dash : String.valueOf(model.focusMinutesToday));
            v.setTextColor(R.id.widget_cards_value, ink);
            v.setTextColor(R.id.widget_focus_value, ink);
            if (empty || stale) {
                v.setTextViewText(R.id.widget_note, res.getString(empty ? R.string.widget_note_empty : R.string.widget_note_stale));
                v.setViewVisibility(R.id.widget_note, View.VISIBLE);
            } else {
                v.setViewVisibility(R.id.widget_note, View.GONE);
            }
        } else {
            v.setTextViewText(
                R.id.widget_streak_value,
                empty ? dash : res.getQuantityString(R.plurals.widget_streak_short, model.streak, model.streak));
        }
        v.setTextColor(R.id.widget_streak_value, accent);

        v.setOnClickPendingIntent(R.id.widget_root, openApp(context, null, widgetId * 2));
        v.setOnClickPendingIntent(R.id.widget_start_focus, openApp(context, WidgetRoutes.FOCUS, widgetId * 2 + 1));
        return v;
    }

    static int bloomFor(String mood) {
        switch (WidgetModel.mood(mood)) {
            case "happy":
                return R.drawable.widget_bloom_happy;
            case "proud":
                return R.drawable.widget_bloom_proud;
            case "sleepy":
                return R.drawable.widget_bloom_sleepy;
            case "worried":
                return R.drawable.widget_bloom_worried;
            default:
                return R.drawable.widget_bloom_calm;
        }
    }

    /** Opens MainActivity (singleTask, so a running app comes forward), optionally on a route. */
    private static PendingIntent openApp(Context context, String route, int requestCode) {
        Intent intent = new Intent(context, MainActivity.class)
            .setAction(route == null ? Intent.ACTION_MAIN : "dev.andliu.blueberry.WIDGET_" + route.toUpperCase(java.util.Locale.ROOT))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (route != null) intent.putExtra(WidgetRoutes.EXTRA, route);
        return PendingIntent.getActivity(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
