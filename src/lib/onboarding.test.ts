import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createOnboardingFlag, createTapCounter, ONBOARDING_KEY, onboardingSeen } from './onboarding.ts';

function memoryStore(initial: Record<string, unknown> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    get: async <T,>(key: string) => (data.has(key) ? data.get(key) as T : null),
    set: async (key: string, value: unknown) => { data.set(key, value); },
    remove: async (key: string) => { data.delete(key); },
  };
}

test('onboarding: only a stored version at or above the current one counts as seen', () => {
  assert.equal(onboardingSeen(null, 1), false);
  assert.equal(onboardingSeen(undefined, 1), false);
  assert.equal(onboardingSeen('1', 1), false);
  assert.equal(onboardingSeen(Number.NaN, 1), false);
  assert.equal(onboardingSeen(0, 1), false);
  assert.equal(onboardingSeen(1, 1), true);
  assert.equal(onboardingSeen(2, 1), true);
  // A content bump shows it again to people who saw version 1.
  assert.equal(onboardingSeen(1, 2), false);
});

test('onboarding: complete stores the version under the device key, reset removes it', async () => {
  const store = memoryStore();
  const flag = createOnboardingFlag(store, 1);
  assert.equal(await flag.seen(), false);
  await flag.complete();
  assert.equal(store.data.get(ONBOARDING_KEY), 1);
  assert.equal(await flag.seen(), true);
  await flag.reset();
  assert.equal(store.data.has(ONBOARDING_KEY), false);
  assert.equal(await flag.seen(), false);
});

test('onboarding: the flag survives the keys cleared on logout', async () => {
  // AppState.clearUserData removes exactly these keys; the onboarding key is not among them.
  const store = memoryStore({ [ONBOARDING_KEY]: 1, draft: {}, coach: {}, pendingCompletion: {}, pendingCoachApply: {} });
  await Promise.all(['draft', 'coach', 'pendingCompletion', 'pendingCoachApply'].map(store.remove));
  assert.equal(await createOnboardingFlag(store, 1).seen(), true);
});

test('onboarding: unreadable storage does not trap the user in onboarding', async () => {
  const flag = createOnboardingFlag({ get: async () => { throw new Error('disk'); }, set: async () => undefined, remove: async () => undefined }, 1);
  assert.equal(await flag.seen(), true);
});

test('rehearsal gesture: 5 taps inside the window trigger once, slow taps do not', () => {
  let t = 0; let fired = 0;
  const tap = createTapCounter(5, 3000, () => { fired++; }, () => t);
  for (let i = 0; i < 5; i++) { tap(); t += 400; }
  assert.equal(fired, 1);
  // Counter restarts after a trigger.
  for (let i = 0; i < 4; i++) { tap(); t += 400; }
  assert.equal(fired, 1);
  // Taps spread over more than the window never add up.
  t += 10_000;
  for (let i = 0; i < 5; i++) { tap(); t += 1000; }
  assert.equal(fired, 1);
});
