package dev.andliu.blueberry.widgets;

import android.app.Activity;
import android.content.Intent;
import android.webkit.WebView;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.WebViewListener;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONException;

/**
 * Android side of BlueberryWidgetsPlugin (src/native/contracts.ts):
 *   write({ json }) stores the WidgetData JSON whole and redraws every widget;
 *   read() returns what the widget would see.
 * The JS caller is src/native/widgetBoot.ts (throttled by widgetSync.ts).
 *
 * It also carries the widget's Start focus deep link into the page: the widget
 * starts MainActivity with WidgetRoutes.EXTRA, and this plugin moves the page
 * to that route once the page has loaded (cold start) or at once (the app was
 * already running, handleOnNewIntent). The game reads the hash, so this needs
 * no JS listener.
 */
@CapacitorPlugin(name = "BlueberryWidgets")
public class BlueberryWidgetsPlugin extends Plugin {

    private boolean pageLoaded = false;
    private String pendingRoute = null;

    @Override
    public void load() {
        bridge.addWebViewListener(new WebViewListener() {
            @Override
            public void onPageLoaded(WebView webView) {
                pageLoaded = true;
                flushRoute();
            }
        });
        Activity activity = getActivity();
        if (activity != null) take(activity.getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        take(intent);
    }

    private void take(Intent intent) {
        if (intent == null || !intent.hasExtra(WidgetRoutes.EXTRA)) return;
        String route = intent.getStringExtra(WidgetRoutes.EXTRA);
        intent.removeExtra(WidgetRoutes.EXTRA); // a recreated activity must not jump again
        if (WidgetRoutes.hashFor(route) == null) return;
        pendingRoute = route;
        flushRoute();
    }

    private void flushRoute() {
        if (!pageLoaded || pendingRoute == null) return;
        String script = WidgetRoutes.scriptFor(pendingRoute);
        pendingRoute = null;
        if (script != null) bridge.eval(script, null);
    }

    @PluginMethod
    public void write(PluginCall call) {
        String json = call.getString("json");
        if (json == null) {
            call.reject("json is required");
            return;
        }
        try {
            WidgetStore.writeJson(getContext(), json);
        } catch (JSONException e) {
            call.reject("not a version-1 WidgetData: " + e.getMessage());
            return;
        }
        BlueberryWidgetProvider.updateAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void read(PluginCall call) {
        JSObject result = new JSObject();
        String json = WidgetStore.readJson(getContext());
        result.put("json", json == null ? JSObject.NULL : json);
        call.resolve(result);
    }
}
