package org.fourplay.android;

import android.graphics.Bitmap;
import android.graphics.Color;
import android.util.Log;
import android.webkit.ConsoleMessage;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebView;

import java.util.ArrayList;
import java.util.List;

/**
 * Handles HTML5 Encrypted Media Extensions (EME / Widevine DRM) permission
 * grants, window.close() exit callbacks, and clean black video posters.
 */
public final class FourPlayChromeClient extends WebChromeClient {

    private final MainActivity activity;
    private Bitmap blackPoster;

    public FourPlayChromeClient(MainActivity activity) {
        this.activity = activity;
    }

    @Override
    public void onPermissionRequest(final PermissionRequest request) {
        if (request == null) {
            return;
        }
        activity.runOnUiThread(() -> {
            String[] requested = request.getResources();
            List<String> granted = new ArrayList<>();
            if (requested != null) {
                for (String res : requested) {
                    if (PermissionRequest.RESOURCE_PROTECTED_MEDIA_ID.equals(res)
                            || PermissionRequest.RESOURCE_MIDI_SYSEX.equals(res)) {
                        granted.add(res);
                    }
                }
            }
            if (!granted.isEmpty()) {
                request.grant(granted.toArray(new String[0]));
            } else {
                request.deny();
            }
        });
    }

    @Override
    public void onCloseWindow(WebView window) {
        activity.closeFromWebApp();
    }

    @Override
    public void onProgressChanged(WebView view, int newProgress) {
        super.onProgressChanged(view, newProgress);
        if (newProgress >= 85) {
            activity.onWebAppReady();
        }
    }

    @Override
    public boolean onConsoleMessage(ConsoleMessage cm) {
        if (cm != null && cm.message() != null) {
            String msg = cm.message();
            if (msg.contains("[FourPlay]") || cm.messageLevel() == ConsoleMessage.MessageLevel.ERROR) {
                Log.i("FourPlayJS", cm.messageLevel() + " (" + cm.lineNumber() + "): " + msg);
            }
        }
        return true;
    }

    @Override
    public Bitmap getDefaultVideoPoster() {
        if (blackPoster == null) {
            blackPoster = Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888);
            blackPoster.eraseColor(Color.BLACK);
        }
        return blackPoster;
    }
}
