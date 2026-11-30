import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WORD_JOINER as WJ, joinEdges, keepAll, stripJoiners } from './keep-all.ts';

const show = (s: string) => s.split(WJ).join('|');

test('joins Hangul letters inside a 어절 only; spaces stay break points', () => {
  assert.equal(show(keepAll('약한 부위 중심으로')), '약|한 부|위 중|심|으|로');
  assert.equal(keepAll('운동 횟수만 고르면 약한 부위 중심으로 루틴을 짜드려요.').split(' ').length, 8);
});

test('round-trips to the original text', () => {
  const s = '운동 횟수만 고르면 약한 부위 중심으로 루틴을 짜드려요.';
  assert.equal(stripJoiners(keepAll(s)), s);
});

test('joins Hangul with adjacent ASCII letters and digits in the same 어절', () => {
  assert.equal(show(keepAll('주 3회')), '주 3|회');
  assert.equal(show(keepAll('4주차')), '4|주|차');
  assert.equal(show(keepAll('SMI가')), 'SMI|가');
});

test('leaves runs without Hangul, punctuation, newlines and emoji untouched', () => {
  for (const s of ['RE:FIT', '70', '45 → 70', 'DAY 1', 'kakao@example', '12/30', '💪🔥']) assert.equal(keepAll(s), s);
  assert.equal(show(keepAll('완료!\n다음')), '완|료!\n다|음');
  assert.equal(show(keepAll('좋아요 💪')), '좋|아|요 💪');
  assert.equal(show(keepAll('스쿼트 → 레그프레스')), '스|쿼|트 → 레|그|프|레|스');
  assert.equal(show(keepAll('DAY 2 · 당기기')), 'DAY 2 · 당|기|기');
  assert.equal(show(keepAll('(가슴)')), '(가|슴)');
});

test('single characters and empty strings pass through', () => {
  assert.equal(keepAll(''), '');
  assert.equal(keepAll('가'), '가');
});

test('joinEdges glues a string to a sibling span only at word-character edges', () => {
  assert.equal(show(joinEdges('해요', true, false)), '|해요');
  assert.equal(show(joinEdges('원하는 몸과 지금의 나,\n', false, true)), '원하는 몸과 지금의 나,\n');
  assert.equal(show(joinEdges('나만의 ', false, true)), '나만의 ');
  assert.equal(joinEdges('70', true, true), '70');
});
