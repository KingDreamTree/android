import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isNearEnd, splitChange } from './coach-view.ts';

test('auto-follow only within 80dp of the bottom', () => {
  assert.equal(isNearEnd(1000, 400, 600), true);
  assert.equal(isNearEnd(1000, 320, 600), true); // exactly 80dp away
  assert.equal(isNearEnd(1000, 319, 600), false);
  assert.equal(isNearEnd(500, 0, 600), true); // content shorter than the viewport
});
test('change lines split on the first arrow', () => {
  assert.deepEqual(splitChange('스쿼트 → 레그프레스'), { from: '스쿼트', to: '레그프레스' });
  assert.deepEqual(splitChange('무릎->주의 부위 등록'), { from: '무릎', to: '주의 부위 등록' });
  assert.deepEqual(splitChange('A → B → C'), { from: 'A', to: 'B → C' });
  assert.deepEqual(splitChange('세트 수를 줄였어요'), { text: '세트 수를 줄였어요' });
  assert.deepEqual(splitChange(' → 레그프레스'), { text: '→ 레그프레스' });
});

import { tipAt, WAIT_TIPS } from './wait-tips.ts';
test('wait tips rotate and wrap', () => {
  assert.equal(tipAt(0), WAIT_TIPS[0]);
  assert.equal(tipAt(WAIT_TIPS.length + 1), WAIT_TIPS[1]);
  assert.equal(tipAt(-1), WAIT_TIPS[1]);
  assert.equal(tipAt(2.7), WAIT_TIPS[2]);
  assert.equal(tipAt(3, []), '');
});
