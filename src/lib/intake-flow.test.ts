import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ApiError } from './api-error.ts';
import { poseScoreText, uploadFailure } from './intake-flow.ts';

test('[8] 503 SCREENING_UNAVAILABLE keeps the photo and offers a same-photo retry', () => {
  const result = uploadFailure(new ApiError(503, 'SCREENING_UNAVAILABLE', '검사기 장애'));
  assert.equal(result.kind, 'unavailable');
  assert.equal(result.message, '지금은 사진을 확인할 수 없어요. 같은 사진으로 잠시 후 다시 시도해주세요.');
  assert.doesNotMatch(result.message, /문제없/, '[R8] no verdict on an unchecked photo');
});
test('[8] 422 is a photo problem with the server message', () => {
  assert.deepEqual(uploadFailure(new ApiError(422, 'POSE_MISMATCH', '레퍼런스와 포즈를 맞춰주세요.')), { kind: 'photo', message: '레퍼런스와 포즈를 맞춰주세요.' });
});
test('[8] pose score is shown like the web ring', () => {
  assert.equal(poseScoreText(88.94), '88.9점'); assert.equal(poseScoreText(120), '100점'); assert.equal(poseScoreText(-3), '0점');
});
