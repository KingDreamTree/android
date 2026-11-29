// Photo upload outcome classification (web App.tsx uploadUser: pose-unavailable vs pose-failure). Pure.
import { ApiError } from './api-error.ts';

// The photo was not judged at all: do not say it is fine (R8).
export const SCREENING_UNAVAILABLE_TITLE = '지금은 사진을 확인할 수 없어요.';
export const SCREENING_UNAVAILABLE_HINT = '같은 사진으로 잠시 후 다시 시도해주세요.';
/**
 * 503 (SCREENING_UNAVAILABLE or any 503): the photo could not be checked, retry the same photo.
 * 422 and other errors: the photo needs to change.
 */
export function uploadFailure(error: unknown): { kind: 'unavailable' | 'photo'; message: string } {
  if (error instanceof ApiError && error.status === 503) return { kind: 'unavailable', message: `${SCREENING_UNAVAILABLE_TITLE} ${SCREENING_UNAVAILABLE_HINT}` };
  return { kind: 'photo', message: error instanceof Error ? error.message : '사진을 분석하지 못했어요. 다른 사진으로 시도해주세요.' };
}
/** Pose similarity as shown by the web PoseScore ring (0–100, one decimal). */
export const poseScoreText = (score: number) => `${Math.max(0, Math.min(100, Math.round(score * 10) / 10))}점`;
