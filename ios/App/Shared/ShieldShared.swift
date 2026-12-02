// Shared by the app and all three shield extensions (ShieldMonitor,
// ShieldConfig, ShieldAction). Everything that has to survive the app being
// killed lives in the App Group's UserDefaults, under the keys below, so an
// extension can read what the app wrote and the app can read what an
// extension recorded.
//
// No secret, key or team id here: the App Group and store names are
// identifiers. See reports/native-dec01/NOTES-ios-blocking.md.

import Foundation
import FamilyControls
import ManagedSettings

enum ShieldShared {
    /// Same id as WIDGET_STORE.iosAppGroup in src/native/contracts.ts.
    static let appGroup = "group.dev.andliu.blueberry"

    /// One named store for every shield Blueberry sets, so an extension can
    /// clear exactly what the app applied and nothing else.
    static let storeName = ManagedSettingsStore.Name("blueberry.focus")

    /// DeviceActivity names: "session.<id>" for a running focus session,
    /// "rule.<ruleId>.<weekday 0-6>" for a repeating schedule rule.
    static let sessionPrefix = "session."
    static let rulePrefix = "rule."

    /// Apple allows a limited number of monitored activities per app (about
    /// 20). One is kept for the running session.
    static let maxRuleActivities = 19

    /// DeviceActivity rejects intervals shorter than 15 minutes.
    static let minimumInterval: TimeInterval = 15 * 60

    enum Key {
        static let activeSession = "shield.activeSession"
        static let rules = "shield.rules"
        static let events = "shield.pendingEvents"
    }

    static var defaults: UserDefaults {
        UserDefaults(suiteName: appGroup) ?? .standard
    }

    static func nowMs() -> Double {
        Date().timeIntervalSince1970 * 1000
    }
}

// MARK: - Stored shapes

/// The running session, mirrored from ShieldSession in contracts.ts plus where
/// it came from ("app" when JS called begin, "rule" when a schedule started it).
struct StoredSession: Codable, Equatable {
    var id: String
    var endsAt: Double // epoch ms
    var strict: Bool
    var blockSelection: String?
    var source: String
}

/// FocusSchedule (+ blockSelection) from contracts.ts, as stored for the
/// monitor extension.
struct StoredRule: Codable, Equatable {
    var id: String
    var days: [Int] // 0 = Sunday
    var start: String // "HH:mm", local
    var minutes: Int
    var preset: String
    var strict: Bool
    var blockSelection: String?
}

/// A ShieldEvent recorded while the app could not hear it (an extension, or
/// the app in the background). The plugin replays these on return.
struct StoredEvent: Codable, Equatable {
    var kind: String // "blockedAttempt" | "ended"
    var at: Double
    var reason: String?
    var label: String?
}

// MARK: - App Group state

enum ShieldState {
    static func activeSession() -> StoredSession? {
        guard let data = ShieldShared.defaults.data(forKey: ShieldShared.Key.activeSession) else { return nil }
        return try? JSONDecoder().decode(StoredSession.self, from: data)
    }

    static func setActiveSession(_ session: StoredSession?) {
        let defaults = ShieldShared.defaults
        if let session = session, let data = try? JSONEncoder().encode(session) {
            defaults.set(data, forKey: ShieldShared.Key.activeSession)
        } else {
            defaults.removeObject(forKey: ShieldShared.Key.activeSession)
        }
    }

    static func rules() -> [StoredRule] {
        guard let data = ShieldShared.defaults.data(forKey: ShieldShared.Key.rules) else { return [] }
        return (try? JSONDecoder().decode([StoredRule].self, from: data)) ?? []
    }

    static func setRules(_ rules: [StoredRule]) {
        if let data = try? JSONEncoder().encode(rules) {
            ShieldShared.defaults.set(data, forKey: ShieldShared.Key.rules)
        }
    }

    static func appendEvent(_ event: StoredEvent) {
        var events = pendingEvents()
        events.append(event)
        if events.count > 50 { events.removeFirst(events.count - 50) }
        if let data = try? JSONEncoder().encode(events) {
            ShieldShared.defaults.set(data, forKey: ShieldShared.Key.events)
        }
    }

