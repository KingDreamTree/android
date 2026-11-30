import { test } from 'node:test';
import assert from 'node:assert/strict';
import { networkMessage } from './api-error.ts';
import { cameBackOnline, isOffline, shouldShowError } from './network-view.ts';

test('offline only on an explicit false', () => {
  assert.equal(isOffline({ isConnected: false }), true);
  assert.equal(isOffline({ isConnected: true, isInternetReachable: false }), true);
  assert.equal(isOffline({ isConnected: true, isInternetReachable: null }), false);
  assert.equal(isOffline(null), false);
});
test('the network error card hides while the offline banner is shown', () => {
  assert.equal(shouldShowError(networkMessage, true), false);
  assert.equal(shouldShowError(networkMessage, false), true);
  assert.equal(shouldShowError('사진을 다시 골라주세요.', true), true);
  assert.equal(shouldShowError(null, false), false);
});
test('refetch only when coming back online', () => {
  assert.equal(cameBackOnline(true, false), true);
  assert.equal(cameBackOnline(false, false), false);
  assert.equal(cameBackOnline(null, false), false);
  assert.equal(cameBackOnline(true, true), false);
});
