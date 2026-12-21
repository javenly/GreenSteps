import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.javenly.greensteps',
  appName: 'Javenly Green Steps',
  webDir: 'dist',
  server: { androidScheme: 'https' },
  plugins: {
    StatusBar: { style: 'LIGHT', backgroundColor: '#fbfaf5' },
  },
};

export default config;
