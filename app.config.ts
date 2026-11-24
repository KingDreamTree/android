import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'RE:FIT',
  slug: 'refit',
  version: '1.0.0',
  scheme: 'refit',
  orientation: 'portrait',
  userInterfaceStyle: 'dark',
  backgroundColor: '#222222',
  android: {
    package: 'com.kingdreamtree.refit',
    versionCode: 1,
    allowBackup: false,
    softwareKeyboardLayoutMode: 'resize',
    permissions: ['CAMERA'],
    blockedPermissions: ['android.permission.RECORD_AUDIO', 'android.permission.READ_MEDIA_AUDIO'],
  },
  plugins: [
    ['expo-camera', { cameraPermission: '자세를 비교할 사진을 촬영합니다.', recordAudioAndroid: false }],
    ['expo-image-picker', { photosPermission: '비교 사진과 인바디 결과지를 선택합니다.', microphonePermission: false }],
    'expo-secure-store',
    'expo-status-bar',
    'expo-font',
    ['expo-build-properties', { android: { usesCleartextTraffic: process.env.REFIT_ALLOW_HTTP === 'true' } }],
  ],
};
export default config;
