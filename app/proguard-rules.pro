# Preserve JavaScript bridge methods exposed to WebView
-keepclassmembers class org.fourplay.android.MainActivity$JsBridge {
    @android.webkit.JavascriptInterface <methods>;
}
