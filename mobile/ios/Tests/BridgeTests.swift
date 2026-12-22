import StoreKitTest
import WebKit
import XCTest
@testable import Afterlight

/// Exercises the production message handler and callback in the app's own custom URL scheme.
final class BridgeTests: XCTestCase {
    @MainActor func testWebKitStoreKitRoundTrip() async throws {
        continueAfterFailure = false
        let session = try SKTestSession(configurationFileNamed: "Afterlight")
        session.resetToDefaultState()
        session.clearTransactions()
        session.disableDialogs = true
        session.storefront = "USA"
        defer { session.clearTransactions() }

        let controller = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap {
            ($0 as? UIWindowScene)?.windows.first?.rootViewController as? GameController
        }.first)
        let web = try XCTUnwrap(controller.view.subviews.compactMap { $0 as? WKWebView }.first)
        for _ in 0..<120 {
            if (try? await web.evaluateJavaScript("typeof window.afterlightStore === 'function'") as? Bool) == true { break }
            try await Task.sleep(for: .milliseconds(250))
        }
        XCTAssertEqual(web.url?.host, "game")
        // Start after the hosted app has a foreground scene and the local store has initialized.
        for _ in 0..<120 {
            if web.window?.windowScene?.activationState == .foregroundActive,
               (try? await web.evaluateJavaScript("window.ready === true") as? Bool) == true { break }
            try await Task.sleep(for: .milliseconds(250))
        }
        // Intercept test receipts so they never get written into a player's save.
        let result = try await web.callAsyncJavaScript("""
        const gameCallback = window.afterlightStore
        if (!gameCallback) return 'game bridge not installed'
        try {
            const ask = (store, sku = '') => new Promise(resolve => {
                const timer = setTimeout(() => resolve({status: 'timeout'}), 12000)
                window.afterlightStore = data => {
                    if (data.action !== store || (store === 'refresh' && !data.prices[track])) return
                    clearTimeout(timer)
                    resolve(data)
                }
                window.webkit.messageHandlers.afterlight.postMessage({store, sku})
            })
            const track = 'com.oanarinaldi.afterlight.track.1'
            const tune = 'com.oanarinaldi.afterlight.tune.7'
            const catalog = await ask('refresh')
            if (Object.keys(catalog.prices || {}).length !== 31) return 'catalog ' + catalog.status
            for (const id of [track, tune]) {
                if (catalog.prices[id] !== '$0.99') return 'price'
                const result = await ask('buy', id)
                if (result.status !== 'paid' || !result.owned.includes(id)) return 'purchase ' + result.status + ' ' + id + ' ' + JSON.stringify(result.owned)
            }
            const restore = await ask('restore')
            if (!restore.owned?.includes(track) || !restore.owned?.includes(tune)) return 'restore ' + restore.status
            return 'ok'
        } finally {
            window.afterlightStore = gameCallback
        }
        """, arguments: [:], in: nil, contentWorld: .page)
        XCTAssertEqual(result as? String, "ok")
    }
}
