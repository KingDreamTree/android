import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blockedBadge, displayPartName, hasScore, judgedParts, priorityHeadline } from './analysis-format.ts';

const parts = [
  { class_name: 'Left_Upper_Arm', name_ko: '왼쪽 위팔', gap_level: 'SIGNIFICANT' },
  { class_name: 'Right_Upper_Arm', name_ko: '오른쪽 위팔', gap_level: 'SIGNIFICANT' },
  { class_name: 'Torso', name_ko: '몸통', gap_level: 'SIGNIFICANT' },
  { class_name: 'Left_Lower_Leg', name_ko: '왼쪽 종아리', gap_level: 'SLIGHT' },
  { class_name: 'Left_Lower_Arm', name_ko: '왼쪽 팔뚝', gap_level: null, blocked_reason: '옷에 가려짐' },
];
test('[18] priority headline: ties with the top gap, left/right merged into 양쪽', () => {
  assert.equal(priorityHeadline(['Left_Upper_Arm', 'Right_Upper_Arm', 'Torso', 'Left_Lower_Leg'], parts), '양쪽 상완·몸통 중심 개선 필요');
  assert.equal(priorityHeadline(['Left_Lower_Leg'], parts), '왼쪽 종아리 중심 개선 필요');
  assert.equal(priorityHeadline([], parts), '개선 포인트 요약');
});
test('[18] part names, inbody badge, judged parts and quick score', () => {
  assert.equal(displayPartName('왼쪽 팔뚝'), '왼쪽 전완');
  assert.equal(blockedBadge(parts[4], 'i1'), '옷에 가려짐 · 인바디 기준');
  assert.equal(blockedBadge(parts[4], null), '옷에 가려짐');
  assert.equal(blockedBadge(parts[0], 'i1'), null);
  assert.equal(judgedParts(parts).length, 4);
  assert.equal(hasScore(null), false); assert.equal(hasScore(0), true);
});

import { gapTone, retainSelection } from './analysis-format.ts';
test('gap level tones follow the semantic colors', () => {
  assert.deepEqual(['NONE', 'SLIGHT', 'MODERATE', 'SIGNIFICANT', null].map(l => gapTone(l).tone), ['success', 'info', 'warning', 'danger', 'neutral']);
  assert.equal(gapTone('SIGNIFICANT').label, '뚜렷한 차이');
});
test('selected part survives a refresh of the same result', () => {
  const parts = [{ class_name: 'Arm', gap_level: 'SLIGHT' }, { class_name: 'Leg', gap_level: 'NONE' }, { class_name: 'Hidden', gap_level: null }];
  assert.equal(retainSelection('Leg', parts), 'Leg');
  assert.equal(retainSelection('Hidden', parts), 'Arm');
  assert.equal(retainSelection(null, parts), 'Arm');
  assert.equal(retainSelection('Leg', []), null);
});

import { scoreBasisText } from './analysis-format.ts';
test('score caption is user wording, never the formula', () => {
  assert.equal(scoreBasisText(5), '사진에서 비교할 수 있었던 5개 부위를 기준으로 낸 점수예요.');
  assert.ok(!scoreBasisText(0).includes('가중'));
});

import { checkItems, directionDetail, isInternalRationale, scoreExplanation } from './analysis-format.ts';
test('score explanation hides scorer jargon (F-13)', () => {
  const raw = '판단된 5개 부위의 격차 등급을 등간 사상(등급당 25점)한 신뢰도 가중 평균 — 보통 5';
  assert.equal(isInternalRationale(raw), true);
  assert.ok(scoreExplanation(raw, 5).startsWith('사진에서 비교할 수 있었던 5개 부위'));
  assert.equal(scoreExplanation('부위별 차이가 작을수록 높아요.', 5), '부위별 차이가 작을수록 높아요.');
});
test('check list uses one source for excluded parts (F-03)', () => {
  const limits = ['왼쪽 허벅지: 대부분 옷에 가려져 있어 비교에서 뺐습니다'];
  const ours = ['왼쪽 허벅지(현재 사진): 옷에 가려 비교에서 뺐어요'];
  assert.deepEqual(checkItems(['조명이 어두워요'], limits, ours), ['조명이 어두워요', limits[0]]);
  assert.deepEqual(checkItems([], [], ours), ours);
  assert.deepEqual(checkItems(['a', 'a'], null, []), ['a']);
});
test('direction card is hidden when it repeats the one-line summary', () => {
  assert.equal(directionDetail({ summary: '하체를 먼저 키워요', reason: null }, '하체를 먼저 키워요'), null);
  assert.equal(directionDetail({ summary: '하체를 먼저 키워요', reason: '허벅지 차이가 가장 커요' }, '하체를 먼저 키워요'), '허벅지 차이가 가장 커요');
  assert.equal(directionDetail({ summary: '상체 위주', reason: null }, '다른 요약'), '상체 위주');
  assert.equal(directionDetail(null, 'x'), null);
});
