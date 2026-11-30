import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planDialogButtons } from './dialog-plan.ts';

test('two buttons: cancel (ghost) left, action (primary) right', () => {
  const p = planDialogButtons([{ text: '취소', style: 'cancel' }, { text: '로그아웃' }]);
  assert.equal(p.layout, 'row');
  assert.deepEqual(p.buttons.map(b => [b.text, b.variant]), [['취소', 'ghost'], ['로그아웃', 'primary']]);
  assert.equal(p.cancel?.text, '취소');
});
test('destructive stays danger, never yellow', () => {
  const p = planDialogButtons([{ text: '취소', style: 'cancel' }, { text: '모두 삭제하고 탈퇴', style: 'destructive' }]);
  assert.deepEqual(p.buttons.map(b => b.variant), ['ghost', 'destructive']);
});
test('three or more stack: last default is the one primary, cancel at the bottom', () => {
  const p = planDialogButtons([{ text: '취소', style: 'cancel' }, { text: '목표도 바꾸기' }, { text: '같은 목표로 측정' }]);
  assert.equal(p.layout, 'column');
  assert.deepEqual(p.buttons.map(b => [b.text, b.variant]), [['목표도 바꾸기', 'secondary'], ['같은 목표로 측정', 'primary'], ['취소', 'ghost']]);
});
test('no buttons → a single 확인', () => {
  const p = planDialogButtons(undefined);
  assert.deepEqual(p.buttons.map(b => [b.text, b.variant]), [['확인', 'primary']]);
  assert.equal(p.cancel, null);
});
