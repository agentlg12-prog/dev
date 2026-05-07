import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.lovable.190e987093704b42af355415d6b97527',
  appName: 'object-exchange-pro',
  webDir: 'dist',
  server: {
    url: 'https://190e9870-9370-4b42-af35-5415d6b97527.lovableproject.com?forceHideBadge=true',
    cleartext: true,
  },
  plugins: {
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
};

export default config;