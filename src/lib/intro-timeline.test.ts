import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CRACK_STYLE, FULL, REDUCED, SHORT, introLength, slowSpinnerAfter } from './intro-timeline.ts';
import { CRACK_PATHS, CRACK_SEED } from './intro-cracks.ts';
import { generateCracks, polylineLength } from './crack-gen.ts';
import { crackShape, cumulative } from './crack-shape.ts';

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
  assert.ok(FULL.crack.duration >= 120 && FULL.crack.duration <= 180);
});
test('fill starts below the FIT ink and ends above it (first frame white, last frame brand colours)', () => {
  assert.ok(FULL.fill.fromY > 585);
  assert.ok(FULL.fill.toY + FULL.fill.feather < 439);
});
test('baked cracks equal the seeded generator output', () => {
  assert.deepEqual(CRACK_PATHS, generateCracks(CRACK_SEED));
  assert.deepEqual(generateCracks(CRACK_SEED), generateCracks(CRACK_SEED));
});
test('crack shape: 3 asymmetric mains + 2–4 branches, zigzag, tapered, inside the box', () => {
  const mains = CRACK_PATHS.filter(p => p.parent == null); const branches = CRACK_PATHS.filter(p => p.parent != null);
  assert.equal(mains.length, 3);
  assert.ok(branches.length >= 2 && branches.length <= 4);
  for (const m of mains) {
    assert.deepEqual(m.points[0], [0, 0]);
    assert.ok(m.points.length - 1 >= 6 && m.points.length - 1 <= 12, 'segments');
    assert.ok(m.widthStart >= 1.8 && m.widthStart <= 2.2 && m.widthEnd === 0.3);
  }
  const reach = mains.map(m => m.points[m.points.length - 1][0]);
  assert.notEqual(Math.round(Math.abs(reach[0])), Math.round(Math.abs(reach[1])), 'left/right asymmetric');
  const B = CRACK_STYLE.box;
  for (const p of CRACK_PATHS) for (const [x, y] of p.points) {
    assert.ok(Math.abs(x) <= 125, 'about the wordmark width');
    assert.ok(x + B.originX >= 0 && x + B.originX <= B.width && y + B.originY >= 0 && y + B.originY <= B.height);
  }
  for (const b of branches) {
    const parent = CRACK_PATHS[b.parent as number];
    assert.ok((b.parentAt as number) > 0 && (b.parentAt as number) < polylineLength(parent.points));
  }
});
test('crackShape builds a closed polygon and a lip; empty before it starts', () => {
  const p = CRACK_PATHS[0]; const xs = p.points.map(q => q[0]); const ys = p.points.map(q => q[1]);
  const input = { xs, ys, cum: cumulative(xs, ys), widthStart: p.widthStart, widthEnd: p.widthEnd };
  assert.equal(crackShape(input, 0).fill, 'M0 0Z');
  const half = crackShape(input, 40); const full = crackShape(input, 1e9);
  assert.ok(half.fill.endsWith('Z') && full.fill.length > half.fill.length);
  assert.ok(full.lip.startsWith('M'));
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
