import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { AuthTokens, SecretStore } from './auth-client';

const prefix = 'refit.mobile.';
// Non-secret app cache only (drafts, coach history, pending writes). Never tokens.
export const storage = {
  async get<T>(key: string): Promise<T | null> {
    const value = await AsyncStorage.getItem(prefix + key);
    if (!value) return null;
    try { return JSON.parse(value) as T; } catch { await AsyncStorage.removeItem(prefix + key); return null; }
  },
  set: (key: string, value: unknown) => AsyncStorage.setItem(prefix + key, JSON.stringify(value)),
  remove: (key: string) => AsyncStorage.removeItem(prefix + key),
};

// Native secrets live in expo-secure-store (Android Keystore). Web is a layout preview only:
// secrets stay in memory there and are never written to browser storage.
const webMemory = new Map<string, string>();
function secret<T>(key: string): SecretStore<T> {
  const web = Platform.OS === 'web';
  return {
    async get() {
      const value = web ? webMemory.get(key) ?? null : await SecureStore.getItemAsync(key);
      if (!value) return null;
      try { return JSON.parse(value) as T; }
      catch { if (web) webMemory.delete(key); else await SecureStore.deleteItemAsync(key); return null; }
    },
    async set(value: T) {
      const text = JSON.stringify(value);
      if (web) webMemory.set(key, text); else await SecureStore.setItemAsync(key, text);
    },
    async clear() { if (web) webMemory.delete(key); else await SecureStore.deleteItemAsync(key); },
  };
}
/** access_token, refresh_token, expires_at and the pending refresh request_id as one object. */
export const authTokens = secret<AuthTokens>('refit.auth.session');
/** Refresh tokens whose POST /auth/logout has not been confirmed yet. */
export const pendingLogout = secret<string[]>('refit.auth.pendingLogout');

/** Removes the pre-Kakao X-User-Id guest data. Harmless when nothing is stored. */
export async function removeLegacyGuest() {
  await Promise.all([
    Platform.OS === 'web' ? AsyncStorage.removeItem(prefix + 'user') : SecureStore.deleteItemAsync(prefix + 'user'),
    storage.remove('signedIn'),
  ]);
}
