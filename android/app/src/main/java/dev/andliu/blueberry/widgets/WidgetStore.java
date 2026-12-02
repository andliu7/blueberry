package dev.andliu.blueberry.widgets;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The widget's one store: SharedPreferences file "blueberry_widget", key
 * "widgetData", holding the WidgetData JSON whole (WIDGET_STORE in
 * src/native/contracts.ts). Written by BlueberryWidgetsPlugin, read by
 * BlueberryWidgetProvider. Same process, so apply() is visible at once.
 */
public final class WidgetStore {

    public static final String PREFS = "blueberry_widget";
    public static final String KEY = "widgetData";

    private WidgetStore() {}

    private static SharedPreferences prefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    public static String readJson(Context context) {
        return prefs(context).getString(KEY, null);
    }

    /** Stores the JSON as given. Throws when it is not a version-1 WidgetData object. */
    public static void writeJson(Context context, String json) throws JSONException {
        parse(json); // validate before it can reach the widget
        prefs(context).edit().putString(KEY, json).apply();
    }

    /** The parsed fields, or null when nothing readable is stored. */
    public static WidgetModel.Raw readRaw(Context context) {
        String json = readJson(context);
        if (json == null) return null;
        try {
            return parse(json);
        } catch (JSONException e) {
            return null;
        }
    }

    static WidgetModel.Raw parse(String json) throws JSONException {
        JSONObject o = new JSONObject(json);
        int version = o.getInt("version");
        if (version != 1) throw new JSONException("unsupported WidgetData version " + version);
        return new WidgetModel.Raw(
            version,
            o.optDouble("streak", 0),
            o.optDouble("cardsDue", 0),
            o.optDouble("focusMinutesToday", 0),
            o.optString("bloomMood", WidgetModel.DEFAULT_MOOD),
            o.getLong("updatedAt"));
    }
}
