import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.feimao.music',
  appName: '飞猫音乐',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;
