import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';
import { storage } from './storage';
import { createCompletedProgress } from './completed-progress';

const directory = () => {
  if (!FileSystem.documentDirectory) throw new Error('사진을 보관할 저장 공간을 확인할 수 없어요.');
  return `${FileSystem.documentDirectory}refit-progress/`;
};
export const completedProgress = createCompletedProgress({
  read: userId => storage.get(`monthlyProgress.${encodeURIComponent(userId)}`),
  write: (userId, record) => storage.set(`monthlyProgress.${encodeURIComponent(userId)}`, record),
  remove: userId => storage.remove(`monthlyProgress.${encodeURIComponent(userId)}`),
  async copyPhoto(uri, userId, key) {
    if (Platform.OS === 'web') {
      if (uri.startsWith('data:image/')) return uri;
      const response = await fetch(uri);
      if (!response.ok) throw new Error('사진을 보관하지 못했어요.');
      const blob = await response.blob();
      return new Promise<string>((resolve, reject) => {
        const reader = new FileReader(); reader.onerror = () => reject(new Error('사진을 보관하지 못했어요.'));
        reader.onload = () => resolve(reader.result as string); reader.readAsDataURL(blob);
      });
    }
    const folder = `${directory()}${encodeURIComponent(userId)}/`;
    await FileSystem.makeDirectoryAsync(folder, { intermediates: true });
    const path = `${folder}${key}.jpg`;
    // Input is the normalized photo already uploaded by the existing analysis flow.
    try { await FileSystem.copyAsync({ from: uri, to: path }); }
    catch (error) { await FileSystem.deleteAsync(path, { idempotent: true }).catch(() => undefined); throw error; }
    return path;
  },
  async removePhoto(uri) {
    if (Platform.OS !== 'web' && uri.startsWith(directory())) await FileSystem.deleteAsync(uri, { idempotent: true });
  },
});
