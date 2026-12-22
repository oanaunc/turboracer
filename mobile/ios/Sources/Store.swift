import Foundation
import StoreKit

/// All products are permanent unlocks. Coin purchases are recorded separately by the game.
@MainActor final class FestivalStore {
    private static let ids = Set((1...19).map { "com.oanarinaldi.afterlight.track.\($0)" }
        + (0...11).map { "com.oanarinaldi.afterlight.tune.\($0)" })
    private var products: [String: Product] = [:]
    private var listener: Task<Void, Never>?
    private var busy = false
    private var loading = false
    var deliver: (([String: Any]) -> Void)?

    init() {
        listener = Task { [weak self] in
            for await result in Transaction.updates {
                guard let self, case .verified(let transaction) = result,
                      Self.ids.contains(transaction.productID) else { continue }
                await self.report()
                await transaction.finish()
            }
        }
    }
    deinit { listener?.cancel() }

    private func report(_ action: String = "refresh", sku: String = "", status: String = "ok") async {
        var owned = Set<String>()
        for await result in Transaction.currentEntitlements {
            guard case .verified(let transaction) = result, transaction.revocationDate == nil,
                  transaction.productType == .nonConsumable, Self.ids.contains(transaction.productID) else { continue }
            owned.insert(transaction.productID)
        }
        deliver?(["owned": Array(owned), "prices": products.mapValues(\.displayPrice),
                  "action": action, "sku": sku, "status": status])
    }

    func handle(_ action: String, sku: String) async {
        if action == "refresh" {
            await report()
            guard !loading else { return }
            loading = true
            defer { loading = false }
            if let catalog = try? await Product.products(for: Self.ids) {
                products = Dictionary(uniqueKeysWithValues: catalog.filter { $0.type == .nonConsumable }.map { ($0.id, $0) })
            }
            await report()
            return
        }
        guard !busy else { await report(action, sku: sku, status: "silent"); return }
        busy = true
        defer { busy = false }
        do {
            if action == "restore" {
                try await AppStore.sync()
                await report("restore", status: "restored")
                return
            }
            guard action == "buy", let product = products[sku], AppStore.canMakePayments else {
                await report(action, sku: sku, status: "failed")
                return
            }
            switch try await product.purchase() {
            case .success(.verified(let transaction)) where transaction.productID == sku && transaction.revocationDate == nil:
                await report("buy", sku: sku, status: "paid")
                await transaction.finish()
            case .userCancelled: await report("buy", sku: sku, status: "closed")
            case .pending: await report("buy", sku: sku, status: "asked")
            default: await report("buy", sku: sku, status: "silent")
            }
        } catch { await report(action, sku: sku, status: "silent") }
    }
}
