import type { ExpoConfig } from 'expo/config';

// Release build: ZENG_RELEASE=1 removes the INTERNET permission, so the app
// physically cannot reach the network. Debug builds keep it for Metro.
const isRelease = process.env.ZENG_RELEASE === '1';

const config: ExpoConfig = {
  name: 'ZENG',
  slug: 'zeng',
  version: '0.2.0',
  scheme: 'zeng',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  icon: './assets/icon.png',
  backgroundColor: '#2B2B2B',
  platforms: ['android'],
  plugins: [
    'expo-router',
    'expo-sqlite',
    ['expo-image-picker', { cameraPermission: false }],
    ['expo-audio', { microphonePermission: 'ZENG records voice notes on this device only.' }],
    'expo-document-picker',
  ],
  android: {
    package: 'app.zeng.english',
    versionCode: 2,
    adaptiveIcon: {
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundColor: '#000000',
    },
    blockedPermissions: isRelease
      ? [
          'android.permission.INTERNET',
          'android.permission.SYSTEM_ALERT_WINDOW',
          'android.permission.READ_EXTERNAL_STORAGE',
          'android.permission.WRITE_EXTERNAL_STORAGE',
          'android.permission.CAMERA',
        ]
      : [],
  },
};

export default config;
