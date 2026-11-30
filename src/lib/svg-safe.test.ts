import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MIN_SVG_RADIUS, safeRadius } from './svg-safe.ts';
import { CRACK_IMAGE } from './intro-timeline.ts';

test('safeRadius never returns 0, a negative or a non-finite radius', () => {
  for (const v of [0, -0, -5, 0.2, Number.NaN, Number.NEGATIVE_INFINITY]) assert.equal(safeRadius(v), MIN_SVG_RADIUS);
  assert.ok(MIN_SVG_RADIUS > 0);
  assert.equal(safeRadius(42), 42);
});
test('crack reveal mask radii stay > 0 over the whole animation (reveal 0 → 1)', () => {
  for (let i = 0; i <= 100; i += 1) {
    const p = i / 100;
    assert.ok(safeRadius(CRACK_IMAGE.mask.rx * p) > 0);
    assert.ok(safeRadius(CRACK_IMAGE.mask.ry * p) > 0);
  }
});
