import { requireOptionalNativeModule } from 'expo';
import type { PosePoint } from '../../src/lib/pose-score';

const native = requireOptionalNativeModule<{ detect(uri: string): Promise<PosePoint[][]> }>('RefitPose');
export async function detectPose(uri: string) {
  if (!native) throw new Error('자세 검사는 RE:FIT 안드로이드 개발 빌드에서 사용할 수 있어요. Expo Go에서는 지원하지 않아요.');
  return native.detect(uri);
}
