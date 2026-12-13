import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat, FlipType } from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';
import { Image as RNImage, Linking, Platform } from 'react-native';
import { GALLERY_DENIED, GALLERY_SETTINGS_BODY, GALLERY_SETTINGS_TITLE, galleryAction } from './permissions';
import { detectPose } from '../../modules/refit-pose';
export { comparePhotos } from './pose-evaluation';
import type { PhotoFile, LocalPhoto } from './api';
import { dialog } from '../components/dialog';

const directory = () => `${FileSystem.documentDirectory}refit-photos/`;
export async function normalizePhoto(photo: PhotoFile, mirror = false, maxSide = 1600): Promise<PhotoFile> {
  const actions: Parameters<typeof manipulateAsync>[1] = [];
  if (mirror) actions.push({ flip: FlipType.Horizontal });
  if (Math.max(photo.width, photo.height) > maxSide) actions.push({ resize: photo.width > photo.height ? { width: maxSide } : { height: maxSide } });
  const image = await manipulateAsync(photo.uri, actions, { compress: 0.88, format: SaveFormat.JPEG });
  if (Platform.OS === 'web') return { uri: image.uri, width: image.width, height: image.height };
  await FileSystem.makeDirectoryAsync(directory(), { intermediates: true });
  const uri = `${directory()}${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`;
  await FileSystem.copyAsync({ from: image.uri, to: uri });
  return { uri, width: image.width, height: image.height };
}
export async function choosePhotos(multiple = false, limit = 5): Promise<PhotoFile[]> {
  if (Platform.OS !== 'web') {
    const action = galleryAction(await ImagePicker.requestMediaLibraryPermissionsAsync());
    if (action === 'open-settings') {
      dialog.alert(GALLERY_SETTINGS_TITLE, GALLERY_SETTINGS_BODY, [{ text: '닫기', style: 'cancel' }, { text: '설정 열기', onPress: () => void Linking.openSettings() }]);
      return [];
    }
    if (action === 'denied') throw new Error(GALLERY_DENIED);
  }
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: multiple, selectionLimit: multiple ? limit : 1, quality: 1 });
  if (result.canceled) return [];
  const photos: PhotoFile[] = [];
  for (const asset of result.assets.slice(0, multiple ? limit : 1)) photos.push(await normalizePhoto(asset, false, multiple ? 3200 : 1600));
  return photos;
}
export async function inspectPhoto(photo: PhotoFile, source: LocalPhoto['source']): Promise<LocalPhoto> {
  try {
    const poses = await detectPose(photo.uri);
    if (!poses.length) throw new Error('사람을 찾지 못했어요. 사람이 잘 보이는 사진을 선택해주세요.');
    if (poses.length > 1) throw new Error('한 사람만 나온 사진을 선택해주세요.');
    const landmarks = poses[0];
    if (landmarks.length !== 33 || landmarks.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y) || Math.abs(p.x) > 10 || Math.abs(p.y) > 10)) throw new Error('자세를 정확히 읽지 못했어요. 다른 사진으로 시도해주세요.');
    const visible = (indexes: number[]) => indexes.every(i => (landmarks[i].visibility ?? 0) >= 0.5);
    if (!visible([11, 12, 23, 24]) && !visible([23, 24, 25, 26])) throw new Error('어깨·골반 또는 골반·무릎이 잘 보이는 사진을 골라주세요.');
    const xs = landmarks.map(p => p.x); const ys = landmarks.map(p => p.y);
    const area = Math.min(1, Math.max(0, (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys))));
    return { ...photo, landmarks, basis: visible([11, 12, 23, 24]) ? 'TORSO' : 'HIP_KNEE', area, source };
  } catch (error) {
    try {
      await removePhoto(photo.uri);
    } catch (cleanupError) {
      if (__DEV__) console.warn('[photos] could not remove rejected photo', cleanupError);
    }
    throw error;
  }
}
export async function removePhoto(uri?: string) {
  if (Platform.OS === 'web') return;
  if (uri?.startsWith(directory())) await FileSystem.deleteAsync(uri, { idempotent: true });
}
/** Deletes the local originals, except `keep` (e.g. a reference reused by a new measurement). */
export async function clearPhotos(keep: string[] = []) {
  if (Platform.OS === 'web') return;
  if (!keep.length) { await FileSystem.deleteAsync(directory(), { idempotent: true }); return; }
  const names = await FileSystem.readDirectoryAsync(directory()).catch(() => [] as string[]);
  await Promise.all(names.filter(name => !keep.includes(directory() + name)).map(name => FileSystem.deleteAsync(directory() + name, { idempotent: true })));
}
/** Downloads a server photo (signed URL) into the local photo directory, normalized like a picked photo. */
export async function downloadPhoto(url: string): Promise<PhotoFile> {
  const temp = `${FileSystem.cacheDirectory}refit-download-${Date.now()}.jpg`;
  try {
    const result = await FileSystem.downloadAsync(url, temp);
    if (result.status < 200 || result.status >= 300) throw new Error(`download ${result.status}`);
    const size = await new Promise<{ width: number; height: number }>((resolve, reject) => RNImage.getSize(result.uri, (width, height) => resolve({ width, height }), reject));
    return await normalizePhoto({ uri: result.uri, ...size });
  } finally { await FileSystem.deleteAsync(temp, { idempotent: true }); }
}
export async function photoExists(photo?: PhotoFile) {
  if (!photo) return false;
  if (Platform.OS === 'web') return false; // Browser object URLs do not survive a fresh app session.
  return (await FileSystem.getInfoAsync(photo.uri)).exists;
}
