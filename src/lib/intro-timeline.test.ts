import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FULL, SHORT, introLength, slowSpinnerAfter } from './intro-timeline.ts';

test('full intro: segments line up and end inside the total', () => {
  assert.equal(FULL.lift.start + FULL.lift.duration, FULL.fall.start);
  assert.equal(FULL.fall.start + FULL.fall.duration, FULL.contact);
  assert.ok(FULL.settle.start + FULL.settle.duration <= FULL.sweep.start);
  assert.ok(FULL.sweep.start + FULL.sweep.duration <= FULL.tagline.start + 50);
  assert.equal(FULL.tagline.start + FULL.tagline.duration, FULL.total);
  assert.ok(FULL.shake.steps.reduce((a, s) => a + s.duration, 0) <= 120);
  assert.ok(Math.max(...FULL.shake.steps.map(s => Math.abs(s.y))) <= 3);
});
test('short intro stays quick; spinner never shows during the intro', () => {
  assert.ok(SHORT.total <= 250);
  assert.equal(SHORT.settle.up.duration + SHORT.settle.down.duration, SHORT.total);
  for (const mode of ['full', 'short'] as const) for (const reduced of [false, true]) assert.ok(slowSpinnerAfter(mode, reduced) > introLength(mode, reduced));
  assert.equal(introLength('full', false), 1600);
});
