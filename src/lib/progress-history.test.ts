import { test } from 'node:test';
import assert from 'node:assert/strict';
import { progressChart, progressDate, progressStats } from './progress-history.ts';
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
test('changes are not calculated between different targets or score methods', () => {
  assert.equal(progressStats([record('2026-09', 62), record('2026-11', 74, 'other')]).delta, null);
  assert.equal(progressStats([record('2026-09', 62), record('2026-11', 74, 'goal', 'LOCAL_SAMPLE')]).delta, null);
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
