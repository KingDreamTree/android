import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comparePhotos } from './pose-evaluation.ts';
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
test('one large arm mismatch is blocked even when average score is high', () => {
  const ref = photo(); const user = photo(); const angle = 80 * Math.PI / 180;
  const dx = -.1, dy = .15;
  const x = .4 + dx * Math.cos(angle) - dy * Math.sin(angle);
  const y = .25 + dx * Math.sin(angle) + dy * Math.cos(angle);
  user.landmarks[15].x += x - user.landmarks[13].x; user.landmarks[15].y += y - user.landmarks[13].y;
  user.landmarks[13] = { x, y, visibility: 1 };
  const result = comparePhotos(ref, user, criteria);
  assert.equal(result.detail.poseReason, 'JOINT_TOO_FAR');
  assert.equal(result.blocked, true); assert.equal(result.pass, false);
});
test('completion retry stays on the original routine version', () => {
  const original = { sessionId: 'a', body: { month_routine_id: 'v1', cycle_no: 1, day_order: 1 } };
  assert.equal(completionFor('a', { month_routine_id: 'v2', cycle_no: 1, day_order: 2 }, original), original);
  assert.equal(completionFor('b', original.body, original).sessionId, 'b');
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
