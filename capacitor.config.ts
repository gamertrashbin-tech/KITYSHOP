import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.peakesp.admin',
  appName: 'Online Shop',
  webDir: 'dist',
  // Black WebView background — no white flash while the app boots.
  backgroundColor: '#000000',
  server: {
    androidScheme: 'https'
  }
};

export default config;
