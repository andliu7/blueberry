// ShieldConfiguration extension: what a blocked app shows instead of itself.
// Bloom, "Focus session on", and when the session ends, in the student's
// local time. iOS calls this in its own process when a shielded app opens.

import Foundation
import UIKit
import ManagedSettings
import ManagedSettingsUI

class ShieldConfigurationExtension: ShieldConfigurationDataSource {
    // Blueberry palette: primary #2742a5 on a pale lavender ground.
    private static let ground = UIColor(red: 0xF3 / 255.0, green: 0xF1 / 255.0, blue: 0xFC / 255.0, alpha: 1)
    private static let primary = UIColor(red: 0x27 / 255.0, green: 0x42 / 255.0, blue: 0xA5 / 255.0, alpha: 1)
    private static let ink = UIColor(red: 0x1E / 255.0, green: 0x1B / 255.0, blue: 0x3A / 255.0, alpha: 1)

    override func configuration(shielding application: Application) -> ShieldConfiguration {
        makeConfiguration()
    }

    override func configuration(shielding application: Application, in category: ActivityCategory) -> ShieldConfiguration {
        makeConfiguration()
    }

    override func configuration(shielding webDomain: WebDomain) -> ShieldConfiguration {
        makeConfiguration()
    }

    override func configuration(shielding webDomain: WebDomain, in category: ActivityCategory) -> ShieldConfiguration {
        makeConfiguration()
    }

    private func makeConfiguration() -> ShieldConfiguration {
        ShieldConfiguration(
            backgroundBlurStyle: .systemUltraThinMaterialLight,
            backgroundColor: Self.ground,
            icon: Self.bloom(),
            title: ShieldConfiguration.Label(text: "Focus session on", color: Self.ink),
            subtitle: ShieldConfiguration.Label(text: subtitleText(), color: Self.ink),
            primaryButtonLabel: ShieldConfiguration.Label(text: "Back to studying", color: .white),
            primaryButtonBackgroundColor: Self.primary,
            secondaryButtonLabel: nil
        )
    }

    private func subtitleText() -> String {
        guard let active = ShieldState.activeSession() else {
            return "Bloom is keeping this closed for now."
        }
        let end = Date(timeIntervalSince1970: active.endsAt / 1000)
        let formatter = DateFormatter()
        formatter.dateStyle = .none
        formatter.timeStyle = .short
        return "Back at \(formatter.string(from: end))"
    }

    /// Bloom, the same picture as the web app's icon (public/icon-512.png),
    /// bundled in this extension as Bloom.png.
    private static func bloom() -> UIImage? {
        UIImage(named: "Bloom", in: Bundle(for: ShieldConfigurationExtension.self), compatibleWith: nil)
    }
}
