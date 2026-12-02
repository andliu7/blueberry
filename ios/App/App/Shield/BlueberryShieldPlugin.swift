// The BlueberryShield Capacitor plugin: iOS app blocking with Screen Time.
//
// JS face: BlueberryShieldPlugin in src/native/contracts.ts, wrapped into the
// FocusShield interface (reports/gauntlet-dec01/DESIGN.md E4) by
// src/lib/focusShield/nativeShield.ts.
//
//   authorization / requestAuthorization  FamilyControls, .individual
//   pickApps                              FamilyActivityPicker in a sheet
//   begin / end                           ManagedSettingsStore shield + a
//                                         DeviceActivity monitor that lifts it
//                                         at endsAt even if the app is killed
//   schedule                              repeating DeviceActivity rules
//   status                                the App Group's running session
//   "shieldEvent"                         left / returned / blockedAttempt / ended
//
// Registered in BlueberryBridgeViewController.capacitorDidLoad().

import Foundation
import UIKit
import SwiftUI
import Capacitor
import FamilyControls
import ManagedSettings
import DeviceActivity

@objc(BlueberryShieldPlugin)
public class BlueberryShieldPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "BlueberryShieldPlugin"
    public let jsName = "BlueberryShield"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "capabilities", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "authorization", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestAuthorization", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pickApps", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "begin", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "end", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "schedule", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise)
    ]

    static let eventName = "shieldEvent"

    /// Fires at endsAt while the app is alive. The DeviceActivity monitor
    /// covers the case where it is not.
    private var endTimer: DispatchWorkItem?
    private var observers: [NSObjectProtocol] = []

    // MARK: Lifecycle

    override public func load() {
        let center = NotificationCenter.default
        observers.append(center.addObserver(
            forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main
        ) { [weak self] _ in
            guard let self = self, ShieldState.activeSession() != nil else { return }
            self.emit(["kind": "left", "at": ShieldShared.nowMs()])
        })
        observers.append(center.addObserver(
            forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main
        ) { [weak self] _ in
            guard let self = self else { return }
            let hadSession = ShieldState.activeSession() != nil
            self.expireIfDue()
            if hadSession {
                self.emit(["kind": "returned", "at": ShieldShared.nowMs()])
            }
            self.replayPendingEvents()
        })
        // A relaunch mid-session: finish an overdue one, re-arm the timer for
        // a running one, and hand over what the extensions recorded.
        expireIfDue()
        if let active = ShieldState.activeSession() {
            armTimer(id: active.id, endsAt: active.endsAt)
        }
        replayPendingEvents()
    }

    deinit {
        observers.forEach { NotificationCenter.default.removeObserver($0) }
        endTimer?.cancel()
    }

    // MARK: Methods

    @objc func capabilities(_ call: CAPPluginCall) {
        Task { @MainActor in
            let granted = BlueberryShieldPlugin.currentAuth() == "granted"
            call.resolve([
                "blockOtherApps": granted,
                "pickApps": true,
                "scheduleWhileClosed": true,
                "detectLeave": true
            ])
        }
    }

    @objc func authorization(_ call: CAPPluginCall) {
        Task { @MainActor in
            call.resolve(["auth": BlueberryShieldPlugin.currentAuth()])
        }
    }

    @objc func requestAuthorization(_ call: CAPPluginCall) {
        Task { @MainActor in
            do {
                try await AuthorizationCenter.shared.requestAuthorization(for: .individual)
            } catch {
                // Declined, restricted, or no entitlement (simulator, unsigned
                // build). The status below says which; nothing to throw to JS.
                CAPLog.print("BlueberryShield: requestAuthorization failed: \(error.localizedDescription)")
            }
            call.resolve(["auth": BlueberryShieldPlugin.currentAuth()])
        }
    }

    @objc func pickApps(_ call: CAPPluginCall) {
        let current = call.getString("current")
        DispatchQueue.main.async { [weak self] in
            guard let presenter = self?.topViewController() else {
                call.resolve(["selection": NSNull()])
                return
            }
            let initial = SelectionCodec.decode(current) ?? FamilyActivitySelection()
            var finished = false
            var host: UIViewController?
            let picker = ShieldPickerView(initial: initial) { result in
                if finished { return }
                finished = true
                let shown = host
                host = nil // break the controller -> view -> closure cycle
                shown?.dismiss(animated: true) {
                    if let result = result, let encoded = SelectionCodec.encode(result) {
                        call.resolve(["selection": encoded])
                    } else {
                        call.resolve(["selection": NSNull()])
                    }
                }
            }
            let controller = UIHostingController(rootView: picker)
            // Only Cancel and Done close it, so the promise always settles.
            controller.isModalInPresentation = true
            host = controller
            presenter.present(controller, animated: true)
        }
    }

    @objc func begin(_ call: CAPPluginCall) {
        guard let raw = call.getObject("session"),
              let id = raw["id"] as? String, !id.isEmpty,
              let endsAt = BlueberryShieldPlugin.number(raw["endsAt"]) else {
            call.reject("begin needs session { id, endsAt, strict, blockSelection }")
            return
        }
        guard endsAt > ShieldShared.nowMs() else {
            call.reject("session.endsAt is in the past")
            return
        }
        let strict = raw["strict"] as? Bool ?? false
        let blockSelection = raw["blockSelection"] as? String

        Task { @MainActor in
            // A new session replaces any running one without an "ended" event:
            // JS started it, so JS already knows.
            if ShieldState.activeSession() != nil {
                ShieldStore.clear()
                ShieldState.setActiveSession(nil)
            }
            BlueberryShieldPlugin.stopSessionMonitors()

            let session = StoredSession(id: id, endsAt: endsAt, strict: strict,
                                        blockSelection: blockSelection, source: "app")
            ShieldState.setActiveSession(session)

            if BlueberryShieldPlugin.currentAuth() == "granted" {
                ShieldStore.apply(selection: SelectionCodec.decode(blockSelection), strict: strict)
                do {
                    try BlueberryShieldPlugin.monitorSession(id: id, endsAtMs: endsAt)
                } catch {
                    // The in-app timer still ends it while the app lives; a
                    // killed app keeps the shield until the next launch.
                    CAPLog.print("BlueberryShield: session monitor failed: \(error)")
                }
            }
            self.armTimer(id: id, endsAt: endsAt)
            call.resolve()
        }
    }

    @objc func end(_ call: CAPPluginCall) {
        let reason = call.getString("reason") == "time" ? "time" : "student"
        Task { @MainActor in
            self.endTimer?.cancel()
            self.endTimer = nil
            BlueberryShieldPlugin.stopSessionMonitors()
            if !ShieldLifecycle.endSession(id: nil, reason: reason) {
                // Nothing stored, but make sure no stray shield is left up.
                ShieldStore.clear()
            }
            self.replayPendingEvents()
            call.resolve()
        }
    }

    @objc func schedule(_ call: CAPPluginCall) {
        let rawRules = call.getArray("rules") ?? []
        var rules: [StoredRule] = []
        for value in rawRules {
            guard let obj = value as? JSObject,
                  let id = obj["id"] as? String, !id.isEmpty,
                  let start = obj["start"] as? String,
                  let minutes = BlueberryShieldPlugin.number(obj["minutes"]) else {
                call.reject("schedule: every rule needs id, days, start, minutes")
                return
            }
            let days = ((obj["days"] as? JSArray) ?? [])
                .compactMap { BlueberryShieldPlugin.number($0) }
                .map { Int($0) }
                .filter { (0...6).contains($0) }
            rules.append(StoredRule(id: id, days: Array(Set(days)).sorted(), start: start,
                                    minutes: Int(minutes), preset: obj["preset"] as? String ?? "custom",
                                    strict: obj["strict"] as? Bool ?? false,
                                    blockSelection: obj["blockSelection"] as? String))
        }
        let activityCount = rules.reduce(0) { $0 + $1.days.count }
        if activityCount > ShieldShared.maxRuleActivities {
            call.reject("schedule: \(activityCount) rule-days is more than iOS can monitor (\(ShieldShared.maxRuleActivities))")
            return
        }

        Task { @MainActor in
            ShieldState.setRules(rules)
            let center = DeviceActivityCenter()
            let old = center.activities.filter { $0.rawValue.hasPrefix(ShieldShared.rulePrefix) }
            if !old.isEmpty { center.stopMonitoring(old) }

            guard BlueberryShieldPlugin.currentAuth() == "granted" else {
                // Stored; they start monitoring the next time schedule is
                // called after the student grants access.
                call.resolve()
                return
            }
            var failures: [String] = []
            for rule in rules {
                guard let clock = BlueberryShieldPlugin.parseClock(rule.start) else {
                    failures.append("\(rule.id): bad start \(rule.start)")
                    continue
                }
                let hour = clock.hour
                let minute = clock.minute
                let length = max(rule.minutes, Int(ShieldShared.minimumInterval / 60))
                for day in rule.days {
                    let startTotal = hour * 60 + minute
                    let endTotal = startTotal + length
                    let endDay = (day + endTotal / 1440) % 7
                    let endMinuteOfDay = endTotal % 1440
                    let schedule = DeviceActivitySchedule(
                        intervalStart: DateComponents(hour: hour, minute: minute, weekday: day + 1),
                        intervalEnd: DateComponents(hour: endMinuteOfDay / 60, minute: endMinuteOfDay % 60,
                                                    weekday: endDay + 1),
                        repeats: true
                    )
                    let name = DeviceActivityName(ShieldShared.rulePrefix + rule.id + "." + String(day))
                    do {
                        try center.startMonitoring(name, during: schedule)
                    } catch {
                        failures.append("\(rule.id) day \(day): \(error)")
                    }
                }
            }
            if failures.isEmpty {
                call.resolve()
            } else {
                call.reject("schedule: " + failures.joined(separator: "; "))
            }
        }
    }

    @objc func status(_ call: CAPPluginCall) {
        Task { @MainActor in
            self.expireIfDue()
            if let active = ShieldState.activeSession() {
                var session: [String: Any] = [
                    "id": active.id,
                    "endsAt": active.endsAt,
                    "strict": active.strict
                ]
                if let selection = active.blockSelection {
                    session["blockSelection"] = selection
                } else {
                    session["blockSelection"] = NSNull()
                }
                call.resolve(["active": true, "session": session])
            } else {
                call.resolve(["active": false, "session": NSNull()])
            }
        }
    }

    // MARK: Session plumbing

    private func armTimer(id: String, endsAt: Double) {
        endTimer?.cancel()
        let delay = max(0, (endsAt - ShieldShared.nowMs()) / 1000)
        let work = DispatchWorkItem { [weak self] in
            BlueberryShieldPlugin.stopSessionMonitors()
            ShieldLifecycle.endSession(id: id, reason: "time")
            self?.replayPendingEvents()
        }
        endTimer = work
        DispatchQueue.main.asyncAfter(deadline: .now() + delay, execute: work)
    }

    /// Ends a session whose endsAt has passed (the app was asleep or killed and
    /// the monitor did not run, for example on the simulator).
    private func expireIfDue() {
        guard let active = ShieldState.activeSession(), active.endsAt <= ShieldShared.nowMs() else { return }
        BlueberryShieldPlugin.stopSessionMonitors()
        ShieldLifecycle.endSession(id: active.id, reason: "time")
    }

    /// Sends JS everything the extensions and the timer recorded. "ended" is
    /// retained until a listener takes it, so a cold start does not lose it.
    private func replayPendingEvents() {
        for event in ShieldState.drainEvents() {
            var data: [String: Any] = ["kind": event.kind, "at": event.at]
            switch event.kind {
            case "ended":
                data["reason"] = event.reason ?? "system"
            case "blockedAttempt":
                if let label = event.label {
                    data["label"] = label
                } else {
                    data["label"] = NSNull()
                }
            default:
                break
            }
            emit(data, retain: event.kind == "ended")
        }
    }

    private func emit(_ data: [String: Any], retain: Bool = false) {
        notifyListeners(BlueberryShieldPlugin.eventName, data: data, retainUntilConsumed: retain)
    }

    private func topViewController() -> UIViewController? {
        var top = bridge?.viewController
        while let presented = top?.presentedViewController {
            top = presented
        }
        return top
    }

    // MARK: Static helpers

    @MainActor
    static func currentAuth() -> String {
        switch AuthorizationCenter.shared.authorizationStatus {
        case .approved:
            return "granted"
        case .denied:
            return "denied"
        case .notDetermined:
            return "notDetermined"
        @unknown default:
            return "notDetermined"
        }
    }

    /// Starts a one-off DeviceActivity interval that ends at endsAt, so the
    /// ShieldMonitor extension lifts the shield even if the app is killed.
    /// iOS rejects intervals under 15 minutes, so a short session's interval
    /// starts in the past; only its end matters.
    static func monitorSession(id: String, endsAtMs: Double) throws {
        let end = Date(timeIntervalSince1970: endsAtMs / 1000)
        var start = Date()
        let minimum = ShieldShared.minimumInterval + 60
        if end.timeIntervalSince(start) < minimum {
            start = end.addingTimeInterval(-minimum)
        }
        let calendar = Calendar.current
        let parts: Set<Calendar.Component> = [.year, .month, .day, .hour, .minute, .second]
        let schedule = DeviceActivitySchedule(
            intervalStart: calendar.dateComponents(parts, from: start),
            intervalEnd: calendar.dateComponents(parts, from: end),
            repeats: false
        )
        try DeviceActivityCenter().startMonitoring(
            DeviceActivityName(ShieldShared.sessionPrefix + id), during: schedule)
    }

    static func stopSessionMonitors() {
        let center = DeviceActivityCenter()
        let sessions = center.activities.filter { $0.rawValue.hasPrefix(ShieldShared.sessionPrefix) }
        if !sessions.isEmpty { center.stopMonitoring(sessions) }
    }

    static func number(_ value: JSValue?) -> Double? {
        if let d = value as? Double { return d }
        if let i = value as? Int { return Double(i) }
        if let n = value as? NSNumber { return n.doubleValue }
        return nil
    }

    static func parseClock(_ text: String) -> (hour: Int, minute: Int)? {
        let parts = text.split(separator: ":")
        guard parts.count == 2, let h = Int(parts[0]), let m = Int(parts[1]),
              (0..<24).contains(h), (0..<60).contains(m) else { return nil }
        return (h, m)
    }
}

/// The system app picker in a sheet with Cancel and Done. App names and icons
/// are drawn by iOS; Blueberry only ever sees opaque tokens.
struct ShieldPickerView: View {
    @State private var selection: FamilyActivitySelection
    let onFinish: (FamilyActivitySelection?) -> Void

    init(initial: FamilyActivitySelection, onFinish: @escaping (FamilyActivitySelection?) -> Void) {
        _selection = State(initialValue: initial)
        self.onFinish = onFinish
    }

    var body: some View {
        NavigationView {
            FamilyActivityPicker(selection: $selection)
                .navigationTitle("Apps to block")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("Cancel") { onFinish(nil) }
                    }
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Done") { onFinish(selection) }
                    }
                }
        }
        .navigationViewStyle(.stack)
    }
}
