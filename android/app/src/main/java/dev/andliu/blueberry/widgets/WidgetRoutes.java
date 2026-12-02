package dev.andliu.blueberry.widgets;

/**
 * Where a widget tap may send the app. MainActivity is exported (it is the
 * launcher), so any app can start it with any extra; the extra is therefore a
 * NAME from this fixed list, never a hash or a script, and anything else is
 * ignored. Hashes follow src/game/app/routes.ts (hrefForTab).
 */
public final class WidgetRoutes {

    /** Intent extra carrying the route name. */
    public static final String EXTRA = "dev.andliu.blueberry.widgetRoute";

    /** The centre Focus tab. A tap on the rest of the widget only opens the app, wherever the student left it. */
    public static final String FOCUS = "focus";

    private WidgetRoutes() {}

    /** The hash for a route name, or null for anything not on the list. */
    public static String hashFor(String name) {
        if (FOCUS.equals(name)) return "#/app/focus";
        return null;
    }

    /** The JS that moves the open page there. Only ever built from hashFor's constants. */
    public static String scriptFor(String name) {
        String hash = hashFor(name);
        if (hash == null) return null;
        return "(function(){var h='" + hash + "';if(window.location.hash!==h)window.location.hash=h;})();";
    }
}
