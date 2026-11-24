import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const prefix = 'refit.mobile.';
export const storage = {
  async get<T>(key: string): Promise<T | null> {
    const value = await AsyncStorage.getItem(prefix + key);
    if (!value) return null;
    try { return JSON.parse(value) as T; } catch { await AsyncStorage.removeItem(prefix + key); return null; }
  },
  set: (key: string, value: unknown) => AsyncStorage.setItem(prefix + key, JSON.stringify(value)),
  remove: (key: string) => AsyncStorage.removeItem(prefix + key),
};

// Web is for layout preview only. Native identifiers live in Android Keystore.
export const identity = {
  get: () => Platform.OS === 'web' ? AsyncStorage.getItem(prefix + 'user') : SecureStore.getItemAsync(prefix + 'user'),
  set: (id: string) => Platform.OS === 'web' ? AsyncStorage.setItem(prefix + 'user', id) : SecureStore.setItemAsync(prefix + 'user', id),
  clear: () => Platform.OS === 'web' ? AsyncStorage.removeItem(prefix + 'user') : SecureStore.deleteItemAsync(prefix + 'user'),
};
