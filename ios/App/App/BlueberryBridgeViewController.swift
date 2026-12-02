import UIKit
import Capacitor

/// Registers Blueberry's own plugins, which live in this app target rather
/// than in an npm package (so `cap sync` never lists them). Capacitor calls
/// capacitorDidLoad() before the web view loads, so they exist by the time JS
/// asks for them. Another local plugin (BlueberryWidgets) adds one line here.
class BlueberryBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(BlueberryShieldPlugin())
        bridge?.registerPluginInstance(BlueberryWidgetsPlugin())
    }
}
