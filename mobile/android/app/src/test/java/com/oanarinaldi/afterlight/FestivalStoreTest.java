package com.oanarinaldi.afterlight;

import android.app.Activity;
import android.text.TextUtils;
import com.android.billingclient.api.*;
import org.json.JSONObject;
import org.junit.*;
import org.mockito.MockedStatic;
import java.util.*;

import static com.android.billingclient.api.BillingClient.BillingResponseCode.*;
import static org.junit.Assert.*;
import static org.mockito.Mockito.*;

/** The real FestivalStore with a local Play client double. No Play account or payment. */
public class FestivalStoreTest {
    private static final String APP = "com.oanarinaldi.afterlight";
    private static final String TRACK = APP + ".track.1", TUNE = APP + ".tune.7";
    private final Activity host = mock(Activity.class);
    private final BillingClient play = mock(BillingClient.class);
    private final List<JSONObject> messages = new ArrayList<>();
    private final List<Purchase> records = new ArrayList<>();
    private int responseCode = OK;
    private FestivalStore store;
    private MockedStatic<TextUtils> text;

    private BillingResult result(int code) {
        BillingResult result = mock(BillingResult.class);
        when(result.getResponseCode()).thenReturn(code);
        return result;
    }
    private Purchase record(String sku, int state, String token) {
        Purchase p = mock(Purchase.class);
        when(p.getProducts()).thenReturn(Collections.singletonList(sku));
        when(p.getPurchaseState()).thenReturn(state);
        when(p.getPurchaseToken()).thenReturn(token);
        when(p.getPackageName()).thenReturn(APP);
        return p;
    }
    private ProductDetails product(String sku) {
        // BillingFlowParams also reads non-null internal strings for optional metadata.
        ProductDetails p = mock(ProductDetails.class, call ->
            call.getMethod().getReturnType() == String.class ? "" : RETURNS_DEFAULTS.answer(call));
        ProductDetails.OneTimePurchaseOfferDetails offer = mock(ProductDetails.OneTimePurchaseOfferDetails.class);
        when(offer.getFormattedPrice()).thenReturn("$0.99");
        when(offer.getOfferToken()).thenReturn("test-offer");
        when(p.getProductId()).thenReturn(sku);
        when(p.getProductType()).thenReturn("inapp");
        when(p.getOneTimePurchaseOfferDetails()).thenReturn(offer);
        return p;
    }
    private JSONObject last() { return messages.get(messages.size() - 1); }

