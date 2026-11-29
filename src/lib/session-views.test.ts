import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ApiError } from './api-error.ts';
import { loadSessionViews } from './session-views.ts';

test('[6] a failing today request does not hide a finished analysis or routine', async () => {
  const views = await loadSessionViews({ analysis: async () => ({ overall: { status: 'DONE' } }), routine: async () => ({ id: 'r' }), today: async () => { throw new ApiError(500, 'HTTP_ERROR', '오늘 루틴 오류'); } });
  assert.deepEqual(views.analysis, { ok: true, value: { overall: { status: 'DONE' } } });
  assert.deepEqual(views.routine, { ok: true, value: { id: 'r' } });
  assert.equal(views.today.ok, false);
  assert.equal((views.error as Error).message, '오늘 루틴 오류');
});
test('[6] 404 means "none yet" and is not an error', async () => {
  const notFound = async () => { throw new ApiError(404, 'NOT_FOUND', '없음'); };
  const views = await loadSessionViews({ analysis: notFound, routine: notFound, today: notFound });
  assert.deepEqual([views.analysis, views.routine, views.today], [{ ok: true, value: null }, { ok: true, value: null }, { ok: true, value: null }]);
  assert.equal(views.error, null);
});
test('[R7] today 404 is "no routine" (empty state), 500 and network errors stay errors', async () => {
  const { loadView } = await import('./session-views.ts');
  assert.deepEqual(await loadView(async () => { throw new ApiError(404, 'NO_ACTIVE_ROUTINE', '루틴 없음'); }), { ok: true, value: null });
  assert.equal((await loadView(async () => { throw new ApiError(500, 'HTTP_ERROR', 'x'); })).ok, false);
  assert.equal((await loadView(async () => { throw new TypeError('offline'); })).ok, false);
});
test('[R3] a finished analysis is applied while today is still pending', async () => {
  const { loadSessionViews } = await import('./session-views.ts');
  const applied: string[] = [];
  let releaseToday!: (value: string) => void;
  const pending = loadSessionViews({ analysis: async () => 'analysis', routine: async () => 'routine', today: () => new Promise<string>(resolve => { releaseToday = resolve; }) },
    { analysis: v => applied.push(`analysis:${v}`), routine: v => applied.push(`routine:${v}`), today: v => applied.push(`today:${v}`) });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(applied, ['analysis:analysis', 'routine:routine'], 'today has not answered yet');
  releaseToday('today');
  const views = await pending;
  assert.deepEqual(applied, ['analysis:analysis', 'routine:routine', 'today:today']);
  assert.equal(views.error, null);
});
