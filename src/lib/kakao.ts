import { Platform } from 'react-native';

// Kakao Native app key, inlined at bundle time. The same value must be set as KAKAO_NATIVE_APP_KEY
// for the native build (app.config.ts → @react-native-kakao/core plugin → kakao{KEY}://oauth callback).
const NATIVE_APP_KEY = (process.env.EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY || '').trim();

/** False when this build has no Kakao key (or runs on web): the login button explains instead of crashing. */
export const kakaoConfigured = Platform.OS !== 'web' && NATIVE_APP_KEY.length > 0;
// Users see a plain message; developers also get the cause (missing app key in this build).
export const KAKAO_NOT_CONFIGURED = typeof __DEV__ !== 'undefined' && __DEV__
  ? '이 개발 빌드에는 카카오 앱 키가 없어 로그인할 수 없어요. (KAKAO_NATIVE_APP_KEY 확인)'
  : '지금은 카카오 로그인을 사용할 수 없어요. 잠시 후 다시 시도하거나 문의해주세요.';

type KakaoUser = typeof import('@react-native-kakao/user');
let sdk: Promise<KakaoUser> | null = null;
// Loaded lazily: a build without the native module must not crash at startup.
function loadSdk(): Promise<KakaoUser> {
  if (!kakaoConfigured) return Promise.reject(new Error(KAKAO_NOT_CONFIGURED));
  sdk ??= (async () => {
    const [core, user] = await Promise.all([import('@react-native-kakao/core'), import('@react-native-kakao/user')]);
    await core.initializeKakaoSDK(NATIVE_APP_KEY);
    return user;
  })().catch(error => { sdk = null; throw error; });
  return sdk;
}

const kakaoCode = (error: unknown) => (error as { code?: unknown } | null)?.code;

/** Kakao SDK login (KakaoTalk if installed, otherwise Kakao account). Returns the Kakao access token only. */
export async function kakaoAccessToken(): Promise<string> {
  let user: KakaoUser;
  try { user = await loadSdk(); }
  catch (error) { throw error instanceof Error && error.message === KAKAO_NOT_CONFIGURED ? error : new Error('카카오 로그인을 준비하지 못했어요. 앱을 최신 빌드로 다시 설치해주세요.'); }
  try {
    const token = await user.login();
    if (!token.accessToken) throw new Error('missing token');
    return token.accessToken;
  } catch (error) {
    if (kakaoCode(error) === 'Cancelled') throw new Error('카카오 로그인을 취소했어요.');
    throw new Error('카카오 로그인에 실패했어요. 잠시 후 다시 시도해주세요.');
  }
}

/** After account deletion: disconnect the app from the Kakao account. Best effort; failures are only logged. */
export async function kakaoUnlink(): Promise<void> {
  if (!kakaoConfigured) return;
  try { const user = await loadSdk(); await user.unlink(); }
  catch (error) { console.warn('[kakao] unlink skipped', (error as { code?: unknown } | null)?.code ?? 'error'); }
}

/** Best-effort Kakao SDK logout. RE:FIT logout never depends on it. */
export async function kakaoLogout(): Promise<void> {
  if (!kakaoConfigured) return;
  try { const user = await loadSdk(); await user.logout(); } catch { /* not logged in to Kakao or SDK unavailable */ }
}
