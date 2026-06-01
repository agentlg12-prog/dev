import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.re_token.exchange',
  appName: 'RE-TOKEN',
  webDir: 'dist',
  server: {
    url: 'https://re-token.app',
    cleartext: false,
  },
  plugins: {
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
};

export default config;