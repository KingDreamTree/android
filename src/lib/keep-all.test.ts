import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NO_BREAK_SPACE as NBSP, WORD_JOINER as WJ, joinEdges, keepAll, stripJoiners, widont } from './keep-all.ts';

const show = (s: string) => s.split(WJ).join('|').split(NBSP).join('_');

test('joins Hangul letters inside a 어절 only; spaces stay break points', () => {
  assert.equal(show(keepAll('약한 부위 중심으로')), '약|한 부|위_중|심|으|로');
  // 8 어절: the last two are glued (widow control), so 6 break points (7 pieces) remain.
  assert.equal(keepAll('운동 횟수만 고르면 약한 부위 중심으로 루틴을 짜드려요.').split(' ').length, 7);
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
  assert.equal(show(keepAll('스쿼트 → 레그프레스')), '스|쿼|트 →_레|그|프|레|스');
  assert.equal(show(keepAll('DAY 2 · 당기기')), 'DAY 2 ·_당|기|기');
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

test('widont: glues the last two 어절 of each line with 3+ 어절', () => {
  assert.equal(widont('부위별 차이를 알려드려요.'), `부위별 차이를${NBSP}알려드려요.`);
  assert.equal(widont('힘들었던 점을 말하면 루틴을 바꾸고,\n변화는 매달 기록해요.'), `힘들었던 점을 말하면 루틴을${NBSP}바꾸고,\n변화는 매달${NBSP}기록해요.`);
});

test('widont: lines under 3 어절 are untouched (labels, number + unit)', () => {
  for (const s of ['주 3회', '확인하고 분석', '70', '', '다음 운동부터\n새 루틴']) assert.equal(widont(s), s);
});

test('widont: keeps punctuation, trailing spaces and spacing', () => {
  assert.equal(widont('나는, 정말 좋아요!'), `나는, 정말${NBSP}좋아요!`);
  assert.equal(widont('분석 결과로 만든 나만의 '), `분석 결과로 만든${NBSP}나만의 `);
  assert.equal(widont('A  B  C'), `A  B${NBSP}C`);
});

test('keepAll applies widont before joining', () => {
  assert.equal(show(keepAll('목표와 현재 사진 두 장으로\n부위별 차이를 알려드려요.')), '목|표|와 현|재 사|진 두_장|으|로\n부|위|별 차|이|를_알|려|드|려|요.');
});
