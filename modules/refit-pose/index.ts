import { requireOptionalNativeModule } from 'expo';
import type { PosePoint } from '../../src/lib/pose-score';

const native = requireOptionalNativeModule<{ detect(uri: string): Promise<PosePoint[][]> }>('RefitPose');
export async function detectPose(uri: string) {
  if (!native) throw new Error('자세 검사는 RE:FIT 안드로이드 개발 빌드에서 사용할 수 있어요. Expo Go에서는 지원하지 않아요.');
  try {
    return await native.detect(uri);
  } catch (error) {
    if (typeof __DEV__ !== 'undefined' && __DEV__) console.warn('[RefitPose] detect failed', error);
    throw new Error('사진을 확인하지 못했어요. 다른 사진으로 다시 시도해주세요.');
  }
}
