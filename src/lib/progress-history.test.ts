import { test } from 'node:test';
import assert from 'node:assert/strict';
import { progressChart, progressDate, progressLabelIndexes, progressStats, sameProgressGoal } from './progress-history.ts';
import type { ProgressRecord } from '../../shared/contracts.ts';

const record = (month: string, score: number | null, target = 'goal', source = 'RULE'): ProgressRecord => ({
  record_id: month, target_session_id: target, analysis_session_id: month,
  measured_at: `${month}-01`, similarity_score: score, score_source: source,
  summary: null, is_demo: true, user_photo: null,
});
test('history is chronological, zero is a real score and negative changes are retained', () => {
  const stats = progressStats([record('2026-11', 0), record('2026-09', 62)]);
  assert.equal(stats.latest?.measured_at, '2026-11-01');
  assert.equal(stats.delta, -62);
  assert.deepEqual(progressStats([]), { sorted: [], latest: null, delta: null });
});
test('missing latest score is not replaced by an older score or converted to zero', () => {
  const rows = [record('2026-09', 62), record('2026-10', null), record('2026-11', 74)];
  assert.equal(progressChart(rows)[1].y, null);
  assert.equal(progressStats(rows.slice(0, 2)).latest?.similarity_score, null);
  assert.equal(progressStats(rows.slice(0, 2)).delta, null);
});
test('changes are not calculated between different targets', () => {
  assert.equal(progressStats([record('2026-09', 62), record('2026-11', 74, 'other')]).delta, null);
  assert.equal(sameProgressGoal(record('2026-09', 62), record('2026-10', 70, 'other')), false);
});
test('score source does not split the series: same goal, DEMO and live scores connect and delta spans them', () => {
  const rows = [record('2026-09', 62, 'goal', 'DEMO'), record('2026-11', 74, 'goal', 'DEMO'), record('2026-12', 81, 'goal', 'RULE')];
  assert.equal(sameProgressGoal(rows[1], rows[2]), true);
  assert.equal(progressStats(rows).delta, 19);
  // Different real goals stay separate even when the score source is the same.
  assert.equal(progressStats([record('2026-11', 74, 'goal-a', 'RULE'), record('2026-12', 81, 'goal-b', 'RULE')]).delta, null);
});
test('chart uses fixed 0-100 axis, calendar spacing and centers a single record', () => {
  const points = progressChart([record('2026-09', 0), record('2026-10', 50), record('2026-12', 100)]);
  assert.deepEqual(points.map(p => p.y), [122, 74, 26]);
  assert.deepEqual(points.map(p => p.x), [34, 124, 304]);
  assert.equal(progressChart([record('2026-09', 62)])[0].x, 169);
});
test('measurement date is preserved independently of device timezone', () => {
  assert.equal(progressDate('2026-09-01'), '2026. 9. 1');
});
test('month labels: every point up to 6 points, thinned beyond that but first and last always stay', () => {
  assert.deepEqual([...progressLabelIndexes(4)], [0, 1, 2, 3]);
  assert.equal(progressLabelIndexes(6).size, 6);
  assert.deepEqual([...progressLabelIndexes(1)], [0]);
  assert.equal(progressLabelIndexes(0).size, 0);
  for (const count of [7, 8, 9, 12, 20]) {
    const picked = [...progressLabelIndexes(count)].sort((a, b) => a - b);
    assert.equal(picked[0], 0); assert.equal(picked.at(-1), count - 1);
    assert.ok(picked.length < count && picked.length <= 5, `${count}: ${picked}`);
    const gaps = picked.slice(1).map((v, i) => v - picked[i]);
    assert.ok(Math.min(...gaps) >= 2, `${count}: ${picked}`);
  }
});
test('chart with four monthly points draws four labels', () => {
  const points = progressChart(['2026-09', '2026-10', '2026-11', '2026-12'].map((m, i) => record(m, 60 + i)));
  const labels = progressLabelIndexes(points.length);
  assert.equal(points.filter((_, i) => labels.has(i)).length, 4);
});
