package org.fourplay.android;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.provider.Settings;
import android.graphics.Color;
import android.graphics.Rect;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.DisplayMetrics;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebStorage;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * FourPlay — Open-source 10-foot Android TV client for Channel 4 (UK).
 *
 * Hosts Channel 4's Big Screen Google TV application inside a Widevine-enabled
 * WebView with 1080p/4K viewport normalization, a broadcast-grade 5-channel EPG
 * Grid with live PiP preview, Now & Next channel zapping, and full TV remote &
 * HDMI-CEC media key translation.
 */
public final class MainActivity extends Activity {

    public static final String APP_VERSION = "1.3.0";
    private static final String GITHUB_LATEST_RELEASE_URL =
            "https://api.github.com/repos/mehmehspezumweh/fourplay/releases/latest";

    public static final String ENDPOINT_GOOGLE_TV =
            "https://google.bsd.client.streaming.channel4.com/webapp/index.html";
    public static final String ENDPOINT_YOUVIEW_FALLBACK =
            "https://yvweb.channel4.com/yvwebapp/index.html?device=google";

    private static final String PREFS_NAME = "fourplay_prefs";
    private static final String KEY_USE_FALLBACK_ENDPOINT = "use_fallback_endpoint";
    private static final String KEY_START_ON_EPG = "start_on_epg";
    private static final String KEY_PREFER_SUBTITLES = "prefer_subtitles";

    // Debounce noisy Back key events so 1 press = 1 clean navigation step
    private static final long BACK_DEBOUNCE_MS = 180L;

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private SharedPreferences prefs;

    private volatile String latestReleaseVersion = "";
    private volatile String latestReleaseApkUrl = "";
    private volatile String latestReleaseNotes = "";
    private volatile boolean updateAvailable = false;
    private volatile boolean updateDownloading = false;

    // Strictly bounded in-memory native diagnostics ring buffer (max 20 entries, zero disk I/O)
    private static final int MAX_NATIVE_DIAG = 20;
    private static final java.util.ArrayDeque<String> NATIVE_DIAG = new java.util.ArrayDeque<>(MAX_NATIVE_DIAG);

    public static void recordNativeDiag(String msg) {
        if (msg == null) return;
        String clean = msg.replace('\n', ' ').replace('\r', ' ').trim();
        if (clean.length() > 110) clean = clean.substring(0, 110);
        java.text.SimpleDateFormat fmt = new java.text.SimpleDateFormat("HH:mm:ss", java.util.Locale.UK);
        String entry = "[" + fmt.format(new java.util.Date()) + "] [Native] " + clean;
        synchronized (NATIVE_DIAG) {
            if (NATIVE_DIAG.size() >= MAX_NATIVE_DIAG) {
                NATIVE_DIAG.removeFirst();
            }
            NATIVE_DIAG.addLast(entry);
        }
    }