    static func pendingEvents() -> [StoredEvent] {
        guard let data = ShieldShared.defaults.data(forKey: ShieldShared.Key.events) else { return [] }
        return (try? JSONDecoder().decode([StoredEvent].self, from: data)) ?? []
    }

    /// Returns the events recorded since the last drain and forgets them.
    static func drainEvents() -> [StoredEvent] {
        let events = pendingEvents()
        ShieldShared.defaults.removeObject(forKey: ShieldShared.Key.events)
        return events
    }
}

// MARK: - The opaque selection string

/// JS stores and passes the selection as an opaque string and never parses it
/// (contracts.ts rule 4). It is the Codable FamilyActivitySelection as JSON,
/// base64, behind a version prefix so a later format can be told apart.
enum SelectionCodec {
    static let prefix = "ios1:"

    static func encode(_ selection: FamilyActivitySelection) -> String? {
        guard let data = try? JSONEncoder().encode(selection) else { return nil }
        return prefix + data.base64EncodedString()
    }

    static func decode(_ string: String?) -> FamilyActivitySelection? {
        guard let string = string, string.hasPrefix(prefix) else { return nil }
        guard let data = Data(base64Encoded: String(string.dropFirst(prefix.count))) else { return nil }
        return try? JSONDecoder().decode(FamilyActivitySelection.self, from: data)
    }
}

// MARK: - The shield itself

enum ShieldStore {
    /// Shields everything in the selection. Strict also stops the student
    /// deleting the app to get out of the session.
    static func apply(selection: FamilyActivitySelection?, strict: Bool) {
        let store = ManagedSettingsStore(named: ShieldShared.storeName)
        if let selection = selection {
            let apps: Set<ApplicationToken> = selection.applicationTokens
            let categories: Set<ActivityCategoryToken> = selection.categoryTokens
            let domains: Set<WebDomainToken> = selection.webDomainTokens

            if apps.isEmpty {
                store.shield.applications = nil
            } else {
                store.shield.applications = apps
            }
            if categories.isEmpty {
                store.shield.applicationCategories = nil
                store.shield.webDomainCategories = nil
            } else {
                store.shield.applicationCategories = ShieldSettings.ActivityCategoryPolicy<Application>.specific(categories)
                store.shield.webDomainCategories = ShieldSettings.ActivityCategoryPolicy<WebDomain>.specific(categories)
            }
            if domains.isEmpty {
                store.shield.webDomains = nil
            } else {
                store.shield.webDomains = domains
            }
        }
        if strict {
            store.application.denyAppRemoval = true
        } else {
            store.application.denyAppRemoval = nil
        }
    }

    static func clear() {
        ManagedSettingsStore(named: ShieldShared.storeName).clearAllSettings()
    }
}

// MARK: - Ending a session from anywhere

enum ShieldLifecycle {
    /// Ends the stored session if it is the one named, clears the shield and
    /// records an "ended" event for the app to replay. Returns whether it
    /// ended something. Safe to call twice: the second call finds nothing.
    @discardableResult
    static func endSession(id: String?, reason: String) -> Bool {
        guard let active = ShieldState.activeSession() else {
            return false
        }
        if let id = id, id != active.id { return false }
        ShieldStore.clear()
        ShieldState.setActiveSession(nil)
        ShieldState.appendEvent(StoredEvent(kind: "ended", at: ShieldShared.nowMs(), reason: reason, label: nil))
        return true
    }

    /// Parses "rule.<ruleId>.<weekday>" back into the rule id (which may
    /// itself contain dots).
    static func ruleId(fromActivity name: String) -> String? {
        guard name.hasPrefix(ShieldShared.rulePrefix) else { return nil }
        let rest = name.dropFirst(ShieldShared.rulePrefix.count)
        guard let dot = rest.lastIndex(of: ".") else { return nil }
        return String(rest[rest.startIndex..<dot])
    }
}
