import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contentReady, type GateInput } from './launch-gate.ts';

const base: GateInput = { ready: true, introPlayed: true, signedIn: true, onboardingSeen: true, synced: false, syncWaitOver: false };

test('never before the app is ready and the intro has played', () => {
  assert.equal(contentReady({ ...base, ready: false, synced: true }), false);
  assert.equal(contentReady({ ...base, introPlayed: false, synced: true }), false);
});
test('signed-in main tabs wait for the first sync, but not past the wait limit', () => {
  assert.equal(contentReady(base), false);
  assert.equal(contentReady({ ...base, synced: true }), true);
  assert.equal(contentReady({ ...base, syncWaitOver: true }), true);
});
test('login and onboarding do not wait for data', () => {
  assert.equal(contentReady({ ...base, signedIn: false }), true);
  assert.equal(contentReady({ ...base, onboardingSeen: false }), true);
});