    private static String jsonEscape(String s) {
        if (s == null) return "";
        StringBuilder sb = new StringBuilder(s.length() + 16);
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"': sb.append("\\\""); break;
                case '\\': sb.append("\\\\"); break;
                case '\n': sb.append("\\n"); break;
                case '\r': break;
                case '\t': sb.append(" "); break;
                default:
                    if (c >= 32) sb.append(c);
            }
        }
        return sb.toString();
    }

    private FrameLayout rootLayout;
    private WebView webView;
    private FrameLayout splashOverlay;
    private FrameLayout errorOverlay;
    private TextView errorMessageView;
    private Button retryButton;

    private long lastBackHandledMs = 0L;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        EpgDataFetcher.prefetchAsync();
        checkForUpdatesAsync();

        rootLayout = new FrameLayout(this);
        rootLayout.setBackgroundColor(Color.BLACK);

        webView = createConfiguredWebView();
        splashOverlay = createSplashOverlay();
        errorOverlay = createErrorOverlay();

        rootLayout.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));
        rootLayout.addView(splashOverlay, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));
        rootLayout.addView(errorOverlay, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));

        setContentView(rootLayout);
        applyImmersiveFullscreen();
        loadActiveEndpoint();
    }

    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    private WebView createConfiguredWebView() {
        WebView wv = new WebView(this);
        wv.setBackgroundColor(Color.BLACK);
        // Leave LayerType as LAYER_TYPE_NONE (with Manifest hardwareAccelerated=true)
        // so Chromium's multi-threaded compositor composites HTML modals smoothly
        // over Widevine <video> surfaces without offscreen FBO z-fighting/flashing.
        wv.setFocusable(true);
        wv.setFocusableInTouchMode(true);
        wv.setHorizontalScrollBarEnabled(false);
        wv.setVerticalScrollBarEnabled(false);
        wv.setOverScrollMode(View.OVER_SCROLL_NEVER);

        applyTvViewportScale(wv);

        WebSettings settings = wv.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setLoadWithOverviewMode(false);
        settings.setUseWideViewPort(false);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        settings.setUserAgentString(buildGoogleTvUserAgent());

        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(wv, true);

        wv.addJavascriptInterface(new JsBridge(), "FourPlayBridge");
        wv.setWebChromeClient(new FourPlayChromeClient(this));
        wv.setWebViewClient(new FourPlayWebViewClient(this));
        return wv;
    }

    private void applyTvViewportScale(WebView wv) {
        int physWidth;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Rect bounds = getWindowManager().getCurrentWindowMetrics().getBounds();
            physWidth = Math.max(bounds.width(), bounds.height());
        } else {
            physWidth = getLegacyDisplayWidth();
        }
        int targetWidth = (physWidth >= 1600) ? 1920 : 1280;
        int scalePercent = Math.max(50, Math.round(100f * physWidth / (float) targetWidth));
        wv.setInitialScale(scalePercent);
    }

    @SuppressWarnings("deprecation")
    private int getLegacyDisplayWidth() {
        DisplayMetrics dm = new DisplayMetrics();
        getWindowManager().getDefaultDisplay().getRealMetrics(dm);
        return Math.max(dm.widthPixels, dm.heightPixels);
    }

    private String buildGoogleTvUserAgent() {
        String baseUa;
        try {
            baseUa = WebSettings.getDefaultUserAgent(this);
        } catch (Exception e) {
            baseUa = "Mozilla/5.0 (Linux; Android 11; Android TV; wv) "
                    + "AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 "
                    + "Chrome/128.0.6613.146 Mobile Safari/537.36";
        }
        String rawModel = (Build.MODEL != null && !Build.MODEL.trim().isEmpty())
                ? Build.MODEL.trim()
                : "Android TV";
        String safeModel = rawModel.replace(';', ' ').replace('(', ' ').replace(')', ' ').trim();
        return baseUa + " WebAppWrapper/1.0.3 (Google TV; Channel 4; google; tv-2024; "
                + safeModel + ")";
    }

    private FrameLayout createSplashOverlay() {
        FrameLayout overlay = new FrameLayout(this);
        overlay.setBackgroundColor(Color.parseColor("#0D1015"));

        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);

        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.c4_splash_logo);
        logo.setScaleType(ImageView.ScaleType.FIT_CENTER);
        LinearLayout.LayoutParams logoLp = new LinearLayout.LayoutParams(dp(84), dp(112));
        logoLp.bottomMargin = dp(24);

        ProgressBar spinner = new ProgressBar(this);
        spinner.setIndeterminate(true);

        box.addView(logo, logoLp);
        box.addView(spinner, new LinearLayout.LayoutParams(dp(34), dp(34)));

        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER);
        overlay.addView(box, lp);
        return overlay;
    }

    private FrameLayout createErrorOverlay() {
        FrameLayout overlay = new FrameLayout(this);
        overlay.setBackgroundColor(Color.parseColor("#0F1217"));
        overlay.setVisibility(View.GONE);

        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setGravity(Gravity.CENTER_HORIZONTAL);
        card.setPadding(dp(40), dp(32), dp(40), dp(32));

        GradientDrawable cardBg = new GradientDrawable();
        cardBg.setColor(Color.parseColor("#181D25"));
        cardBg.setCornerRadius(dp(14));
        cardBg.setStroke(dp(1), Color.parseColor("#2A3240"));
        card.setBackground(cardBg);

        TextView heading = new TextView(this);
        heading.setText("Connection Issue");
        heading.setTextColor(Color.WHITE);
        heading.setTextSize(TypedValue.COMPLEX_UNIT_SP, 24);
        heading.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));

        errorMessageView = new TextView(this);
        errorMessageView.setText("Could not load Channel 4.");
        errorMessageView.setTextColor(Color.parseColor("#B0B8C4"));
        errorMessageView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        errorMessageView.setGravity(Gravity.CENTER);
        errorMessageView.setPadding(0, dp(12), 0, dp(24));

        LinearLayout btnRow = new LinearLayout(this);
        btnRow.setOrientation(LinearLayout.HORIZONTAL);
        btnRow.setGravity(Gravity.CENTER);

        retryButton = createTvButton("Retry", v -> loadActiveEndpoint());
        Button switchBtn = createTvButton("Switch Endpoint", v -> {
            toggleFallbackEndpoint();
            loadActiveEndpoint();
        });
        Button exitBtn = createTvButton("Exit", v -> finish());

        LinearLayout.LayoutParams btnLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT);
        btnLp.setMargins(dp(8), 0, dp(8), 0);

        btnRow.addView(retryButton, btnLp);
        btnRow.addView(switchBtn, btnLp);
        btnRow.addView(exitBtn, btnLp);

        card.addView(heading);
        card.addView(errorMessageView);
        card.addView(btnRow);

        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER);
        overlay.addView(card, lp);
        return overlay;
    }

    private Button createTvButton(String label, View.OnClickListener listener) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextColor(Color.WHITE);
        b.setBackgroundColor(Color.parseColor("#263040"));
        b.setPadding(dp(22), dp(10), dp(22), dp(10));
        b.setFocusable(true);
        b.setFocusableInTouchMode(true);
        b.setOnFocusChangeListener((v, hasFocus) -> {
            v.setBackgroundColor(Color.parseColor(hasFocus ? "#98F470" : "#263040"));
            ((Button) v).setTextColor(hasFocus ? Color.BLACK : Color.WHITE);
        });
        b.setOnClickListener(listener);
        return b;
    }

    public String getActiveEndpointUrl() {
        boolean fallback = prefs.getBoolean(KEY_USE_FALLBACK_ENDPOINT, false);
        return fallback ? ENDPOINT_YOUVIEW_FALLBACK : ENDPOINT_GOOGLE_TV;
    }

    public void loadActiveEndpoint() {
        runOnUiThread(() -> {
            errorOverlay.setVisibility(View.GONE);
            splashOverlay.setAlpha(1f);
            splashOverlay.setVisibility(View.VISIBLE);
            EpgDataFetcher.prefetchAsync();
            webView.requestFocus();
            webView.loadUrl(getActiveEndpointUrl());
        });
    }

    public void onWebAppReady() {
        runOnUiThread(() -> {
            if (splashOverlay.getVisibility() == View.VISIBLE
                    && errorOverlay.getVisibility() != View.VISIBLE) {
                splashOverlay.animate()
                        .alpha(0f)
                        .setDuration(220L)
                        .withEndAction(() -> splashOverlay.setVisibility(View.GONE))
                        .start();
                webView.requestFocus();
            }
        });
    }

    public void showNetworkError(final String reason) {
        runOnUiThread(() -> {
            splashOverlay.setVisibility(View.GONE);
            errorMessageView.setText("Could not connect to Channel 4 (" + reason + ").\n"
                    + "Check your internet connection (Channel 4 requires a UK IP address).");
            errorOverlay.setVisibility(View.VISIBLE);
            if (retryButton != null) {
                retryButton.requestFocus();
            }
        });
    }

    public void closeFromWebApp() {
        runOnUiThread(() -> {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                finishAndRemoveTask();
            } else {
                finish();
            }
        });
    }

    private void openInAppEpgGuide() {
        if (webView != null) {
            webView.requestFocus();
            webView.evaluateJavascript(
                    "if(window.__fourplayOpenEpg){window.__fourplayOpenEpg();}",
                    null);
        }
    }

    private void toggleInAppSettingsPanel() {
        if (webView != null) {
            webView.requestFocus();
            webView.evaluateJavascript(
                    "if(window.__fourplayToggleSettings){window.__fourplayToggleSettings();}",
                    null);
        }
    }

    private void checkForUpdatesAsync() {
        checkForUpdatesAsync(false);
    }

    private void checkForUpdatesAsync(final boolean notifyJs) {
        Thread t = new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(GITHUB_LATEST_RELEASE_URL);
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("GET");
                conn.setConnectTimeout(5000);
                conn.setReadTimeout(5000);
                conn.setRequestProperty("Accept", "application/vnd.github+json");
                conn.setRequestProperty("User-Agent", "FourPlay/" + APP_VERSION);
                int code = conn.getResponseCode();
                if (code != 200) {
                    recordNativeDiag("Update check HTTP " + code);
                    return;
                }
                StringBuilder sb = new StringBuilder();
                try (BufferedReader br = new BufferedReader(
                        new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                    String line;
                    while ((line = br.readLine()) != null) {
                        sb.append(line);
                    }
                }
                String body = sb.toString();
                Matcher m = Pattern.compile("\"tag_name\"\\s*:\\s*\"v?([0-9]+\\.[0-9]+\\.[0-9]+)\"")
                        .matcher(body);
                if (m.find()) {
                    String remoteVer = m.group(1);
                    if (remoteVer != null && isNewerVersion(remoteVer, APP_VERSION)) {
                        latestReleaseVersion = remoteVer;
                        Matcher apkMatcher = Pattern.compile(
                                "\"browser_download_url\"\\s*:\\s*\"(https://[^\"]+\\.apk)\"")
                                .matcher(body);
                        if (apkMatcher.find()) {
                            latestReleaseApkUrl = apkMatcher.group(1);
                        }
                        Matcher notesMatcher = Pattern.compile(
                                "\"body\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\"")
                                .matcher(body);
                        if (notesMatcher.find()) {
                            String rawNotes = notesMatcher.group(1)
                                    .replace("\\r\\n", "\n")
                                    .replace("\\n", "\n")
                                    .replace("\\\"", "\"")
                                    .replace("\\\\", "\\");
                            if (rawNotes.length() > 280) {
                                rawNotes = rawNotes.substring(0, 280) + "…";
                            }
                            latestReleaseNotes = rawNotes;
                        }
                        updateAvailable = true;
                        recordNativeDiag("Update available: v" + remoteVer);
                    }
                }
            } catch (Exception e) {
                recordNativeDiag("Update check failed: " + e.getClass().getSimpleName());
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
                if (notifyJs) {
                    runOnUiThread(() -> {
                        if (webView != null) {
                            webView.evaluateJavascript(
                                    "if(window.__fourplayOnUpdateCheck){window.__fourplayOnUpdateCheck("
                                            + updateAvailable + ",\""
                                            + jsonEscape(latestReleaseVersion) + "\");}",
                                    null);
                        }
                    });
                }
            }
        }, "FourPlay-UpdateCheck");
        t.setDaemon(true);
        t.start();
    }

    private static boolean isNewerVersion(String remote, String local) {
        String[] r = remote.split("\\.");
        String[] l = local.split("\\.");
        int n = Math.max(r.length, l.length);
        for (int i = 0; i < n; i++) {
            int rv = i < r.length ? parseIntSafe(r[i]) : 0;
            int lv = i < l.length ? parseIntSafe(l[i]) : 0;
            if (rv != lv) {
                return rv > lv;
            }
        }
        return false;
    }

    private static int parseIntSafe(String s) {
        try {
            return Integer.parseInt(s);
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    private void notifyUpdateProgress(
            final String state, final int percent, final long loaded, final long total, final String msg) {
        runOnUiThread(() -> {
            if (webView != null) {
                webView.evaluateJavascript(
                        "if(window.__fourplayOnUpdateProgress){window.__fourplayOnUpdateProgress(\""
                                + jsonEscape(state) + "\"," + percent + "," + loaded + "," + total
                                + ",\"" + jsonEscape(msg) + "\");}",
                        null);
            }
        });
    }

    private void startUpdateDownloadAndInstall() {
        final String apkUrl = latestReleaseApkUrl;
        final String ver = latestReleaseVersion;
        if (apkUrl == null || apkUrl.isEmpty()) {
            notifyUpdateProgress("error", 0, 0, 0, "No update APK found yet");
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                && !getPackageManager().canRequestPackageInstalls()) {
            notifyUpdateProgress("permission", 0, 0, 0,
                    "Allow FourPlay to install updates, then select Install Now again");
            runOnUiThread(() -> {
                try {
                    Intent perm = new Intent(
                            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:" + getPackageName()));
                    perm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(perm);
                } catch (Exception ignored) {
                }
            });
            return;
        }
        if (updateDownloading) {
            return;
        }
        updateDownloading = true;
        recordNativeDiag("Downloading update v" + ver);
        notifyUpdateProgress("downloading", 0, 0, 0, "Connecting…");

        Thread t = new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                String currentUrl = apkUrl;
                for (int hops = 0; hops < 5; hops++) {
                    URL url = new URL(currentUrl);
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setInstanceFollowRedirects(false);
                    conn.setConnectTimeout(10000);
                    conn.setReadTimeout(20000);
                    conn.setRequestProperty("User-Agent", "FourPlay/" + APP_VERSION);
                    int code = conn.getResponseCode();
                    if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                        String loc = conn.getHeaderField("Location");
                        conn.disconnect();
                        conn = null;
                        if (loc == null || loc.isEmpty()) {
                            throw new IllegalStateException("Empty redirect");
                        }
                        currentUrl = loc;
                        continue;
                    }
                    if (code != 200) {
                        throw new IllegalStateException("HTTP " + code);
                    }
                    break;
                }
                if (conn == null) {
                    throw new IllegalStateException("Too many redirects");
                }
                long totalBytes = conn.getContentLengthLong();
                long loadedBytes = 0L;
                long lastNotifyMs = 0L;
                File outFile = ApkFileProvider.getUpdateFile(MainActivity.this);
                File tmpFile = new File(outFile.getParentFile(), "FourPlay-update.tmp");
                try (InputStream in = conn.getInputStream();
                     FileOutputStream out = new FileOutputStream(tmpFile)) {
                    byte[] buf = new byte[8192];
                    int n;
                    while ((n = in.read(buf)) != -1) {
                        out.write(buf, 0, n);
                        loadedBytes += n;
                        long now = SystemClock.uptimeMillis();
                        if (now - lastNotifyMs >= 120L) {
                            lastNotifyMs = now;
                            int pct = (totalBytes > 0)
                                    ? (int) Math.min(99L, (loadedBytes * 100L) / totalBytes)
                                    : 50;
                            notifyUpdateProgress("downloading", pct, loadedBytes, totalBytes, "");
                        }
                    }
                }
                if (outFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    outFile.delete();
                }
                if (!tmpFile.renameTo(outFile)) {
                    throw new IllegalStateException("Could not save APK");
                }
                notifyUpdateProgress("installing", 100, loadedBytes, Math.max(totalBytes, loadedBytes),
                        "Launching Android installer…");
                recordNativeDiag("Update APK ready (" + loadedBytes + "B)");
                runOnUiThread(() -> {
                    try {
                        Intent install = new Intent(Intent.ACTION_VIEW);
                        install.setDataAndType(
                                ApkFileProvider.UPDATE_URI,
                                "application/vnd.android.package-archive");
                        install.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                                | Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(install);
                    } catch (Exception e) {
                        recordNativeDiag("Installer launch error: " + e.getMessage());
                        notifyUpdateProgress("error", 0, 0, 0,
                                "Could not launch installer: " + e.getMessage());
                    }
                });
            } catch (Exception e) {
                final String msg = e.getMessage() != null ? e.getMessage() : "download error";
                recordNativeDiag("Update download failed: " + msg);
                notifyUpdateProgress("error", 0, 0, 0, "Download failed (" + msg + ")");
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
                updateDownloading = false;
            }
        }, "FourPlay-UpdateDownload");
        t.setDaemon(true);
        t.start();
    }

    private void toggleFallbackEndpoint() {
        boolean next = !prefs.getBoolean(KEY_USE_FALLBACK_ENDPOINT, false);
        prefs.edit().putBoolean(KEY_USE_FALLBACK_ENDPOINT, next).apply();
        Toast.makeText(this,
                next ? "Endpoint: YouView Big Screen" : "Endpoint: Google TV Big Screen",
                Toast.LENGTH_SHORT).show();
    }

    private void clearWebData() {
        runOnUiThread(() -> {
            webView.clearCache(true);
            webView.clearHistory();
            WebStorage.getInstance().deleteAllData();
            CookieManager.getInstance().removeAllCookies(value -> {
                CookieManager.getInstance().flush();
                Toast.makeText(this, "Session & cache cleared", Toast.LENGTH_SHORT).show();
                loadActiveEndpoint();
            });
        });
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        if (errorOverlay != null && errorOverlay.getVisibility() == View.VISIBLE) {
            if (event.getKeyCode() == KeyEvent.KEYCODE_BACK
                    && event.getAction() == KeyEvent.ACTION_UP) {
                finish();
                return true;
            }
            return super.dispatchKeyEvent(event);
        }

        int keyCode = event.getKeyCode();
        int action = event.getAction();

        // Dedicated Remote TV Guide button opens the 5-channel EPG directly
        if (keyCode == KeyEvent.KEYCODE_GUIDE || keyCode == KeyEvent.KEYCODE_TV_DATA_SERVICE) {
            if (action == KeyEvent.ACTION_UP) {
                openInAppEpgGuide();
            }
            return true;
        }

        // Remote Menu / Settings key toggles the in-app FourPlayer Settings panel
        if (keyCode == KeyEvent.KEYCODE_MENU
                || keyCode == KeyEvent.KEYCODE_SETTINGS
                || keyCode == KeyEvent.KEYCODE_BOOKMARK) {
            if (action == KeyEvent.ACTION_UP) {
                toggleInAppSettingsPanel();
            }
            return true;
        }

        // Single-shot debounced BACK -> JS window.__fourplayerOnBack()
        // Avoids Android WebView KEYCODE_ESCAPE multi-repeat storms that blew
        // past Home/LiveTV -> MainMenu -> ExitOverlay and froze sidebar focus.
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            if (action == KeyEvent.ACTION_DOWN && event.getRepeatCount() == 0) {
                long now = SystemClock.uptimeMillis();
                if (now - lastBackHandledMs >= BACK_DEBOUNCE_MS) {
                    lastBackHandledMs = now;
                    if (webView != null) {
                        webView.requestFocus();
                        webView.evaluateJavascript(
                                "if(window.__fourplayOnBack){window.__fourplayOnBack();}",
                                null);
                    }
                }
            }
            return true;
        }

        // Normalize discrete HDMI-CEC Play / Pause keys to PLAY_PAUSE (Chromium VKEY 179)
        if (keyCode == KeyEvent.KEYCODE_MEDIA_PLAY || keyCode == KeyEvent.KEYCODE_MEDIA_PAUSE) {
            return dispatchTranslatedKey(event, KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE);
        }

        // Normalize TV remote Channel Up / Down rockers to PageUp / PageDown (VKEY 33 / 34)
        if (keyCode == KeyEvent.KEYCODE_CHANNEL_UP) {
            return dispatchTranslatedKey(event, KeyEvent.KEYCODE_PAGE_UP);
        }
        if (keyCode == KeyEvent.KEYCODE_CHANNEL_DOWN) {
            return dispatchTranslatedKey(event, KeyEvent.KEYCODE_PAGE_DOWN);
        }

        return super.dispatchKeyEvent(event);
    }

    private boolean dispatchTranslatedKey(KeyEvent original, int targetKeyCode) {
        if (webView == null) {
            return false;
        }
        KeyEvent translated = new KeyEvent(
                original.getDownTime(),
                original.getEventTime(),
                original.getAction(),
                targetKeyCode,
                original.getRepeatCount(),
                original.getMetaState(),
                original.getDeviceId(),
                original.getScanCode(),
                original.getFlags(),
                original.getSource()
        );
        return webView.dispatchKeyEvent(translated);
    }

    private void applyImmersiveFullscreen() {
        try {
            View decor = getWindow().getDecorView();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                getWindow().setDecorFitsSystemWindows(false);
                WindowInsetsController controller = decor.getWindowInsetsController();
                if (controller != null) {
                    controller.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                    controller.setSystemBarsBehavior(
                            WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                }
            } else {
                applyLegacyImmersiveFullscreen(decor);
            }
        } catch (Exception ignored) {
        }
    }

    @SuppressWarnings("deprecation")
    private void applyLegacyImmersiveFullscreen(View decor) {
        decor.setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_FULLSCREEN);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            applyImmersiveFullscreen();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
            webView.requestFocus();
        }
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            webView.onPause();
        }
        CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        mainHandler.removeCallbacksAndMessages(null);
        if (webView != null) {
            rootLayout.removeView(webView);
            webView.stopLoading();
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP, value, getResources().getDisplayMetrics()));
    }

    private final class JsBridge {
        @JavascriptInterface
        public void closeApp() {
            closeFromWebApp();
        }

        @JavascriptInterface
        public String getSettingsJson() {
            boolean fallback = prefs.getBoolean(KEY_USE_FALLBACK_ENDPOINT, false);
            boolean startOnEpg = prefs.getBoolean(KEY_START_ON_EPG, false);
            boolean preferSubs = prefs.getBoolean(KEY_PREFER_SUBTITLES, false);
            String latest = latestReleaseVersion != null ? latestReleaseVersion : "";
            String notes = latestReleaseNotes != null ? latestReleaseNotes : "";
            return "{\"useFallbackEndpoint\":" + fallback
                    + ",\"startOnEpg\":" + startOnEpg
                    + ",\"preferSubtitles\":" + preferSubs
                    + ",\"version\":\"" + APP_VERSION + "\""
                    + ",\"latestVersion\":\"" + jsonEscape(latest) + "\""
                    + ",\"latestNotes\":\"" + jsonEscape(notes) + "\""
                    + ",\"updateAvailable\":" + updateAvailable + "}";
        }

        @JavascriptInterface
        public String getNativeLogsJson() {
            StringBuilder sb = new StringBuilder("[");
            synchronized (NATIVE_DIAG) {
                boolean first = true;
                for (String s : NATIVE_DIAG) {
                    if (!first) sb.append(',');
                    first = false;
                    sb.append('"').append(jsonEscape(s)).append('"');
                }
            }
            sb.append(']');
            return sb.toString();
        }

        @JavascriptInterface
        public void checkForUpdatesNow() {
            checkForUpdatesAsync(true);
        }

        @JavascriptInterface
        public void toggleStartOnEpg() {
            runOnUiThread(() -> {
                boolean next = !prefs.getBoolean(KEY_START_ON_EPG, false);
                prefs.edit().putBoolean(KEY_START_ON_EPG, next).apply();
                Toast.makeText(MainActivity.this,
                        next ? "Startup: Live TV EPG" : "Startup: Channel 4 Home",
                        Toast.LENGTH_SHORT).show();
            });
        }

        @JavascriptInterface
        public void setPreferSubtitles(boolean enabled) {
            prefs.edit().putBoolean(KEY_PREFER_SUBTITLES, enabled).apply();
        }

        @JavascriptInterface
        public void toggleEndpoint() {
            runOnUiThread(() -> {
                toggleFallbackEndpoint();
                loadActiveEndpoint();
            });
        }

        @JavascriptInterface
        public void reloadApp() {
            loadActiveEndpoint();
        }

        @JavascriptInterface
        public String getDeviceInfoJson() {
            String model = Build.MODEL != null ? Build.MODEL.replace("\"", "") : "Android TV";
            String mfg = Build.MANUFACTURER != null ? Build.MANUFACTURER.replace("\"", "") : "";
            String rel = Build.VERSION.RELEASE != null ? Build.VERSION.RELEASE.replace("\"", "") : "";
            return "{\"manufacturer\":\"" + mfg
                    + "\",\"model\":\"" + model
                    + "\",\"android\":\"" + rel
                    + "\",\"sdk\":" + Build.VERSION.SDK_INT
                    + ",\"version\":\"" + APP_VERSION + "\"}";
        }

        @JavascriptInterface
        public void downloadAndInstallUpdate() {
            startUpdateDownloadAndInstall();
        }

        @JavascriptInterface
        public void clearCacheAndSignOut() {
            clearWebData();
        }
    }
}
