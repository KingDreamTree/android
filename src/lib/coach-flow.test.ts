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
test('[R1] no re-send offer within 60s of the first request, and a new routine version is stale', async () => {
  const { COACH_RESEND_AFTER_MS } = await import('./coach-flow.ts');
  const sentAt = 1_000_000;
  const pending = { sessionId: 's', routineId: 'v1', routineVersion: 3, revisionIds: [], summary: '세트 조정', messages: [], sentAt };
  assert.equal(decideCoachRetry(pending, [], { month_routine_id: 'v1', version: 3 }, sentAt + 10_000), 'wait', 'may still be processing');
  assert.equal(decideCoachRetry(pending, [], { month_routine_id: 'v1', version: 3 }, sentAt + COACH_RESEND_AFTER_MS), 'resend');
  assert.equal(decideCoachRetry(pending, [], { month_routine_id: 'v1', version: 4 }, sentAt + COACH_RESEND_AFTER_MS), 'stale', 'version changed on the same routine id');
  assert.equal(decideCoachRetry(pending, [{ routine_revision_id: 'n', interpretation: '세트 조정' } as never], { month_routine_id: 'v2', version: 4 }, sentAt + 1), 'applied', 'a landed apply wins');
});
