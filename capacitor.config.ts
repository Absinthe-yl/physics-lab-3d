import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'cn.sinthmux.physics',
  appName: 'Sinth物理3D实验室',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#f3f4f6',
  },
  plugins: {
    CapacitorUpdater: {
      // Managed manually by src/core/native/capacitorBridge.ts against https://physics.sinthmux.cn/ota/version.json
      autoUpdate: false,
      statsUrl: '',
      shakeMenu: false,
      appReadyTimeout: 10000,
      autoDeleteFailed: true,
      autoDeletePrevious: true,
      resetWhenUpdate: true,
    },
    StatusBar: {
      overlaysWebView: false,
      style: 'LIGHT',
      backgroundColor: '#f3f4f6',
    },
  },
};

export default config;
