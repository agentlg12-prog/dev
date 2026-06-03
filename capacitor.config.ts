import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.re_key.exchange',
  appName: 'RE-KEY',
  webDir: 'dist',
  server: {
    url: 'https://re-token.app',
    cleartext: false,
  },
  android: {
    // Respect viewport meta tag width=device-width instead of the
    // WebView default 980px virtual viewport (which causes the "zoomed" look)
    initialFocus: true,
    webContentsDebuggingEnabled: false,
  },
  ios: {
    // Allow the web content to extend under status bar / home indicator
    // (works together with viewport-fit=cover and safe-area-inset-* in CSS)
    contentInset: 'always',
    scrollEnabled: true,
  },
  plugins: {
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
};

export default config;