import { test } from 'node:test';
import assert from 'node:assert/strict';
import { galleryAction } from './permissions.ts';

test('[A7] gallery permission: denied forever offers the settings screen', () => {
  assert.equal(galleryAction({ granted: true, canAskAgain: true }), 'pick');
  assert.equal(galleryAction({ granted: false, canAskAgain: true }), 'denied');
  assert.equal(galleryAction({ granted: false, canAskAgain: false }), 'open-settings');
});
