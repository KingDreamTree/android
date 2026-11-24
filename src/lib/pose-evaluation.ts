import { evaluate, type PoseCriteria, type EvaluateResult } from './pose-score.js';
import type { LocalPhoto } from './api';

export function comparePhotos(reference: LocalPhoto, user: LocalPhoto, criteria: PoseCriteria): EvaluateResult {
  const result = evaluate(reference.landmarks, user.landmarks, criteria, { refAspect: reference.width / reference.height, userAspect: user.width / user.height });
  // The shared web scorer returns a useful partial score even on a hard angle
  // violation. Keep that feedback but never authorize uploading that pose.
  if (result.detail.poseReason === 'JOINT_TOO_FAR') return { ...result, pass: false, blocked: true, reason: 'POSE', blockReason: 'POSE', message: '팔과 다리의 방향을 레퍼런스와 비슷하게 맞춰주세요.' };
  return result;
}
