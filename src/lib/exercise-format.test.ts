import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exerciseSummary, loadText } from './exercise-format.ts';

const base = { exercise_kind: 'STRENGTH', sets: 3, reps: 10, duration_min: null, rest_sec: 60 };
test('[17] load shows one value when min equals max, and no "시작 무게" wording', () => {
  assert.equal(loadText({ load_guide: { min_kg: 10, max_kg: 10 } as never }), '10kg');
  assert.equal(loadText({ load_guide: { min_kg: 8, max_kg: 12 } as never }), '8~12kg');
  assert.equal(loadText({ load_guide: null }), null);
});
test('[17] time-based strength exercises never show "—회"', () => {
  assert.equal(exerciseSummary(base), '3세트 × 10회 × 휴식 60초');
  assert.equal(exerciseSummary({ ...base, reps: null, duration_min: 1 }), '3세트 × 1분 × 휴식 60초');
  assert.equal(exerciseSummary({ ...base, reps: null, sets: null, rest_sec: null }), '자유 진행');
  assert.equal(exerciseSummary({ ...base, exercise_kind: 'CARDIO', duration_min: 20 }), '20분');
});
