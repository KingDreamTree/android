import { authTokens, pendingLogout } from './storage';
import { createApi } from './api-client';
export * from './api-client';
export const API_URL = (process.env.EXPO_PUBLIC_API_BASE_URL || 'http://10.0.2.2:8000/api/v1').replace(/\/$/, '');
export const api = createApi({ baseUrl: API_URL, podUrl: process.env.EXPO_PUBLIC_POD_BASE_URL,
  pipeline: process.env.EXPO_PUBLIC_PHOTO_PIPELINE === 'pod' ? 'pod' : process.env.EXPO_PUBLIC_PHOTO_PIPELINE === 'storage' ? 'storage' : undefined,
  tokens: authTokens, pendingLogout });
