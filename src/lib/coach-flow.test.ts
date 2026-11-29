import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chatText, decideCoachRetry, toolEventLabel } from './coach-flow.ts';

test('[13] raw JSON answers are not shown as chat text', () => {
  assert.equal(chatText('{"tool":"x"}'), null); assert.equal(chatText(' [1,2] '), null);
  assert.equal(chatText('  무릎이 아팠어요 '), '무릎이 아팠어요'); assert.equal(chatText(null), null); assert.equal(chatText(''), null);
});
test('[13] tool events become specific badges', () => {
  assert.equal(toolEventLabel({ name: 'flag_contraindication', args: { area: '무릎' } }), '무릎 → 주의 부위 등록');
  assert.equal(toolEventLabel({ name: 'flag_contraindication', args: { body_part: '허리' } }), '허리 → 주의 부위 등록');
  assert.equal(toolEventLabel({ name: 'flag_contraindication', args: {} }), '주의 부위 등록');
  assert.equal(toolEventLabel({ name: 'replace_exercise', args: {} }), '운동 교체');
  assert.equal(toolEventLabel({ name: 'adjust_intensity', args: {} }), '강도 조절');
});
test('[13] re-apply is offered only when the revision list confirms nothing was applied', () => {
  const pending = { sessionId: 's', routineId: 'v1', revisionIds: ['old'], summary: '세트 조정', messages: [] };
  const old = { routine_revision_id: 'old', interpretation: '세트 조정' } as never;
  const applied = { routine_revision_id: 'new', interpretation: '세트 조정' } as never;
  assert.equal(decideCoachRetry(pending, [old], { month_routine_id: 'v1' }), 'resend');
  assert.equal(decideCoachRetry(pending, [old, applied], { month_routine_id: 'v2' }), 'applied');
  assert.equal(decideCoachRetry(pending, [old], { month_routine_id: 'v2' }), 'stale');
});
