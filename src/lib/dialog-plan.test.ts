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
  const p = planDialogButtons([{ text: '취소', style: 'cancel' }, { text: '계속', style: 'destructive' }]);
  assert.equal(p.layout, 'row');
  assert.deepEqual(p.buttons.map(b => b.variant), ['ghost', 'destructive']);
});
test('three or more stack with the primary on top, cancel at the bottom (F-12)', () => {
  const p = planDialogButtons([{ text: '취소', style: 'cancel' }, { text: '목표도 바꾸기' }, { text: '같은 목표로 측정' }]);
  assert.equal(p.layout, 'column');
  assert.deepEqual(p.buttons.map(b => [b.text, b.variant]), [['같은 목표로 측정', 'primary'], ['목표도 바꾸기', 'secondary'], ['취소', 'ghost']]);
});
test('long two-button labels stack instead of wrapping (F-12)', () => {
  const p = planDialogButtons([{ text: '수정하기', style: 'cancel' }, { text: '확인했어요, 분석하기' }]);
  assert.equal(p.layout, 'column');
  assert.deepEqual(p.buttons.map(b => [b.text, b.variant]), [['확인했어요, 분석하기', 'primary'], ['수정하기', 'ghost']]);
  const d = planDialogButtons([{ text: '취소', style: 'cancel' }, { text: '모두 삭제하고 탈퇴', style: 'destructive' }]);
  assert.equal(d.layout, 'column');
  assert.deepEqual(d.buttons.map(b => b.variant), ['destructive', 'ghost']);
});
test('no buttons → a single 확인', () => {
  const p = planDialogButtons(undefined);
  assert.deepEqual(p.buttons.map(b => [b.text, b.variant]), [['확인', 'primary']]);
  assert.equal(p.cancel, null);
});
