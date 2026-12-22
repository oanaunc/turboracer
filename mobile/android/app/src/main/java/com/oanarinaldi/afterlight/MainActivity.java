package com.oanarinaldi.afterlight;

import android.annotation.SuppressLint;
import android.app.AlertDialog;
import android.content.Intent;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.webkit.*;
import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.core.view.*;
import java.io.*;
import java.util.*;

/** Full-screen shell around the bundled game. Nothing is fetched from the network. */
public final class MainActivity extends ComponentActivity {
    private static final String HOME = "https://appassets.androidplatform.net/";
    private static final Map<String, String> TYPES = Map.ofEntries(Map.entry("html", "text/html"), Map.entry("js", "text/javascript"), Map.entry("css", "text/css"), Map.entry("json", "application/json"), Map.entry("webp", "image/webp"), Map.entry("jpg", "image/jpeg"), Map.entry("png", "image/png"), Map.entry("woff2", "font/woff2"), Map.entry("woff", "font/woff"), Map.entry("m4a", "audio/mp4"), Map.entry("wav", "audio/wav"), Map.entry("txt", "text/plain"));
    private WebView web;
    private FestivalStore store;

    @SuppressLint("SetJavaScriptEnabled") @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().getAttributes().layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        hideBars();
        store = new FestivalStore(this, data ->
            web.evaluateJavascript("window.afterlightStore?.(" + data + ")", null));
        start();
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() { web.evaluateJavascript("window.afterlightBack ? window.afterlightBack() : false", v -> { if ("false".equals(v)) finish(); }); }
        });
    }
    private void hideBars() {
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        c.hide(WindowInsetsCompat.Type.systemBars()); c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
    }
    @Override public void onWindowFocusChanged(boolean focused) { super.onWindowFocusChanged(focused); if (focused) hideBars(); }

    @SuppressLint("SetJavaScriptEnabled") private void start() {
        web = new WebView(this); web.setBackgroundColor(0xff0a0d12);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW); s.setMediaPlaybackRequiresUserGesture(false); s.setSupportZoom(false); s.setTextZoom(100);
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return serve(r); }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !r.getUrl().toString().startsWith(HOME); }
            // Android may stop the page under memory pressure; start again on the home screen instead of closing.
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { v.destroy(); start(); return true; }
        });
        if (BuildConfig.DEBUG) web.setWebChromeClient(new WebChromeClient() { @Override public boolean onConsoleMessage(ConsoleMessage m) { android.util.Log.d("AfterlightWeb", m.message() + " @ " + m.sourceId() + ":" + m.lineNumber()); return true; } });
        web.addJavascriptInterface(new Bridge(), "AfterlightNative");
        setContentView(web);
        String q = BuildConfig.DEBUG ? getIntent().getStringExtra("query") : null;
        web.loadUrl(HOME + "index.html" + (q == null ? "" : "?" + q));
    }
    private WebResourceResponse serve(WebResourceRequest r) {
        Uri u = r.getUrl(); String path = u.getPath() == null ? "" : u.getPath().replaceFirst("^/", "");
        if (!u.toString().startsWith(HOME) || path.contains("..")) return empty(403, "Offline only");
        String type = TYPES.getOrDefault(path.substring(path.lastIndexOf('.') + 1), "application/octet-stream"), range = r.getRequestHeaders().get("Range");
        try {
            InputStream in = getAssets().open("game/" + path); int size = in.available(); Map<String, String> h = new HashMap<>(); h.put("Accept-Ranges", "bytes");
            if (range != null && range.startsWith("bytes=")) {
                String[] p = range.substring(6).split("-"); int a = p[0].isEmpty() ? 0 : Integer.parseInt(p[0]), b = p.length > 1 ? Math.min(Integer.parseInt(p[1]), size - 1) : size - 1;
                if (a <= b) {
                    byte[] part = new byte[b - a + 1]; for (long left = a; left > 0;) { long n = in.skip(left); if (n <= 0) break; left -= n; }
                    new DataInputStream(in).readFully(part); in.close(); h.put("Content-Range", "bytes " + a + "-" + b + "/" + size); h.put("Content-Length", String.valueOf(part.length));
                    return new WebResourceResponse(type, null, 206, "Partial Content", h, new ByteArrayInputStream(part));
                }
            }
            h.put("Content-Length", String.valueOf(size));
            return new WebResourceResponse(type, type.startsWith("text/") ? "UTF-8" : null, 200, "OK", h, in);
        } catch (IOException | NumberFormatException e) { return empty(404, "Not Found"); }
    }
    private static WebResourceResponse empty(int code, String why) { return new WebResourceResponse("text/plain", "UTF-8", code, why, Collections.emptyMap(), new ByteArrayInputStream(new byte[0])); }

    private final class Bridge {
        @JavascriptInterface public void store(String action, String sku) {
            runOnUiThread(() -> store.handle(action, sku));
        }
        @JavascriptInterface public void haptic(double v) { runOnUiThread(() -> web.performHapticFeedback(v > .7 ? HapticFeedbackConstants.LONG_PRESS : HapticFeedbackConstants.KEYBOARD_TAP)); }
        @JavascriptInterface public void open(String url) {
            runOnUiThread(() -> {
                if (url.startsWith("https://oanarinaldi.com/")) startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                else if (url.equals(HOME + "credits.txt")) {
                    try (Reader in = new InputStreamReader(getAssets().open("game/credits.txt"), java.nio.charset.StandardCharsets.UTF_8)) {
                        StringBuilder credits = new StringBuilder();
                        char[] buffer = new char[2048];
                        for (int n; (n = in.read(buffer)) != -1;) credits.append(buffer, 0, n);
                        new AlertDialog.Builder(MainActivity.this).setTitle("Credits").setMessage(credits.toString())
                                .setPositiveButton("Close", null).show();
                    } catch (IOException ignored) {}
                }
            });
        }
    }
    @Override protected void onPause() { web.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); store.handle("refresh", ""); }
    @Override protected void onDestroy() { store.close(); web.destroy(); super.onDestroy(); }
}
