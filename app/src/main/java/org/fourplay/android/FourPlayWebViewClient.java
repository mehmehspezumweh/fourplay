package org.fourplay.android;

import android.content.Context;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/**
 * Serves the same-origin /__fourplay/epg.json schedule proxy and injects
 * fourplay_inject.js (10-foot EPG Grid + Live PiP + Player OSD + viewport normalizer).
 */
public final class FourPlayWebViewClient extends WebViewClient {

    private final MainActivity activity;
    private volatile String cachedInjectJs;

    public FourPlayWebViewClient(MainActivity activity) {
        this.activity = activity;
    }

    @Override
    public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
        if (EpgDataFetcher.isEpgRequest(request)) {
            return EpgDataFetcher.serveEpgResponse(request);
        }
        return super.shouldInterceptRequest(view, request);
    }

    @Override
    public void onPageFinished(WebView view, String url) {
        super.onPageFinished(view, url);
        if (view != null) {
            String js = getInjectScript(activity);
            if (js != null && !js.isEmpty()) {
                view.evaluateJavascript(js, null);
            }
        }
        activity.onWebAppReady();
    }

    @Override
    public void onReceivedError(
            WebView view, WebResourceRequest request, WebResourceError error) {
        super.onReceivedError(view, request, error);
        String desc = (error != null && error.getDescription() != null)
                ? error.getDescription().toString()
                : "Unable to reach Channel 4";
        if (request != null && request.isForMainFrame()) {
            MainActivity.recordNativeDiag("WebView main error: " + desc);
            activity.showNetworkError(desc);
        } else if (request != null && request.getUrl() != null) {
            MainActivity.recordNativeDiag("WebView err: " + desc + " (" + request.getUrl().getHost() + ")");
        }
    }

    private String getInjectScript(Context context) {
        if (cachedInjectJs != null) {
            return cachedInjectJs;
        }
        try (InputStream in = context.getAssets().open("fourplay_inject.js")) {
            ByteArrayOutputStream out = new ByteArrayOutputStream(32768);
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) != -1) {
                out.write(buf, 0, n);
            }
            cachedInjectJs = out.toString(StandardCharsets.UTF_8.name());
            return cachedInjectJs;
        } catch (Exception e) {
            return "";
        }
    }
}
