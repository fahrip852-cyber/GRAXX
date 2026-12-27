# Keep JavascriptInterface bridge methods
-keepclassmembers class com.GRAXX.com.MainActivity$GraxxBridge {
    @android.webkit.JavascriptInterface <methods>;
}
