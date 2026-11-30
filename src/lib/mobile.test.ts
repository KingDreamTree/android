import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comparePhotos, SCALE_BASIS_GUIDE } from './pose-evaluation.ts';
import { MESSAGES } from './pose-score.js';
import { completionFor } from './completion.ts';
import { poll, delay } from './async.ts';
import type { LocalPhoto } from './api.ts';

const criteria = { threshold: 70, hard_tol_deg: 70, tol_deg: 60, f_min: .65, f_hard: .4, n_hold: 30, min_visibility: .5, min_visible_angles: 4, min_seg_ratio: .25, min_ref_coverage: .7 };
function photo(): LocalPhoto {
  const landmarks = Array.from({ length: 33 }, () => ({ x: .5, y: .1, visibility: 1 }));
  const points = { 11: [.4, .25], 12: [.6, .25], 13: [.3, .4], 14: [.7, .4], 15: [.25, .55], 16: [.75, .55], 23: [.43, .55], 24: [.57, .55], 25: [.43, .75], 26: [.57, .75], 27: [.43, .95], 28: [.57, .95] };
  for (const [key, [x, y]] of Object.entries(points)) landmarks[Number(key)] = { x, y, visibility: 1 };
  return { uri: 'file:///test.jpg', width: 100, height: 100, landmarks, basis: 'TORSO', area: .4, source: 'UPLOAD' };
}
test('same pose passes server criteria', () => assert.equal(comparePhotos(photo(), photo(), criteria).blocked, false));
test('[7] one large arm mismatch follows the web/server decision: a high score passes', () => {
  const ref = photo(); const user = photo(); const angle = 80 * Math.PI / 180;
  const dx = -.1, dy = .15;
  const x = .4 + dx * Math.cos(angle) - dy * Math.sin(angle);
  const y = .25 + dx * Math.sin(angle) + dy * Math.cos(angle);
  user.landmarks[15].x += x - user.landmarks[13].x; user.landmarks[15].y += y - user.landmarks[13].y;
  user.landmarks[13] = { x, y, visibility: 1 };
  const result = comparePhotos(ref, user, criteria);
  assert.equal(result.detail.poseReason, 'JOINT_TOO_FAR');
  assert.ok(result.pose_similarity >= criteria.threshold, `score ${result.pose_similarity}`);
  assert.equal(result.blocked, false); assert.equal(result.pass, true);
});
test('[7] a low pose score is still blocked by evaluate (POSE)', () => {
  const ref = photo(); const user = photo();
  // arms raised overhead and knees spread: many angles differ, score ~30
  for (const [i, x, y] of [[13, .3, .1], [14, .7, .1], [15, .3, -.05], [16, .7, -.05], [25, .3, .7], [26, .7, .7]] as const) user.landmarks[i] = { x, y, visibility: 1 };
  const result = comparePhotos(ref, user, criteria);
  assert.equal(result.blocked, true); assert.equal(result.blockReason, 'POSE');
});
test('[10] a different scale basis is caught before upload with the web guide', () => {
  const user = photo(); user.basis = 'HIP_KNEE';
  const result = comparePhotos(photo(), user, criteria);
  assert.equal(result.blocked, true); assert.equal(result.scaleBasisMismatch, true);
  assert.equal(result.message, SCALE_BASIS_GUIDE);
});
test('[19] NOT_ENOUGH_JOINTS asks for the goal-photo parts, not the full body', () => {
  assert.equal(MESSAGES.NOT_ENOUGH_JOINTS, '목표 사진에 나온 부위가 잘 보이는 사진을 골라주세요.');
});
test('completion retry stays on the original routine version', () => {
  const original = { sessionId: 'a', routineId: 'v1', body: { cycle_no: 1, day_order: 1 } };
  assert.equal(completionFor('a', 'v2', { cycle_no: 1, day_order: 2 }, original), original);
  const other = completionFor('b', 'v2', original.body, original);
  assert.equal(other.sessionId, 'b'); assert.equal(other.routineId, 'v2');
});
test('poll stops immediately when aborted', async () => {
  const controller = new AbortController(); let reads = 0;
  await assert.rejects(poll(async () => { reads++; controller.abort(); return false; }, Boolean, { signal: controller.signal, interval: 1 }), /취소/);
  assert.equal(reads, 1);
});
test('poll has a bounded deadline', async () => {
  await assert.rejects(poll(async () => false, Boolean, { timeout: 4, interval: 2 }), /처리 중/);
});
test('aborted delay never continues', async () => {
  const controller = new AbortController(); controller.abort(); await assert.rejects(delay(1, controller.signal), /취소/);
});
test('[22] pose messages shown in the app use 해요체', () => {
  assert.equal(MESSAGES.FRAMING, '목표 사진과 인물 크기가 너무 달라요.');
  assert.ok(!Object.values(MESSAGES).some(text => /니다[.!]?$/.test(text)));
  // Album-only app: no camera-time instructions and the unified term "목표 사진".
  assert.ok(!Object.values(MESSAGES).some(text => /서주세요|촬영|물러나|와 주세요|레퍼런스/.test(text)));
});
