import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CRACK_IMAGE, FULL, REDUCED, SHORT, introLength, slowSpinnerAfter } from './intro-timeline.ts';

test('full intro: segments line up and end inside the total', () => {
  assert.equal(FULL.lift.start + FULL.lift.duration, FULL.fall.start);
  assert.equal(FULL.fall.start + FULL.fall.duration, FULL.contact);
  assert.equal(FULL.settle.start, FULL.contact);
  assert.equal(FULL.crack.start, FULL.contact);
  assert.ok(FULL.fill.start >= FULL.contact && FULL.fill.start <= FULL.contact + 100, 'fill follows the landing');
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
test('crack image: wider than the screen, mask 3:1 and covering the whole image from the impact point', () => {
  const W = CRACK_IMAGE.width; const H = W * CRACK_IMAGE.aspect;
  assert.ok(W >= 400 && W <= 440);
  assert.ok(Math.abs(CRACK_IMAGE.mask.rx / CRACK_IMAGE.mask.ry - 3) < 0.05);
  const ix = W * CRACK_IMAGE.impact.x; const iy = H * CRACK_IMAGE.impact.y;
  const solid = 1 - CRACK_IMAGE.mask.feather;
  for (const [x, y] of [[0, 0], [W, 0], [0, H], [W, H]]) {
    const d = ((x - ix) / CRACK_IMAGE.mask.rx) ** 2 + ((y - iy) / CRACK_IMAGE.mask.ry) ** 2;
    assert.ok(d <= solid ** 2, 'corner inside the opaque part of the final mask');
  }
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
