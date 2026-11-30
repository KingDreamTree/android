import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localizePartKeys, partNameKo, partNamesKo, UNKNOWN_PART } from './part-names.ts';

test('part keys become Korean, never the raw enum', () => {
  assert.equal(partNameKo('Left_Upper_Arm'), '왼팔 상완');
  assert.equal(partNameKo('Right_Upper_Arm'), '오른팔 상완');
  assert.equal(partNameKo('Torso'), '몸통');
  assert.equal(partNameKo('Right_Lower_Leg'), '오른쪽 종아리');
  assert.equal(partNameKo('LEFT_ARM'), '왼팔');
});
test('server name_ko wins and gets the app wording', () => {
  assert.equal(partNameKo('Left_Upper_Arm', [{ class_name: 'Left_Upper_Arm', name_ko: '왼팔 위팔' }]), '왼팔 상완');
  assert.equal(partNameKo('Left_Lower_Arm', [{ class_name: 'Left_Lower_Arm', name_ko: null }]), '왼팔 전완');
});
test('unknown keys fall back to a generic label; Korean text passes through', () => {
  assert.equal(partNameKo('Left_Elbow_Pad'), UNKNOWN_PART);
  assert.equal(partNameKo('Shoulder'), UNKNOWN_PART);
  assert.equal(partNameKo(''), UNKNOWN_PART);
  assert.equal(partNameKo(null), UNKNOWN_PART);
  assert.equal(partNameKo('가슴'), '가슴');
  assert.equal(partNameKo('오른쪽 팔뚝'), '오른쪽 전완');
});
test('focus area lists are translated and de-duplicated', () => {
  assert.deepEqual(partNamesKo(['Left_Upper_Arm', 'Right_Upper_Arm', 'Torso']), ['왼팔 상완', '오른팔 상완', '몸통']);
  assert.deepEqual(partNamesKo(['Foo_Bar', 'Baz_Qux']), [UNKNOWN_PART]);
});
test('keys embedded in server text are replaced; ordinary English stays', () => {
  assert.equal(localizePartKeys('Left_Upper_Arm·Torso 중심으로 상체를 키워요'), '왼팔 상완·몸통 중심으로 상체를 키워요');
  assert.equal(localizePartKeys('체중 70kg 기준 · RIR 2'), '체중 70kg 기준 · RIR 2');
  assert.equal(localizePartKeys(null), '');
});
