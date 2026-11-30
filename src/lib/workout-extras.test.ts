import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localDate, restoreWorkout, sameWorkout, type SavedWorkout } from './workout-progress.ts';
import { clock, createTimer, fractionLeft, pause, reset, secondsLeft, skip, start, tick } from './rest-timer.ts';

const id = { sessionId: 's', routineId: 'r', cycleNo: 1, dayOrder: 2, date: '2026-12-01' };
test('workout progress restores only for the same session/routine/cycle/DAY/date', () => {
  const saved: SavedWorkout = { ...id, checked: [3, 1, 3, 9], step: 1 };
  assert.deepEqual(restoreWorkout(saved, id, [1, 2, 3]), { checked: [3, 1], step: 1 });
  assert.equal(restoreWorkout(saved, { ...id, date: '2026-12-02' }, [1, 2, 3]), null);
  assert.equal(restoreWorkout(saved, { ...id, routineId: 'r2' }, [1, 2, 3]), null);
  assert.equal(restoreWorkout(saved, { ...id, dayOrder: 3 }, [1, 2, 3]), null);
  assert.equal(restoreWorkout(null, id, [1]), null);
  assert.deepEqual(restoreWorkout({ ...saved, step: 99 }, id, [1, 2]), { checked: [1], step: 1 });
  assert.equal(restoreWorkout({ ...saved, checked: [], step: 0 }, id, [1, 2]), null);
  assert.equal(sameWorkout(id, { ...id }), true);
});
test('local date key', () => {
  assert.equal(localDate(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
});
test('rest timer: start, tick, pause, resume, done, skip, reset', () => {
  let t = createTimer(60);
  assert.equal(t.status, 'idle'); assert.equal(secondsLeft(t), 60);
  t = start(t, 1000); t = tick(t, 21_000);
  assert.equal(secondsLeft(t), 40); assert.equal(t.status, 'running');
  t = pause(t, 21_000); t = tick(t, 99_000);
  assert.equal(t.status, 'paused'); assert.equal(secondsLeft(t), 40);
  t = start(t, 100_000); t = tick(t, 139_500);
  assert.equal(secondsLeft(t), 1); // rounds up until the very end
  t = tick(t, 140_000);
  assert.equal(t.status, 'done'); assert.equal(fractionLeft(t), 0);
  t = start(t, 200_000); // starting again after done restarts from the full time
  assert.equal(secondsLeft(t), 60);
  assert.equal(skip(t).status, 'done');
  assert.equal(reset(skip(t)).status, 'idle');
  assert.equal(clock(90), '1:30'); assert.equal(clock(5), '0:05');
  assert.equal(createTimer(0).total, 1);
});

import { logTime } from './date-format.ts';
test('log time has no seconds', () => {
  const t = logTime(new Date(2026, 10, 30, 19, 4, 56).toISOString());
  assert.equal(t, '2026. 11. 30. 오후 7:04');
  assert.equal(logTime(new Date(2026, 0, 2, 0, 5).toISOString()), '2026. 1. 2. 오전 12:05');
  assert.equal(logTime('nope'), '');
});
