package org.fourplay.android;

import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.zip.GZIPInputStream;

/**
 * Fetches and caches Channel 4's full 24-hour multi-channel UK TV Guide
 * schedule (C4, E4, Film4, More4, 4seven) and serves it same-origin at
 * /__fourplay/epg.json to the 10-foot EPG Grid overlay without CORS friction.
 */
public final class EpgDataFetcher {

    public static final String EPG_VIRTUAL_PATH = "/__fourplay/epg.json";
    private static final String TV_GUIDE_URL = "https://www.channel4.com/tv-guide";
    private static final long CACHE_TTL_MS = 5L * 60L * 1000L;

    private static final Object LOCK = new Object();
    private static volatile byte[] cachedJsonBytes = null;
    private static volatile long cachedAtMs = 0L;
    private static volatile boolean prefetchRunning = false;

    private EpgDataFetcher() {
    }

    public static boolean isEpgRequest(WebResourceRequest request) {
        if (request == null || request.getUrl() == null) {
            return false;
        }
        Uri uri = request.getUrl();
        String path = uri.getPath();
        return path != null && path.equals(EPG_VIRTUAL_PATH);
    }

    public static void prefetchAsync() {
        if (prefetchRunning || isCacheFresh()) {
            return;
        }
        prefetchRunning = true;
        Thread t = new Thread(() -> {
            try {
                getOrFetchEpgBytes();
            } finally {
                prefetchRunning = false;
            }
        }, "FourPlay-EPG-Prefetch");
        t.setDaemon(true);
        t.start();
    }

    public static WebResourceResponse serveEpgResponse(WebResourceRequest request) {
        Map<String, String> headers = new HashMap<>();
        String origin = "*";
        if (request != null && request.getRequestHeaders() != null) {
            for (Map.Entry<String, String> entry : request.getRequestHeaders().entrySet()) {
                if ("origin".equalsIgnoreCase(entry.getKey()) && entry.getValue() != null) {
                    origin = entry.getValue();
                    break;
                }
            }
        }
        headers.put("Access-Control-Allow-Origin", origin);
        if (!"*".equals(origin)) {
            headers.put("Access-Control-Allow-Credentials", "true");
            headers.put("Vary", "Origin");
        }
        headers.put("Cache-Control", "no-store");

        if (request != null && "OPTIONS".equalsIgnoreCase(request.getMethod())) {
            headers.put("Access-Control-Allow-Methods", "GET, OPTIONS");
            headers.put("Access-Control-Allow-Headers", "Content-Type");
            return new WebResourceResponse(
                    "application/json", "UTF-8", 200, "OK",
                    headers, new ByteArrayInputStream(new byte[0]));
        }

        byte[] payload = getOrFetchEpgBytes();
        if (payload == null || payload.length == 0) {
            byte[] err = "{\"error\":\"epg_unavailable\"}".getBytes(StandardCharsets.UTF_8);
            return new WebResourceResponse(
                    "application/json", "UTF-8", 502, "Bad Gateway",
                    headers, new ByteArrayInputStream(err));
        }

        return new WebResourceResponse(
                "application/json", "UTF-8", 200, "OK",
                headers, new ByteArrayInputStream(payload));
    }

    private static boolean isCacheFresh() {
        return cachedJsonBytes != null
                && (System.currentTimeMillis() - cachedAtMs) < CACHE_TTL_MS;
    }

    private static byte[] getOrFetchEpgBytes() {
        if (isCacheFresh()) {
            return cachedJsonBytes;
        }
        synchronized (LOCK) {
            if (isCacheFresh()) {
                return cachedJsonBytes;
            }
            byte[] fresh = fetchLiveScheduleJson();
            if (fresh != null && fresh.length > 32) {
                cachedJsonBytes = fresh;
                cachedAtMs = System.currentTimeMillis();
                return fresh;
            }
            return cachedJsonBytes;
        }
    }

    private static byte[] fetchLiveScheduleJson() {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(TV_GUIDE_URL);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(12000);
            conn.setInstanceFollowRedirects(true);
            conn.setRequestProperty("Accept", "text/html,application/xhtml+xml");
            conn.setRequestProperty("Accept-Encoding", "gzip");
            conn.setRequestProperty("User-Agent",
                    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
                            + "(KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36");

            int status = conn.getResponseCode();
            if (status < 200 || status >= 300) {
                MainActivity.recordNativeDiag("EPG HTTP " + status);
                return null;
            }

            InputStream in = conn.getInputStream();
            if ("gzip".equalsIgnoreCase(conn.getContentEncoding())) {
                in = new GZIPInputStream(in);
            }

            ByteArrayOutputStream buffer = new ByteArrayOutputStream(262144);
            byte[] chunk = new byte[8192];
            int n;
            while ((n = in.read(chunk)) != -1) {
                buffer.write(chunk, 0, n);
            }
            in.close();

            String html = buffer.toString("UTF-8");
            String json = extractInitialDataObject(html);
            if (json == null) {
                MainActivity.recordNativeDiag("EPG initialData missing");
                return null;
            }
            return json.getBytes(StandardCharsets.UTF_8);
        } catch (Exception e) {
            MainActivity.recordNativeDiag("EPG fetch err: " + e.getClass().getSimpleName());
            return null;
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    /**
     * Extracts the balanced JSON object assigned to `var initialData = {...}` in
     * Channel 4's server-rendered TV Guide page.
     */
    private static String extractInitialDataObject(String html) {
        int marker = html.indexOf("var initialData");
        if (marker < 0) {
            marker = html.indexOf("initialData =");
        }
        if (marker < 0) {
            return null;
        }
        int start = html.indexOf('{', marker);
        if (start < 0) {
            return null;
        }

        int len = html.length();
        int depth = 0;
        boolean inString = false;
        boolean escaped = false;

        for (int i = start; i < len; i++) {
            char c = html.charAt(i);
            if (inString) {
                if (escaped) {
                    escaped = false;
                } else if (c == '\\') {
                    escaped = true;
                } else if (c == '"') {
                    inString = false;
                }
            } else {
                if (c == '"') {
                    inString = true;
                } else if (c == '{') {
                    depth++;
                } else if (c == '}') {
                    depth--;
                    if (depth == 0) {
                        return html.substring(start, i + 1);
                    }
                }
            }
        }
        return null;
    }
}
