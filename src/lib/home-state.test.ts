import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ProgressRecord, RoutineProgress } from '../../shared/contracts.ts';
import { analyzingPhase, dayFocus, homeStage, homeStatusLine, similaritySummary, weekDone, weekStrip, type HomeInput } from './home-state.ts';

const progress = (patch: Partial<RoutineProgress> = {}): RoutineProgress => ({ completed_count: 0, total_count: 12, cycle_no: 1, next_day_order: 1, is_completed: false, percent: 0, day_source: 'LAST_LOG', ...patch });
const empty: HomeInput = { hasSession: false, draft: null, analysisDone: false, analysisStatus: null, routine: null };

test('home stage: nothing yet → before', () => {
  assert.equal(homeStage(empty), 'before');
  // A fresh session with nothing chosen is still "before" (the CTA resumes it).
  assert.equal(homeStage({ ...empty, hasSession: true, draft: { } }), 'before');
});
test('home stage: photos chosen, uploaded or analysis started → analyzing', () => {
  assert.equal(homeStage({ ...empty, hasSession: true, draft: { reference: {} } }), 'analyzing');
  assert.equal(homeStage({ ...empty, hasSession: true, draft: { uploaded: true } }), 'analyzing');
  assert.equal(homeStage({ ...empty, hasSession: true, draft: { started: true } }), 'analyzing');
  assert.equal(homeStage({ ...empty, hasSession: true, draft: null, analysisStatus: 'PENDING' }), 'analyzing');
  // Without a session there is nothing to resume.
  assert.equal(homeStage({ ...empty, draft: { started: true } }), 'before');
});
test('home stage: analysis done without routine → analyzed; routine wins over everything', () => {
  assert.equal(homeStage({ ...empty, hasSession: true, analysisDone: true, draft: { started: true } }), 'analyzed');
  assert.equal(homeStage({ ...empty, hasSession: true, analysisDone: true, routine: { progress: progress() } }), 'routine');
  assert.equal(homeStage({ ...empty, hasSession: true, analysisDone: true, routine: { progress: progress({ is_completed: true }) } }), 'completed');
});
test('analyzing phase: failed > running > preparing', () => {
  assert.equal(analyzingPhase({ draft: { started: true }, analysisStatus: 'FAILED' }), 'failed');
  assert.equal(analyzingPhase({ draft: { started: true }, analysisStatus: null }), 'running');
  assert.equal(analyzingPhase({ draft: null, analysisStatus: 'PENDING' }), 'running');
  assert.equal(analyzingPhase({ draft: { reference: {} }, analysisStatus: null }), 'preparing');
});
test('status line uses the real week and clamps it to 1..4', () => {
  assert.equal(homeStatusLine('routine', { progress: progress({ cycle_no: 2 }) }), '2주차 루틴 진행 중');
  assert.equal(homeStatusLine('routine', { progress: progress({ cycle_no: 9 }) }), '4주차 루틴 진행 중');
  assert.equal(homeStatusLine('routine', { progress: progress({ cycle_no: 0 }) }), '1주차 루틴 진행 중');
  assert.equal(homeStatusLine('analyzing', { phase: 'failed' }), '분석을 다시 확인해주세요');
  assert.equal(homeStatusLine('before', {}), '체형 분석부터 시작해요');
});
test('week strip: days before next_day_order are done, the next one is marked', () => {
  assert.deepEqual(weekStrip(progress({ next_day_order: 1 }), 3), ['next', 'todo', 'todo']);
  assert.deepEqual(weekStrip(progress({ next_day_order: 3 }), 3), ['done', 'done', 'next']);
  assert.deepEqual(weekStrip(progress({ is_completed: true, next_day_order: 3 }), 3), ['done', 'done', 'done']);
  // Out-of-range values stay inside the strip.
  assert.deepEqual(weekStrip(progress({ next_day_order: 9 }), 2), ['done', 'done']);
  assert.equal(weekStrip(progress(), 0).length, 1);
  assert.equal(weekStrip(progress(), 12).length, 7);
  assert.equal(weekDone(['done', 'next', 'todo']), 1);
});
test('day focus: title first, then distinct muscle groups, else null', () => {
  const ex = (muscle_group: string | null) => ({ muscle_group }) as never;
  assert.equal(dayFocus({ title: ' 가슴 · 삼두 ', exercises: [] }), '가슴 · 삼두');
  assert.equal(dayFocus({ title: null, exercises: [ex('하체'), ex('하체'), ex('코어'), ex(null), ex('등'), ex('어깨')] }), '하체 · 코어 · 등');
  assert.equal(dayFocus({ title: '', exercises: [ex(null)] }), null);
  assert.equal(dayFocus(null), null);
});

const record = (month: string, score: number | null, target = 't1', is_demo = false): ProgressRecord => ({
  record_id: month, target_session_id: target, analysis_session_id: month, measured_at: `${month}-15`, similarity_score: score,
  score_source: 'RULE', summary: null, is_demo, user_photo: null,
});
test('similarity summary: no records → empty, never a made-up score', () => {
  assert.deepEqual(similaritySummary([]), { score: null, delta: null, points: [], includesDemo: false });
});
test('similarity summary: latest score, delta and a normalized sparkline of the same goal line', () => {
  const s = similaritySummary([record('2026-11', 70, 't1', true), record('2026-09', 50, 't1', true), record('2026-10', 60, 't1', true), record('2026-12', 80)]);
  assert.equal(s.score, 80);
  assert.equal(s.delta, 30);
  assert.equal(s.includesDemo, true);
  assert.deepEqual(s.points.map(p => [Number(p.x.toFixed(2)), Number(p.y.toFixed(2))]), [[0, 0], [0.33, 0.33], [0.67, 0.67], [1, 1]]);
});
test('similarity summary: other goals and invalid scores are left out of the line', () => {
  const s = similaritySummary([record('2026-08', 10, 'old'), record('2026-09', 40), record('2026-10', null), record('2026-11', 40)]);
  assert.equal(s.score, 40);
  assert.equal(s.points.length, 2);
  assert.ok(s.points.every(p => p.y === 0.5), 'a flat line sits in the middle');
  const single = similaritySummary([record('2026-11', 55)]);
  assert.equal(single.score, 55);
  assert.equal(single.delta, null);
  assert.deepEqual(single.points, []);
});
