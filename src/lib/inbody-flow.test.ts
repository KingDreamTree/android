import { test } from 'node:test';
import assert from 'node:assert/strict';
import { removeOtherInbodies, skipInbody } from './inbody-flow.ts';

test('[3][R2] skipping inbody makes no request when this draft never uploaded one', async () => {
  let calls = 0;
  assert.equal(await skipInbody(false, async () => { calls++; return []; }, async () => { calls++; }), 'none');
  assert.equal(calls, 0);
});
test('[R2] after A then replacement B, skipping deletes every inbody of the session', async () => {
  const deleted: string[] = [];
  assert.equal(await skipInbody(true, async () => [{ inbody_id: 'B' }, { inbody_id: 'A' }], async id => { deleted.push(id); }), 'deleted');
  assert.deepEqual(deleted, ['B', 'A']);
});
test('[R2] a failed list or delete does not confirm "without inbody"', async () => {
  await assert.rejects(skipInbody(true, async () => { throw new Error('503'); }, async () => {}));
  await assert.rejects(skipInbody(true, async () => [{ inbody_id: 'A' }], async () => { throw new Error('500'); }));
});
test('[3] cleanup of older results after saving never throws', async () => {
  const deleted: string[] = [];
  await removeOtherInbodies('new', async () => [{ inbody_id: 'new' }, { inbody_id: 'old' }, { inbody_id: 'older' }], async id => { deleted.push(id); if (id === 'old') throw new Error('500'); });
  assert.deepEqual(deleted, ['old', 'older']);
  await removeOtherInbodies('new', async () => { throw new Error('offline'); }, async () => {});
});
import { hintTone, inbodySettled, needsExpand, normalizeMeasuredAt } from './inbody-flow.ts';
test('[14] polling stops only on DONE or FAILED', () => {
  assert.deepEqual(['PENDING', 'PROCESSING', 'DONE', 'FAILED', undefined].map(inbodySettled), [false, false, true, true, false]);
});
test('[14] measured date is normalized to YYYY-MM-DD and impossible dates are rejected', () => {
  assert.deepEqual(normalizeMeasuredAt('2026-11-23'), { value: '2026-11-23' });
  assert.deepEqual(normalizeMeasuredAt('2026.11.9'), { value: '2026-11-09' });
  assert.deepEqual(normalizeMeasuredAt('2026/1/5'), { value: '2026-01-05' });
  assert.deepEqual(normalizeMeasuredAt('20261123'), { value: '2026-11-23' });
  assert.deepEqual(normalizeMeasuredAt('  '), { value: null });
  assert.ok('error' in normalizeMeasuredAt('2026-02-31'));
  assert.ok('error' in normalizeMeasuredAt('2024-13-01'));
  assert.deepEqual(normalizeMeasuredAt('2024-02-29'), { value: '2024-02-29' });
  assert.ok('error' in normalizeMeasuredAt('지난주'));
});
test('[14] a warning on a collapsed field opens the form; warnings and errors look different', () => {
  const visible = ['height', 'weight'];
  assert.equal(needsExpand(['bmi'], visible), true);
  assert.equal(needsExpand(['height'], visible), false);
  assert.equal(hintTone('WARN'), 'warning'); assert.equal(hintTone('ERROR'), 'error');
});
