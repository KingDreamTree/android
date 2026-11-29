import { test } from 'node:test';
import assert from 'node:assert/strict';
import { displayProgress, routineJobPhase } from './routine-progress.ts';

const base = { completed_count: 0, total_count: 16, cycle_no: 1, next_day_order: 1, is_completed: false, percent: 0, day_source: 'LAST_LOG' };
test('[16] completed count is clamped to the total and the percent follows it', () => {
  const shown = displayProgress({ ...base, completed_count: 37, percent: 231 });
  assert.deepEqual([shown.completedCount, shown.totalCount, shown.percent], [16, 16, 100]);
});
test('[16] Day is the cumulative position across cycles', () => {
  assert.equal(displayProgress({ ...base, cycle_no: 2, next_day_order: 1 }).nextDay, 5);
  assert.equal(displayProgress({ ...base, cycle_no: 4, next_day_order: 3 }).nextDay, 15);
  assert.equal(displayProgress({ ...base, is_completed: true, cycle_no: 4, next_day_order: 4 }).nextDay, 16);
  assert.equal(displayProgress({ ...base, total_count: 0 }).nextDay, 1);
});
test('[11] routine job status maps onto the loading steps', () => {
  assert.deepEqual(['PENDING', 'PROCESSING', 'DONE', undefined].map(routineJobPhase), [1, 2, 3, 0]);
});
