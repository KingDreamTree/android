import { evaluate, MESSAGES, type PoseCriteria, type EvaluateResult } from './pose-score.js';
import type { LocalPhoto } from './api';

// Partial-body references are allowed, so "전신" is wrong (web App.tsx overrides the same message).
MESSAGES.NOT_ENOUGH_JOINTS = '레퍼런스에 나온 부위가 보이도록 서주세요.';
// Same meaning as the shared web table, in the app's 해요체 (#22). pose-score.js stays identical to the web.
MESSAGES.FRAMING = '레퍼런스와 촬영 거리가 너무 달라요.';
MESSAGES.OK = '좋아요. 그대로 유지해주세요.';
/** The server rejects a different scale basis (SCALE_BASIS_MISMATCH); catch it before uploading (web). */
export const SCALE_BASIS_GUIDE = '레퍼런스와 같은 부위가 나오도록 촬영해주세요. 계속 어려우면 레퍼런스를 다시 등록해주세요.';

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
