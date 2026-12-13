import type { ExpoConfig } from 'expo/config';

// Kakao Native app key comes from the build environment only (never hard-coded).
// KAKAO_NATIVE_APP_KEY drives the native callback scheme; EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY initializes the SDK in JS.
const kakaoBuildKey = (process.env.KAKAO_NATIVE_APP_KEY || '').trim();
const kakaoRuntimeKey = (process.env.EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY || '').trim();
if (kakaoBuildKey && kakaoRuntimeKey && kakaoBuildKey !== kakaoRuntimeKey) {
  throw new Error('KAKAO_NATIVE_APP_KEY와 EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY는 같은 카카오 네이티브 앱 키여야 합니다.');
}
const kakaoNativeAppKey = kakaoBuildKey || kakaoRuntimeKey;

const config: ExpoConfig = {
  name: 'RE:FIT',
  slug: 'refit',
  version: '1.0.0',
  scheme: 'refit',
  orientation: 'portrait',
  userInterfaceStyle: 'dark',
  backgroundColor: '#222222',
  // Brand assets from scripts/generate-brand-assets.py (wordmark font outlines → SVG → PNG).
  icon: './assets/brand/icon.png',
  android: {
    adaptiveIcon: { foregroundImage: './assets/brand/adaptive-foreground.png', backgroundColor: '#222222' },
    package: 'com.kingdreamtree.refit',
    versionCode: 1,
    allowBackup: false,
    softwareKeyboardLayoutMode: 'resize',
    // Photo upload only: no camera.
    permissions: [],
    blockedPermissions: ['android.permission.CAMERA', 'android.permission.RECORD_AUDIO', 'android.permission.READ_MEDIA_AUDIO'],
  },
  plugins: [
    ['expo-image-picker', { photosPermission: '비교 사진과 인바디 결과지를 선택합니다.', cameraPermission: false, microphonePermission: false }],
    'expo-secure-store',
    ['expo-splash-screen', { image: './assets/brand/splash-logo.png', imageWidth: 220, resizeMode: 'contain', backgroundColor: '#222222' }],
    'expo-status-bar',
    'expo-font',
    ['expo-video', { supportsBackgroundPlayback: false, supportsPictureInPicture: false }],
    ['expo-build-properties', { android: {
      usesCleartextTraffic: process.env.REFIT_ALLOW_HTTP === 'true',
      // MediaPipe's protobuf-lite looks up fields by name. R8 renames them and breaks pose detection.
      // Resource shrinking requires minification, so disable both for release builds.
      enableMinifyInReleaseBuilds: false,
      enableShrinkResourcesInReleaseBuilds: false,
      // Kakao Android SDK is published only to Kakao's Maven repository. Needed even without a key (autolinked module).
      extraMavenRepos: ['https://devrepo.kakao.com/nexus/content/groups/public/'],
    } }],
    // Without a key the plugin is skipped (it would fail the build); the login screen shows "카카오 설정 없음".
    ...(kakaoNativeAppKey ? [['@react-native-kakao/core', { nativeAppKey: kakaoNativeAppKey, android: { authCodeHandlerActivity: true } }] as [string, unknown]] : []),
  ],
};
export default config;
