// DeviceActivity monitor extension. iOS runs this in its own process at the
// start and end of each monitored interval, even when Blueberry is not
// running, so a focus session's shield always comes down at endsAt.
//
//   "session.<id>"        one-off interval set by begin(); its end lifts the shield
//   "rule.<ruleId>.<day>" weekly interval set by schedule(); its start raises
//                         the rule's shield, its end lifts it
//
// State is read from and written to the App Group (ShieldShared.swift).

import Foundation
import DeviceActivity
import ManagedSettings
import FamilyControls

class ShieldMonitorExtension: DeviceActivityMonitor {
    override func intervalDidStart(for activity: DeviceActivityName) {
        super.intervalDidStart(for: activity)
        let name = activity.rawValue

        if name.hasPrefix(ShieldShared.sessionPrefix) {
            // A short session's interval starts in the past and fires this at
            // once. Re-assert the app's shield in case its write raced.
            let id = String(name.dropFirst(ShieldShared.sessionPrefix.count))
            if let active = ShieldState.activeSession(), active.id == id {
                ShieldStore.apply(selection: SelectionCodec.decode(active.blockSelection), strict: active.strict)
            }
            return
        }

        guard let ruleId = ShieldLifecycle.ruleId(fromActivity: name),
              let rule = ShieldState.rules().first(where: { $0.id == ruleId }) else { return }
        // A session the student started by hand wins over a schedule.
        if let active = ShieldState.activeSession(), active.source == "app",
           active.endsAt > ShieldShared.nowMs() {
            return
        }
        let minutes = max(rule.minutes, Int(ShieldShared.minimumInterval / 60))
        let session = StoredSession(
            id: ShieldShared.rulePrefix + rule.id,
            endsAt: ShieldShared.nowMs() + Double(minutes) * 60_000,
            strict: rule.strict,
            blockSelection: rule.blockSelection,
            source: "rule"
        )
        ShieldState.setActiveSession(session)
        ShieldStore.apply(selection: SelectionCodec.decode(rule.blockSelection), strict: rule.strict)
    }

    override func intervalDidEnd(for activity: DeviceActivityName) {
        super.intervalDidEnd(for: activity)
        let name = activity.rawValue

        if name.hasPrefix(ShieldShared.sessionPrefix) {
            let id = String(name.dropFirst(ShieldShared.sessionPrefix.count))
            // Only the session this interval belongs to: a stopped, older
            // interval must not take down a newer session's shield.
            ShieldLifecycle.endSession(id: id, reason: "time")
            return
        }

        if let ruleId = ShieldLifecycle.ruleId(fromActivity: name) {
            ShieldLifecycle.endSession(id: ShieldShared.rulePrefix + ruleId, reason: "time")
        }
    }
}
