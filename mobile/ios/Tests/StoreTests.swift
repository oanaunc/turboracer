import XCTest
import StoreKitTest
@testable import Afterlight

final class StoreTests: XCTestCase {
    @MainActor func testFestivalStore() async throws {
        continueAfterFailure = false
        let session = try SKTestSession(configurationFileNamed: "Afterlight")
        session.resetToDefaultState()
        session.clearTransactions()
        session.disableDialogs = true
        session.storefront = "USA"
        defer { session.clearTransactions() }
        let store = FestivalStore()
        var last: [String: Any] = [:]
        var buys = [String]()
        store.deliver = { message in
            last = message
            if message["action"] as? String == "buy" { buys.append(message["status"] as? String ?? "") }
        }
        let track = "com.oanarinaldi.afterlight.track.1"
        let tune = "com.oanarinaldi.afterlight.tune.7"
        await store.handle("refresh", sku: "")
        let prices = try XCTUnwrap(last["prices"] as? [String: String])
        XCTAssertEqual(prices.count, 31)
        XCTAssertEqual(Set(prices.values), ["$0.99"])
        await store.handle("buy", sku: track)
        await store.handle("buy", sku: tune)
        XCTAssertEqual(buys, ["paid", "paid"])
        await store.handle("restore", sku: "")
        XCTAssertEqual(Set(last["owned"] as? [String] ?? []), [track, tune])
        let purchase = try XCTUnwrap(session.allTransactions().first { $0.productIdentifier == track })
        try session.refundTransaction(identifier: purchase.identifier)
        await store.handle("refresh", sku: "")
        XCTAssertEqual(last["owned"] as? [String], [tune])
    }
}
