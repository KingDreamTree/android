import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EXCLUDED_REASON_FALLBACK, excludedReasonText, isCode, photoSideText, readableReason } from './reason-text.ts';

test('exclusion codes become Korean sentences', () => {
  assert.equal(excludedReasonText('MOSTLY_CLOTHING'), '옷에 가려 비교에서 뺐어요');
  assert.equal(excludedReasonText('NOT_DETECTED'), '사진에서 찾지 못했어요');
  assert.equal(excludedReasonText('TRUNCATED'), '사진에서 잘려 전체 모양을 확인할 수 없었어요');
  assert.equal(excludedReasonText('SOMETHING_NEW'), EXCLUDED_REASON_FALLBACK);
  assert.equal(excludedReasonText(null), EXCLUDED_REASON_FALLBACK);
});
test('a Korean server sentence is kept as is', () => {
  assert.equal(excludedReasonText('왼쪽 허벅지가 대부분 옷에 가려져 있어요.'), '왼쪽 허벅지가 대부분 옷에 가려져 있어요.');
});
test('photo side and generic code guard', () => {
  assert.equal(photoSideText('USER'), '현재 사진');
  assert.equal(photoSideText('REFERENCE'), '목표 사진');
  assert.equal(photoSideText('X'), null);
  assert.equal(isCode('MOSTLY_CLOTHING'), true);
  assert.equal(isCode('RIR 2'), false);
  assert.equal(readableReason('NOT_DETECTED'), '사진에서 찾지 못했어요');
  assert.equal(readableReason('UNKNOWN_CODE'), EXCLUDED_REASON_FALLBACK);
  assert.equal(readableReason('사진 각도 때문에 판단이 어려워요'), '사진 각도 때문에 판단이 어려워요');
  assert.equal(readableReason(''), null);
});
