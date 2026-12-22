package com.oanarinaldi.afterlight;

import android.app.Activity;
import com.android.billingclient.api.*;
import org.json.*;
import java.util.*;
import java.util.function.Consumer;
import static com.android.billingclient.api.BillingClient.BillingResponseCode.*;
import static com.android.billingclient.api.BillingClient.ProductType.INAPP;

/** One-time products, never consumed. Only a completed purchase returned by Play unlocks content. */
final class FestivalStore implements PurchasesUpdatedListener, BillingClientStateListener {
    private final Activity host;
    private final BillingClient client;
    private final Consumer<JSONObject> deliver;
    private final Set<String> ids = new LinkedHashSet<>(), acknowledging = new HashSet<>();
    private final Map<String, ProductDetails> catalog = new HashMap<>();
    private boolean connecting, connected, disposed, loading;
    private String buying;
    private int queryNumber;

    FestivalStore(Activity host, Consumer<JSONObject> deliver) {
        this.host = host;
        this.deliver = deliver;
        for (int i=1; i<=19; i++) ids.add("com.oanarinaldi.afterlight.track." + i);
        for (int i=0; i<12; i++) ids.add("com.oanarinaldi.afterlight.tune." + i);
        client = BillingClient.newBuilder(host).setListener(this)
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .enableAutoServiceReconnection().build();
    }
    void close() { disposed = true; client.endConnection(); }
    void handle(String action, String sku) {
        if (disposed) return;
        if (!connected) {
            if (!connecting) { connecting = true; client.startConnection(this); }
            if (!"refresh".equals(action)) emit(action, sku, "silent", null);
            return;
        }
        if ("buy".equals(action)) { buy(sku); return; }
        if ("restore".equals(action)) { query("restore", "", "restored"); return; }
        refresh();
    }
    @Override public void onBillingSetupFinished(BillingResult result) {
        host.runOnUiThread(() -> {
            connecting = false;
            connected = result.getResponseCode() == OK;
            if (connected && !disposed) refresh();
        });
    }
    @Override public void onBillingServiceDisconnected() { /* Play reconnects on the next query. */ }
    private void refresh() {
        query("refresh", "", "ok");
        if (loading) return;
        loading = true;
        List<QueryProductDetailsParams.Product> items = new ArrayList<>();
        for (String id : ids) items.add(QueryProductDetailsParams.Product.newBuilder().setProductType(INAPP).setProductId(id).build());
        client.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(items).build(), (result, details) ->
            host.runOnUiThread(() -> {
                loading = false;
                if (disposed || result.getResponseCode() != OK) return;
                catalog.clear();
                for (ProductDetails p : details.getProductDetailsList()) {
                    if (ids.contains(p.getProductId()) && p.getOneTimePurchaseOfferDetails() != null) catalog.put(p.getProductId(), p);
                }
                Map<String,String> prices = new HashMap<>();
                catalog.forEach((id,p) -> prices.put(id, p.getOneTimePurchaseOfferDetails().getFormattedPrice()));
                deliver.accept(new JSONObject(Collections.singletonMap("prices", prices)));
            }));
    }
    private void buy(String sku) {
        ProductDetails p = catalog.get(sku);
        if (p == null || buying != null) { emit("buy", sku, "silent", null); return; }
        BillingFlowParams.ProductDetailsParams.Builder builder = BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(p);
        String token = p.getOneTimePurchaseOfferDetails().getOfferToken();
        if (token != null && !token.isEmpty()) builder.setOfferToken(token);
        buying = sku;
        BillingResult result = client.launchBillingFlow(host, BillingFlowParams.newBuilder()
            .setProductDetailsParamsList(Collections.singletonList(builder.build())).build());
        if (result.getResponseCode() != OK) onPurchasesUpdated(result, null);
    }
    @Override public void onPurchasesUpdated(BillingResult result, List<Purchase> list) {
        host.runOnUiThread(() -> {
            if (disposed) return;
            String sku = buying;
            buying = null;
            if (sku == null) { query("refresh", "", "ok"); return; }
            int code = result.getResponseCode();
            if (code == USER_CANCELED) { emit("buy", sku, "closed", null); return; }
            if (code != OK && code != ITEM_ALREADY_OWNED) { emit("buy", sku, "silent", null); return; }
            boolean pending = list != null && list.stream().anyMatch(p -> p.getProducts().contains(sku) &&
                p.getPurchaseState() == Purchase.PurchaseState.PENDING);
            query("buy", sku, pending ? "asked" : "silent");
        });
    }
    private void query(String action, String sku, String fallback) {
        int serial = ++queryNumber;
        client.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(INAPP).build(), (result, list) ->
            host.runOnUiThread(() -> {
                if (disposed || (serial != queryNumber && "refresh".equals(action))) return;
                if (result.getResponseCode() != OK) { emit(action, sku, "silent", null); return; }
                Set<String> owned = new HashSet<>();
                List<String> tokens = new ArrayList<>();
                for (Purchase p : list) {
                    if (p.getPurchaseState() != Purchase.PurchaseState.PURCHASED ||
                        !host.getPackageName().equals(p.getPackageName()) || p.getPurchaseToken().isEmpty()) continue;
                    for (String id : p.getProducts()) if (ids.contains(id)) {
                        owned.add(id);
                        if (!p.isAcknowledged()) tokens.add(p.getPurchaseToken());
                    }
                }
                emit(action, sku, owned.contains(sku) ? "paid" : fallback, owned);
                for (String token : tokens) if (acknowledging.add(token)) acknowledge(token, 0);
            }));
    }
    private void acknowledge(String token, int attempt) {
        if (disposed) return;
        client.acknowledgePurchase(AcknowledgePurchaseParams.newBuilder().setPurchaseToken(token).build(),
            result -> host.runOnUiThread(() -> {
                if (result.getResponseCode() != OK && attempt < 4 && !disposed) {
                    host.getWindow().getDecorView().postDelayed(() -> acknowledge(token, attempt + 1), 2000L << attempt);
                } else acknowledging.remove(token);
            }));
    }
    private void emit(String action, String sku, String status, Set<String> owned) {
        if (disposed) return;
        Map<String,Object> info = new HashMap<>();
        info.put("action", action); info.put("sku", sku); info.put("status", status);
        if (owned != null) info.put("owned", new JSONArray(owned));
        deliver.accept(new JSONObject(info));
    }
}
