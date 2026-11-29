import { test } from 'node:test';
import assert from 'node:assert/strict';
import { removeOtherInbodies, skipInbody } from './inbody-flow.ts';

test('[3] skipping inbody makes no request when this draft has none', async () => {
  let calls = 0;
  assert.equal(await skipInbody(undefined, async () => { calls++; }), 'none');
  assert.equal(calls, 0);
});
test('[3] skipping deletes the draft inbody once and an outage does not block the analysis', async () => {
  const deleted: string[] = [];
  assert.equal(await skipInbody('i1', async id => { deleted.push(id); }), 'deleted');
  assert.deepEqual(deleted, ['i1']);
  assert.equal(await skipInbody('i1', async () => { throw new Error('503'); }), 'delete_failed');
});
test('[3] cleanup of older results after saving never throws', async () => {
  const deleted: string[] = [];
  await removeOtherInbodies('new', async () => [{ inbody_id: 'new' }, { inbody_id: 'old' }, { inbody_id: 'older' }], async id => { deleted.push(id); if (id === 'old') throw new Error('500'); });
  assert.deepEqual(deleted, ['old', 'older']);
  await removeOtherInbodies('new', async () => { throw new Error('offline'); }, async () => {});
});
