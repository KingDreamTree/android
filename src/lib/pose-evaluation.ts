import { evaluate, MESSAGES, type PoseCriteria, type EvaluateResult } from './pose-score.js';
import type { LocalPhoto } from './api';

// pose-score.js stays byte-identical to the web; the app overrides its camera-time wording here.
// The app only picks photos from the album (no live camera), so every message asks for a different photo, in 해요체,
// and says "목표 사진" (partial-body goal photos are allowed, so never "전신").
Object.assign(MESSAGES, {
  MULTI_PERSON: '한 사람만 나온 사진을 골라주세요.',
  NOT_ENOUGH_JOINTS: '목표 사진에 나온 부위가 잘 보이는 사진을 골라주세요.',
  REF_PARTS_MISSING: '목표 사진에 나온 부위가 모두 보이는 사진을 골라주세요.',
  FRAMING: '목표 사진과 인물 크기가 너무 달라요.',
  TOO_CLOSE: '몸이 너무 크게 나왔어요. 조금 멀리서 찍힌 사진을 골라주세요.',
  TOO_FAR: '몸이 너무 작게 나왔어요. 더 가까이서 찍힌 사진을 골라주세요.',
  POSE: '목표 사진과 비슷한 자세의 사진을 골라주세요.',
  MIRROR_SUSPECTED: '좌우가 반전된 사진 같아요. 다른 사진을 골라주세요.',
  OK: '좋아요. 이 사진으로 비교할게요.',
});
/** The server rejects a different scale basis (SCALE_BASIS_MISMATCH); catch it before uploading (web). */
export const SCALE_BASIS_GUIDE = '목표 사진과 같은 부위가 나온 사진을 골라주세요. 계속 어려우면 목표 사진을 다시 골라주세요.';

export type PairCheck = EvaluateResult & { scaleBasisMismatch: boolean };
/**
 * Same decision as the web: evaluate() mirrors the server's blocking rules (same order and thresholds).
 * No extra app-only blocks (e.g. a single JOINT_TOO_FAR angle) on top of it.
 */
export function comparePhotos(reference: LocalPhoto, user: LocalPhoto, criteria: PoseCriteria): PairCheck {
  const result = evaluate(reference.landmarks, user.landmarks, criteria, { refAspect: reference.width / reference.height, userAspect: user.width / user.height });
  if (user.basis !== reference.basis) return { ...result, pass: false, blocked: true, message: SCALE_BASIS_GUIDE, scaleBasisMismatch: true };
  return { ...result, scaleBasisMismatch: false };
}
