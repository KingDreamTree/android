import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ProgressRecord } from '../../shared/contracts.ts';
import { deltaTone, progressChartModel, scoreRange, smoothPath } from './progress-chart.ts';

const record = (month: string, score: number | null, target = 't1'): ProgressRecord => ({
  record_id: month, target_session_id: target, analysis_session_id: month, measured_at: `${month}-15`, similarity_score: score,
  score_source: 'RULE', summary: null, is_demo: false, user_photo: null,
});

test('dynamic Y axis: scores ± margin snapped to 5, inside 0..100', () => {
  assert.deepEqual(scoreRange([30, 35, 40]), { lo: 25, hi: 45 });
  assert.deepEqual(scoreRange([10, 90]), { lo: 0, hi: 100 });
  assert.deepEqual(scoreRange([97]), { lo: 90, hi: 100 });
  assert.deepEqual(scoreRange([50]), { lo: 45, hi: 55 });
  assert.deepEqual(scoreRange([]), { lo: 0, hi: 100 });
  const r = scoreRange([3]);
  assert.ok(r.lo === 0 && r.hi - r.lo >= 10);
});
test('smooth path passes through every point', () => {
  assert.equal(smoothPath([]), '');
  const d = smoothPath([{ x: 0, y: 10 }, { x: 50, y: 0 }, { x: 100, y: 20 }]);
  assert.ok(d.startsWith('M0 10'));
  assert.equal((d.match(/C/g) ?? []).length, 2);
  assert.ok(d.endsWith('100 20'));
});
test('chart model: same-goal runs become lines and areas; the latest valid node is marked', () => {
  const m = progressChartModel([record('2026-09', 30), record('2026-10', 35), record('2026-11', 40), record('2026-12', null)], 320, 180);
  assert.equal(m.lines.length, 1);
  assert.equal(m.areas.length, 1);
  assert.ok(m.areas[0].endsWith('Z'));
  assert.equal(m.latest?.score, 40);
  assert.equal(m.latest?.item.record_id, '2026-11');
  assert.deepEqual(m.grid.map(g => g.value), [45, 35, 25]);
  // hi at the top of the plot, lo at the bottom
  assert.ok(m.grid[0].y < m.grid[2].y);
  assert.equal(m.points[3].y, null);
});
test('chart model fits the example series and December scores from 30 through 100', () => {
  for (let score = 30; score <= 100; score++) {
    const model = progressChartModel([
      record('2026-09', 30), record('2026-10', 35), record('2026-11', 40), record('2026-12', score),
    ], 282, 190);

    assert.equal(model.latest?.score, score);
    assert.equal(model.lines.length, 1);
    const [top, , bottom] = model.grid;
    for (const point of model.points) {
      assert.ok(point.y != null && point.y >= top.y && point.y <= bottom.y, `December score: ${score}`);
    }
  }
});
test('chart model: a different goal breaks the line', () => {
  const m = progressChartModel([record('2026-09', 40, 'a'), record('2026-10', 50, 'a'), record('2026-11', 60, 'b'), record('2026-12', 70, 'b')], 320, 180);
  assert.equal(m.lines.length, 2);
});
test('delta badge: up green, down warning', () => {
  assert.deepEqual(deltaTone(10), { tone: 'success', text: '+10점' });
  assert.deepEqual(deltaTone(-3.4), { tone: 'warning', text: '-3점' });
  assert.deepEqual(deltaTone(0.2), { tone: 'neutral', text: '변화 없음' });
  assert.equal(deltaTone(null), null);
});

import { labelPlacement } from './progress-chart.ts';
/** Sample a cubic-bezier path string and return the min/max y it reaches. */
function yExtent(d: string) {
  const nums = d.replace(/[MC]/g, ' ').trim().split(/\s+/).map(Number);
  let x0 = nums[0]; let y0 = nums[1]; let lo = y0; let hi = y0;
  for (let i = 2; i + 5 < nums.length + 1; i += 6) {
    const [, c1y, , c2y, , y3] = nums.slice(i, i + 6);
    for (let k = 0; k <= 20; k++) {
      const t = k / 20; const u = 1 - t;
      const y = u * u * u * y0 + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * y3;
      lo = Math.min(lo, y); hi = Math.max(hi, y);
    }
    x0 = nums[i + 4]; y0 = y3;
  }
  void x0;
  return { lo, hi };
}
test('R5: the curve never overshoots the measured values', () => {
  for (const pts of [
    [{ x: 0, y: 55 }, { x: 50, y: 45 }, { x: 100, y: 45 }], // flat end (45 → 55 → 55 in screen y)
    [{ x: 0, y: 100 }, { x: 33, y: 0 }, { x: 66, y: 0 }, { x: 100, y: 100 }], // 0 → 100 → 100 → 0
    [{ x: 0, y: 80 }, { x: 50, y: 50 }, { x: 100, y: 20 }], // monotone
  ]) {
    const e = yExtent(smoothPath(pts));
    const ys = pts.map(p => p.y);
    assert.ok(e.lo >= Math.min(...ys) - 1e-6 && e.hi <= Math.max(...ys) + 1e-6, JSON.stringify({ pts, e }));
  }
});
test('Y axis ticks land on 5/10 steps', () => {
  const r = scoreRange([45, 80]);
  assert.equal((r.hi - r.lo) % 10, 0);
  assert.equal(((r.lo + r.hi) / 2) % 5, 0);
});
test('node labels avoid the line', () => {
  assert.deepEqual(labelPlacement(80, 40, 70), { dx: 0, dy: -11, anchor: 'middle' }); // peak (smaller y = higher)
  assert.equal(labelPlacement(40, 90, null).dy > 0, true); // valley at the end (74 → 50): below
  assert.equal(labelPlacement(80, 60, 40).anchor, 'end'); // rising
  assert.equal(labelPlacement(40, 60, 80).anchor, 'start'); // falling
});
