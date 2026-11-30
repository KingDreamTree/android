import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cycleTabs, dayState, exerciseChips, exerciseImage, exerciseVideo, firstOpenStep, stepLabel } from './routine-view.ts';

const ex = (patch: Record<string, unknown> = {}) => ({ exercise_kind: 'STRENGTH' as const, load_guide: null, sets: 3, reps: 10, duration_min: null, rest_sec: 60, ...patch }) as never;

test('cycle tabs map cycle_no onto 1..total weeks', () => {
  assert.deepEqual(cycleTabs({ cycle_no: 2, is_completed: false }, 4).map(t => t.state), ['done', 'current', 'upcoming', 'upcoming']);
  assert.deepEqual(cycleTabs({ cycle_no: 4, is_completed: true }, 4).map(t => t.state), ['done', 'done', 'done', 'done']);
  // Out-of-range cycle numbers stay inside the tabs.
  assert.deepEqual(cycleTabs({ cycle_no: 9, is_completed: false }, 4).map(t => t.state), ['done', 'done', 'done', 'current']);
  assert.equal(cycleTabs({ cycle_no: 1, is_completed: false }, 0).length, 1);
});
test('day state follows next_day_order inside the cycle', () => {
  const p = { next_day_order: 2, is_completed: false };
  assert.deepEqual([1, 2, 3].map(d => dayState(d, p)), ['done', 'current', 'upcoming']);
  assert.deepEqual([1, 2, 3].map(d => dayState(d, { ...p, is_completed: true })), ['done', 'done', 'done']);
});
test('prescription chips: weight only when the server gave a load guide', () => {
  assert.deepEqual(exerciseChips(ex({ load_guide: { min_kg: 20, max_kg: 20 } })), [{ label: '무게', value: '20kg' }, { label: '세트', value: '3세트' }, { label: '횟수', value: '10회' }]);
  assert.deepEqual(exerciseChips(ex()), [{ label: '세트', value: '3세트' }, { label: '횟수', value: '10회' }, { label: '휴식', value: '60초' }]);
  assert.deepEqual(exerciseChips(ex({ reps: null, duration_min: 2 })).map(c => c.value), ['3세트', '2분', '60초']);
  assert.deepEqual(exerciseChips(ex({ exercise_kind: 'CARDIO', duration_min: 20, rest_sec: null })), [{ label: '시간', value: '20분' }]);
  assert.deepEqual(exerciseChips(ex({ sets: null, reps: null, rest_sec: null })), []);
});
test('only https media is used', () => {
  assert.equal(exerciseImage({ image_url: 'https://cdn/x.jpg' }), 'https://cdn/x.jpg');
  assert.equal(exerciseImage({ image_url: 'http://cdn/x.jpg' }), null);
  assert.equal(exerciseImage({ image_url: null }), null);
  assert.equal(exerciseVideo({ video_url: 'https://v/x.mp4' }), 'https://v/x.mp4');
  assert.equal(exerciseVideo({ video_url: null }), null);
});
test('workout step label and resume position', () => {
  const list = [{ name: '스쿼트' }, { name: '레그 프레스' }, { name: '런지' }];
  assert.deepEqual(stepLabel(0, list), { step: 'STEP 1/3', next: '레그 프레스' });
  assert.deepEqual(stepLabel(2, list), { step: 'STEP 3/3', next: null });
  assert.deepEqual(stepLabel(7, list), { step: 'STEP 3/3', next: null });
  assert.deepEqual(stepLabel(0, []), { step: 'STEP 0/0', next: null });
  assert.equal(firstOpenStep([1, 2, 3], [1]), 1);
  assert.equal(firstOpenStep([1, 2, 3], [1, 2, 3]), 2);
  assert.equal(firstOpenStep([], []), 0);
});

import { noteCoversRir, restNote } from './routine-view.ts';
test('rest is kept as its own line when the chips are full (R4)', () => {
  const full = ex({ load_guide: { min_kg: 20, max_kg: 20 }, sets: 4, reps: 12, rest_sec: 90 });
  assert.equal(exerciseChips(full).some(c => c.label === '휴식'), false);
  assert.equal(restNote(full), '세트 사이 휴식 90초');
  // Rest already shown as a chip → no duplicate line.
  assert.equal(restNote(ex()), null);
  assert.equal(restNote(ex({ rest_sec: null })), null);
});
test('posture guide skips the RIR line when the note already covers it', () => {
  assert.equal(noteCoversRir('12회를 마쳤을 때 2회 정도 여유가 남는 무게로 하세요.'), true);
  assert.equal(noteCoversRir('RIR 2를 지켜주세요'), true);
  assert.equal(noteCoversRir('허리를 곧게 펴고 천천히 내려가세요.'), false);
  assert.equal(noteCoversRir(null), false);
});

import { weekTabHint } from './routine-view.ts';
test('week tab hints explain locked future weeks', () => {
  assert.equal(weekTabHint(3, 'upcoming', 1), '1주차를 마치면 3주차가 열려요.');
  assert.ok(weekTabHint(1, 'current', 1).startsWith('지금 1주차'));
  assert.ok(weekTabHint(1, 'done', 2).includes('마쳤어요'));
});
