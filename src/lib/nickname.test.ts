import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createNicknameStore, DEFAULT_NAME, displayName, greeting, NICKNAME_KEY, validateNickname } from './nickname.ts';

function memory() {
  const data = new Map<string, unknown>();
  return { data, get: async <T,>(k: string) => (data.get(k) as T) ?? null, set: async (k: string, v: unknown) => { data.set(k, v); }, remove: async (k: string) => { data.delete(k); } };
}

test('nickname validation: 1–12 characters, trimmed, no emoji', () => {
  assert.deepEqual(validateNickname('  민지  '), { ok: true, value: '민지' });
  assert.deepEqual(validateNickname('Kim  Min_ji'), { ok: true, value: 'Kim Min_ji' });
  assert.equal(validateNickname('가나다라마바사아자차카타').ok, true); // 12
  assert.equal(validateNickname('가나다라마바사아자차카타파').ok, false); // 13
  assert.equal(validateNickname('   ').ok, false);
  assert.equal(validateNickname('민지💪').ok, false);
  assert.equal(validateNickname('<script>').ok, false);
});
test('stored per user: another account never sees it; removal clears it', async () => {
  const m = memory(); const store = createNicknameStore(m);
  assert.equal((await store.set('u1', '민지')).ok, true);
  assert.deepEqual(m.data.get(NICKNAME_KEY), { userId: 'u1', value: '민지' });
  assert.equal(await store.get('u1'), '민지');
  assert.equal(await store.get('u2'), null);
  assert.equal(await store.get(null), null);
  assert.equal((await store.set('u1', '')).ok, false);
  assert.equal(await store.get('u1'), '민지'); // invalid input does not overwrite
  await store.remove();
  assert.equal(await store.get('u1'), null);
});
test('greeting and display name', () => {
  assert.equal(greeting('민지', '2주차 루틴 진행 중'), '민지님, 2주차 루틴 진행 중');
  assert.equal(greeting(null, '2주차 루틴 진행 중'), '2주차 루틴 진행 중');
  assert.equal(displayName(null), DEFAULT_NAME);
  assert.equal(displayName('민지'), '민지');
});
