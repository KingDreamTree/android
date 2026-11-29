import { authTokens, pendingLogout } from './storage';
import { File } from 'expo-file-system';
import { createApi, type PhotoFile } from './api-client';
export * from './api-client';
/**
 * Multipart part for a local photo under Expo's fetch: convertFormData writes filename/content-type from
 * `name`/`type` and the body from `bytes()`. The File is read only when the request is sent.
 */
export function photoPart(photo: PhotoFile) {
  const file = new File(photo.uri);
  return { name: 'photo.jpg', type: 'image/jpeg', bytes: () => file.bytes() };
}
export const API_URL = (process.env.EXPO_PUBLIC_API_BASE_URL || 'http://10.0.2.2:8000/api/v1').replace(/\/$/, '');
export const api = createApi({ baseUrl: API_URL, podUrl: process.env.EXPO_PUBLIC_POD_BASE_URL,
  pipeline: process.env.EXPO_PUBLIC_PHOTO_PIPELINE === 'pod' ? 'pod' : process.env.EXPO_PUBLIC_PHOTO_PIPELINE === 'storage' ? 'storage' : undefined,
  tokens: authTokens, pendingLogout, filePart: photoPart });
