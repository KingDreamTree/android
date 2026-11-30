import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CRACK_IMAGE, FULL, REDUCED, SHORT, introLength, slowSpinnerAfter } from './intro-timeline.ts';

test('full intro: segments line up and end inside the total', () => {
  assert.equal(FULL.lift.start + FULL.lift.duration, FULL.fall.start);
  assert.equal(FULL.fall.start + FULL.fall.duration, FULL.contact);
  assert.equal(FULL.settle.start, FULL.contact);
  assert.equal(FULL.crack.start, FULL.contact);
  assert.ok(FULL.fill.start >= FULL.crack.start + 80 && FULL.fill.start <= FULL.crack.start + 120, 'fill starts 80–120ms after the crack');
  assert.ok(FULL.fill.duration >= 300 && FULL.fill.duration <= 400);
  assert.ok(FULL.tagline.start >= FULL.fill.start + FULL.fill.duration, 'tagline after the fill');
  assert.ok(FULL.tagline.start + FULL.tagline.duration <= FULL.total);
  assert.ok(FULL.total >= 1600 && FULL.total <= 1800);
  assert.ok(FULL.shake.steps.reduce((a, s) => a + s.duration, 0) <= 120);
  assert.ok(Math.max(...FULL.shake.steps.map(s => Math.abs(s.y))) <= 3);
  assert.ok(FULL.crack.reveal.duration >= 160 && FULL.crack.reveal.duration <= 220);
  assert.ok(FULL.crack.start + FULL.crack.reveal.duration + FULL.crack.settleDuration <= FULL.crack.fadeStart);
});
test('fill starts below the FIT ink and ends above it (first frame white, last frame brand colours)', () => {
  assert.ok(FULL.fill.fromY > 585);
  assert.ok(FULL.fill.toY + FULL.fill.feather < 439);
});
test('crack image: wider than the screen, bursts out on the contact frame', () => {
  assert.ok(CRACK_IMAGE.width >= 400 && CRACK_IMAGE.width <= 440);
  assert.equal(FULL.crack.start, FULL.contact);
  const R = FULL.crack.reveal;
  assert.ok(R.duration >= 160 && R.duration <= 200);
  assert.ok(R.fromScale > 0 && R.fromScale < 0.5, 'starts small, already visible');
  assert.ok(R.opaqueAt > 0 && R.opaqueAt <= 0.3, 'opaque within the first frames');
});
test('short and reduced stay quick; spinner never shows during the intro', () => {
  assert.ok(SHORT.total <= 300);
  assert.ok(SHORT.settle.up.duration + SHORT.settle.down.duration <= SHORT.total);
  assert.ok(SHORT.fill.start + SHORT.fill.duration <= SHORT.total);
  assert.equal(REDUCED.full.fill.duration, 200);
  assert.ok(REDUCED.full.tagline.start + REDUCED.full.tagline.duration <= REDUCED.full.total);
  for (const mode of ['full', 'short'] as const) for (const reduced of [false, true]) assert.ok(slowSpinnerAfter(mode, reduced) > introLength(mode, reduced));
  assert.equal(introLength('full', false), 1700);
});
