package app.re_token.exchange;

import android.os.Bundle;
import android.webkit.WebSettings;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Force WebView to ignore system "Font size" accessibility setting.
        // Without this, Android scales all WebView content when the user has
        // bumped up their system font size, making the layout look "zoomed in".
        WebSettings settings = getBridge().getWebView().getSettings();
        settings.setTextZoom(100);
    }
}
