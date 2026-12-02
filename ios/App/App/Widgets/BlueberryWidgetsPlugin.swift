// The BlueberryWidgets Capacitor plugin: the web app's door to the home-screen
// and lock-screen widgets (the BlueberryWidgets extension target).
//
// JS face: BlueberryWidgetsPlugin in src/native/contracts.ts, driven by
// src/native/widgetBoot.ts through widgetSync.ts (throttled, whole writes).
//
//   write({ json })  validates the WidgetData JSON, stores it whole in the App
//                    Group under "widgetData", reloads every widget timeline
//   read()           { json } as the widget would see it, or null
//
// It also owns the other direction: a widget tap or the "Start focus" App
// Intent leaves a BlueberryRoute (Shared/WidgetShared.swift), and this plugin
// moves the web view to that tab once the page has loaded.
//
// Registered in BlueberryBridgeViewController.capacitorDidLoad().

import Foundation
import UIKit
import WidgetKit
import Capacitor

@objc(BlueberryWidgetsPlugin)
public class BlueberryWidgetsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "BlueberryWidgetsPlugin"
    public let jsName = "BlueberryWidgets"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "write", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "read", returnType: CAPPluginReturnPromise)
    ]

    private var observers: [NSObjectProtocol] = []

    /// How long a route waits for the first page load: 40 x 0.25 s.
    private static let routeRetries = 40
    private static let routeRetryDelay: TimeInterval = 0.25

    // MARK: Lifecycle

    override public func load() {
        let center = NotificationCenter.default
        observers.append(center.addObserver(
            forName: BlueberryRoute.requested, object: nil, queue: .main
        ) { [weak self] _ in
            self?.deliverPendingRoute()
        })
        // The intent may have run in the extension; its route crossed in the App Group.
        observers.append(center.addObserver(
            forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main
        ) { [weak self] _ in
            self?.deliverPendingRoute()
        })
        deliverPendingRoute()
    }

    deinit {
        observers.forEach { NotificationCenter.default.removeObserver($0) }
    }

    // MARK: Methods

    @objc func write(_ call: CAPPluginCall) {
        guard let json = call.getString("json"), let bytes = json.data(using: .utf8) else {
            call.reject("write needs { json }: a WidgetData JSON string")
            return
        }
        // Refuse what the widget could not read, so a bad write never blanks it.
        guard (try? JSONDecoder().decode(WidgetData.self, from: bytes)) != nil else {
            call.reject("write: json is not a WidgetData (src/native/contracts.ts)")
            return
        }
        WidgetStore.defaults.set(json, forKey: WidgetStore.dataKey)
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }

    @objc func read(_ call: CAPPluginCall) {
        if let json = WidgetStore.readJSON() {
            call.resolve(["json": json])
        } else {
            call.resolve(["json": NSNull()])
        }
    }

    // MARK: Routes from the widget

    /// Sets the hash once the web view has a page. On a cold launch the page
    /// is still loading when the route arrives, so it waits for it; the
    /// route stays in the App Group until it is delivered or the wait runs out.
    private func deliverPendingRoute(attempt: Int = 0) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            guard let webView = self.bridge?.webView, webView.url != nil, !webView.isLoading else {
                if attempt < BlueberryWidgetsPlugin.routeRetries {
                    DispatchQueue.main.asyncAfter(deadline: .now() + BlueberryWidgetsPlugin.routeRetryDelay) {
                        self.deliverPendingRoute(attempt: attempt + 1)
                    }
                } else {
                    _ = BlueberryRoute.take() // too late to be what the student tapped for
                }
                return
            }
            guard let route = BlueberryRoute.take() else { return }
            // route.hash comes from a fixed enum, never from the URL text.
            webView.evaluateJavaScript("window.location.hash = '\(route.hash)'", completionHandler: nil)
        }
    }
}