    @Before public void connect() {
        text = mockStatic(TextUtils.class);
        text.when(() -> TextUtils.isEmpty(nullable(CharSequence.class))).thenAnswer(i -> {
            CharSequence s = i.getArgument(0);
            return s == null || s.length() == 0;
        });
        when(host.getPackageName()).thenReturn(APP);
        doAnswer(i -> { i.<Runnable>getArgument(0).run(); return null; }).when(host).runOnUiThread(any());
        try (MockedStatic<BillingClient> billing = mockStatic(BillingClient.class)) {
            BillingClient.Builder builder = mock(BillingClient.Builder.class, RETURNS_SELF);
            billing.when(() -> BillingClient.newBuilder(host)).thenReturn(builder);
            when(builder.build()).thenReturn(play);
            store = new FestivalStore(host, messages::add);
            verify(builder).setListener(store);
        }
        doAnswer(i -> {
            i.<PurchasesResponseListener>getArgument(1).onQueryPurchasesResponse(result(responseCode), new ArrayList<>(records));
            return null;
        }).when(play).queryPurchasesAsync(any(QueryPurchasesParams.class), any());
        doAnswer(i -> {
            List<ProductDetails> products = Arrays.asList(product(TRACK), product(TUNE), product(APP + ".tune.12"));
            i.<ProductDetailsResponseListener>getArgument(1).onProductDetailsResponse(result(OK), QueryProductDetailsResult.create(products, Collections.emptyList()));
            return null;
        }).when(play).queryProductDetailsAsync(any(), any());
        doReturn(result(OK)).when(play).launchBillingFlow(eq(host), any());
        store.handle("refresh", "");
        verify(play).startConnection(store);
        store.onBillingSetupFinished(result(OK));
    }
    @After public void close() {
        if (store != null) store.close();
        if (text != null) text.close();
    }
    @Test public void purchaseIsPermanentAndAcknowledgedOnce() throws Exception {
        assertEquals(2, last().getJSONObject("prices").length());
        assertEquals("$0.99", last().getJSONObject("prices").getString(TRACK));
        store.handle("buy", TRACK);
        verify(play).launchBillingFlow(eq(host), any());
        records.add(record(TRACK, Purchase.PurchaseState.PURCHASED, "token"));
        store.onPurchasesUpdated(result(OK), records);
        assertEquals("paid", last().getString("status"));
        assertEquals(TRACK, last().getJSONArray("owned").getString(0));
        store.handle("restore", "");
        assertEquals("restored", last().getString("status"));
        verify(play, times(1)).acknowledgePurchase(any(), any());
        verify(play, never()).consumeAsync(any(), any());
    }
    @Test public void pendingPaymentWaitsForPlayConfirmation() throws Exception {
        store.handle("buy", TUNE);
        records.add(record(TUNE, Purchase.PurchaseState.PENDING, "token"));
        store.onPurchasesUpdated(result(OK), records);
        assertEquals("asked", last().getString("status"));
        assertEquals(0, last().getJSONArray("owned").length());
        verify(play, never()).acknowledgePurchase(any(), any());
        records.set(0, record(TUNE, Purchase.PurchaseState.PURCHASED, "token"));
        store.onPurchasesUpdated(result(OK), records);
        assertEquals(TUNE, last().getJSONArray("owned").getString(0));
        verify(play).acknowledgePurchase(any(), any());
    }
    @Test public void cancellationOrOfflineFailureDoesNotReplaceEntitlements() throws Exception {
        store.handle("buy", TUNE);
        store.onPurchasesUpdated(result(USER_CANCELED), null);
        assertEquals("closed", last().getString("status"));
        assertFalse(last().has("owned"));
        responseCode = SERVICE_UNAVAILABLE;
        store.handle("restore", "");
        assertFalse(last().has("owned"));
        verify(play, never()).acknowledgePurchase(any(), any());
    }
    @Test public void restoreFiltersInvalidRecordsAndDropsRefundedItems() throws Exception {
        Purchase foreign = record(TRACK, Purchase.PurchaseState.PURCHASED, "other");
        when(foreign.getPackageName()).thenReturn("another.app");
        records.add(foreign);
        records.add(record(TRACK, Purchase.PurchaseState.PURCHASED, ""));
        records.add(record(APP + ".track.0", Purchase.PurchaseState.PURCHASED, "unknown"));
        records.add(record(TUNE, Purchase.PurchaseState.PURCHASED, "valid"));
        store.handle("restore", "");
        assertEquals(1, last().getJSONArray("owned").length());
        assertEquals(TUNE, last().getJSONArray("owned").getString(0));
        records.clear();
        store.handle("restore", "");
        assertEquals(0, last().getJSONArray("owned").length());
        verify(play, times(1)).acknowledgePurchase(any(), any());
    }
    @Test public void alreadyOwnedRestoresAccessWithoutAcknowledgingAgain() throws Exception {
        Purchase prior = record(TUNE, Purchase.PurchaseState.PURCHASED, "prior");
        when(prior.isAcknowledged()).thenReturn(true);
        records.add(prior);
        doReturn(result(ITEM_ALREADY_OWNED)).when(play).launchBillingFlow(eq(host), any());
        store.handle("buy", TUNE);
        assertEquals("paid", last().getString("status"));
        assertEquals(TUNE, last().getJSONArray("owned").getString(0));
        verify(play, never()).acknowledgePurchase(any(), any());
    }
    @Test public void unknownOrConcurrentRequestNeverLaunchesAnotherPayment() throws Exception {
        store.handle("buy", APP + ".tune.12");
        verify(play, never()).launchBillingFlow(any(), any());
        store.handle("buy", TRACK);
        store.handle("buy", TUNE);
        verify(play, times(1)).launchBillingFlow(eq(host), any());
        assertEquals("silent", last().getString("status"));
        assertEquals(TUNE, last().getString("sku"));
        store.onPurchasesUpdated(result(USER_CANCELED), null);
        assertEquals(TRACK, last().getString("sku"));
    }
    @Test public void retriesAcknowledgementAfterTemporaryFailure() {
        android.view.Window window = mock(android.view.Window.class);
        android.view.View view = mock(android.view.View.class);
        when(host.getWindow()).thenReturn(window);
        when(window.getDecorView()).thenReturn(view);
        doAnswer(i -> { i.<Runnable>getArgument(0).run(); return true; })
            .when(view).postDelayed(any(), anyLong());
        Purchase p = record(TRACK, Purchase.PurchaseState.PURCHASED, "retry");
        records.add(p);
        doAnswer(i -> {
            assertEquals("retry", i.<AcknowledgePurchaseParams>getArgument(0).getPurchaseToken());
            i.<AcknowledgePurchaseResponseListener>getArgument(1).onAcknowledgePurchaseResponse(result(SERVICE_UNAVAILABLE));
            return null;
        }).doAnswer(i -> {
            when(p.isAcknowledged()).thenReturn(true);
            i.<AcknowledgePurchaseResponseListener>getArgument(1).onAcknowledgePurchaseResponse(result(OK));
            return null;
        }).when(play).acknowledgePurchase(any(), any());
        store.handle("restore", "");
        store.handle("refresh", "");
        verify(view).postDelayed(any(), eq(2000L));
        verify(play, times(2)).acknowledgePurchase(any(), any());
    }
}
