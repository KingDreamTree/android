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
