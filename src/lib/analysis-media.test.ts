import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alignSegmentation, mediaGeneration } from './analysis-media.ts';

test('R1: replacing a photo in the same session is a new media generation', () => {
  const before = mediaGeneration('s1', { reference: { uri: 'file://a.jpg' }, user: { uri: 'file://b.jpg' } });
  const replaced = mediaGeneration('s1', { reference: { uri: 'file://a.jpg' }, user: { uri: 'file://c.jpg' } });
  assert.notEqual(before, replaced);
  assert.equal(before, mediaGeneration('s1', { reference: { uri: 'file://a.jpg' }, user: { uri: 'file://b.jpg' } }));
  assert.equal(mediaGeneration(null, null), null);
  assert.notEqual(mediaGeneration('s1', null), mediaGeneration('s2', null));
});
test('R1: segmentation of an old photo is dropped, the matching side is kept', () => {
  const data = { reference: { photo_id: 'ref-1' }, user: { photo_id: 'user-OLD' }, comparable: {} };
  const aligned = alignSegmentation(data, 'ref-1', 'user-NEW');
  assert.deepEqual(aligned.reference, { photo_id: 'ref-1' });
  assert.equal(aligned.user, null);
  // Unknown current id: keep what the server sent.
  assert.deepEqual(alignSegmentation(data, undefined, null).user, { photo_id: 'user-OLD' });
});
