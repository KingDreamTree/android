import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ProgressRecord } from '../../shared/contracts.ts';
import { deltaTone, progressChartModel, scoreRange, smoothPath } from './progress-chart.ts';

const record = (month: string, score: number | null, target = 't1'): ProgressRecord => ({
  record_id: month, target_session_id: target, analysis_session_id: month, measured_at: `${month}-15`, similarity_score: score,
  score_source: 'RULE', summary: null, is_demo: false, user_photo: null,
});

test('dynamic Y axis: scores ± margin snapped to 5, inside 0..100', () => {
  assert.deepEqual(scoreRange([45, 55, 55]), { lo: 40, hi: 60 });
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
  const m = progressChartModel([record('2026-09', 45), record('2026-10', 55), record('2026-11', 55), record('2026-12', null)], 320, 180);
  assert.equal(m.lines.length, 1);
  assert.equal(m.areas.length, 1);
  assert.ok(m.areas[0].endsWith('Z'));
  assert.equal(m.latest?.score, 55);
  assert.equal(m.latest?.item.record_id, '2026-11');
  assert.deepEqual(m.grid.map(g => g.value), [60, 50, 40]);
  // hi at the top of the plot, lo at the bottom
  assert.ok(m.grid[0].y < m.grid[2].y);
  assert.equal(m.points[3].y, null);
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
