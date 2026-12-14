import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.peakesp.admin',
  appName: 'Online Shop',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  }
};

export default config;
