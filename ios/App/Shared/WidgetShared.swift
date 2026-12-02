// Shared by the App target and the BlueberryWidgets extension.
//
//   WidgetStore     the App Group UserDefaults the BlueberryWidgets plugin
//                   writes and the widget reads (CONTRACT.md, "WidgetData")
//   WidgetData      the JSON the web app writes, src/native/contracts.ts
//   BlueberryRoute  "open the app at this tab": a custom URL for widget taps,
//                   plus a pending route in the App Group for the App Intent
//   StartFocusIntent  the widget's "Start focus" button (iOS 17 and later)
//
// Kept free of Capacitor and UIKit so the extension can compile it.

import Foundation
import AppIntents

enum WidgetStore {
    /// Same id as ShieldShared.appGroup and WIDGET_STORE.iosAppGroup.
    static let appGroup = "group.dev.andliu.blueberry"
    /// WIDGET_STORE.key. One JSON string, written whole.
    static let dataKey = "widgetData"
    /// The route a widget asked the app to open, until the app takes it.
    static let pendingRouteKey = "widget.pendingRoute"
    /// The `kind` of the one Blueberry widget, for reloadTimelines(ofKind:).
    static let widgetKind = "BlueberryWidget"

    /// The shared store. An unsigned Simulator build has no App Group
    /// entitlement; iOS then still hands back a store, private to the process,
    /// so the app works and the widget simply shows "Open Blueberry".
    static var defaults: UserDefaults {
        UserDefaults(suiteName: appGroup) ?? .standard
    }

    static func readJSON() -> String? {
        defaults.string(forKey: dataKey)
    }

    static func read() -> WidgetData? {
        guard let json = readJSON(), let bytes = json.data(using: .utf8) else { return nil }
        return try? JSONDecoder().decode(WidgetData.self, from: bytes)
    }
}

enum BloomMood: String, Codable, CaseIterable {
    case happy, calm, sleepy, proud, worried

    /// Asset in BlueberryWidgets/Assets.xcassets, rendered by
    /// scripts/render_widget_bloom.mjs from index.html's boot-static SVG.
    var imageName: String { "Bloom-\(rawValue)" }
}

/// src/native/contracts.ts `WidgetData`, version 1.
struct WidgetData: Codable, Equatable {
    let version: Int
    let streak: Int
    let cardsDue: Int
    let focusMinutesToday: Int
    let bloomMood: BloomMood
    /// Epoch milliseconds.
    let updatedAt: Double

    enum CodingKeys: String, CodingKey {
        case version, streak, cardsDue, focusMinutesToday, bloomMood, updatedAt
    }

    init(version: Int = 1, streak: Int, cardsDue: Int, focusMinutesToday: Int, bloomMood: BloomMood, updatedAt: Double) {
        self.version = version
        self.streak = streak
        self.cardsDue = cardsDue
        self.focusMinutesToday = focusMinutesToday
        self.bloomMood = bloomMood
        self.updatedAt = updatedAt
    }

    /// Lenient on purpose: a mood or field this build does not know yet must
    /// not blank the widget, so unknown moods fall back to calm and missing
    /// counts to zero. Only a missing `updatedAt` makes the data unreadable.
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        version = (try? c.decode(Int.self, forKey: .version)) ?? 1
        streak = max(0, (try? c.decode(Int.self, forKey: .streak)) ?? 0)
        cardsDue = max(0, (try? c.decode(Int.self, forKey: .cardsDue)) ?? 0)
        focusMinutesToday = max(0, (try? c.decode(Int.self, forKey: .focusMinutesToday)) ?? 0)
        let mood = (try? c.decode(String.self, forKey: .bloomMood)).flatMap(BloomMood.init(rawValue:))
        bloomMood = mood ?? .calm
        updatedAt = try c.decode(Double.self, forKey: .updatedAt)
    }

    var updatedDate: Date { Date(timeIntervalSince1970: updatedAt / 1000) }

    /// CONTRACT.md: the widget greys out data older than a day.
    static let staleAfter: TimeInterval = 24 * 60 * 60

    func isStale(at date: Date) -> Bool {
        date.timeIntervalSince(updatedDate) > WidgetData.staleAfter
    }

    /// Focus minutes are "today": after local midnight they read 0 until the
    /// app writes again.
    func focusMinutes(at date: Date, calendar: Calendar = .current) -> Int {
        calendar.isDate(updatedDate, inSameDayAs: date) ? focusMinutesToday : 0
    }
}

/// A tab the widget can open. Fixed list: a URL from outside can only ever
/// reach one of these hashes (src/game/app/routes.ts, under the "app" prefix).
enum BlueberryRoute: String, CaseIterable {
    /// The centre tab (routes.ts `focus`).
    case focus
    case cards
    case pathway

    static let scheme = "dev.andliu.blueberry"
    /// Posted in the app process when a route is waiting.
    static let requested = Notification.Name("BlueberryRouteRequested")

    var hash: String { "#/app/\(rawValue)" }

    /// dev.andliu.blueberry://focus
    var url: URL { URL(string: "\(BlueberryRoute.scheme)://\(rawValue)")! }

    init?(url: URL) {
        guard url.scheme?.lowercased() == BlueberryRoute.scheme, let host = url.host?.lowercased() else { return nil }
        self.init(rawValue: host)
    }

    /// Records the route and tells the app. Safe from either process: the
    /// App Group carries it to the app if this runs in the extension.
    static func request(_ route: BlueberryRoute) {
        defaults.set(route.rawValue, forKey: WidgetStore.pendingRouteKey)
        NotificationCenter.default.post(name: requested, object: nil)
    }

    /// The waiting route, once.
    static func take() -> BlueberryRoute? {
        guard let raw = defaults.string(forKey: WidgetStore.pendingRouteKey) else { return nil }
        defaults.removeObject(forKey: WidgetStore.pendingRouteKey)
        return BlueberryRoute(rawValue: raw)
    }

    private static var defaults: UserDefaults { WidgetStore.defaults }
}

/// "Start focus" on the widget. It opens Blueberry on the Focus tab; it does
/// not start a session by itself, so a stray tap on the home screen never
/// starts a timer (or a shield) the student did not choose.
///
/// Compiled into both targets: with openAppWhenRun the system launches the
/// app and runs perform() there, which posts the route directly. If it ever
/// runs in the extension instead, the App Group carries the route across and
/// the app takes it when it comes to the foreground.
@available(iOS 16.0, *)
struct StartFocusIntent: AppIntent {
    static let title: LocalizedStringResource = "Start focus"
    static let openAppWhenRun: Bool = true

    init() {}

    @MainActor
    func perform() async throws -> some IntentResult {
        BlueberryRoute.request(.focus)
        return .result()
    }
}
