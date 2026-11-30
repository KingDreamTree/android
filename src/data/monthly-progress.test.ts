import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getProgressHistory, getProgressRecord } from './monthly-progress.ts';

test('APK history and every detail load without API calls and share one target photo', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', () => { throw new Error('History must be local'); });
  const history = await getProgressHistory();
  assert.deepEqual(history.items.map(row => row.measured_at), ['2026-09-01', '2026-10-01', '2026-11-01']);
  assert.deepEqual(history.items.map(row => row.similarity_score), [45, 55, 55]);
  const details = await Promise.all(history.items.map(row => getProgressRecord(row.record_id)));
  assert.equal(new Set(details.map(row => row.reference_photo?.photo_id)).size, 1);
  assert.equal(new Set(details.map(row => row.user_photo?.photo_id)).size, 3);
  assert.equal(new Set(details.map(row => row.analysis.overall?.summary)).size, 3);
  for (const detail of details) {
    assert.equal(detail.target_session_id, history.target_session_id);
    assert.equal(detail.analysis.overall?.similarity_score, detail.similarity_score);
    assert.equal(detail.analysis.overall?.summary, detail.summary);
    assert.ok(detail.is_demo);
    assert.equal(detail.score_source, 'RULE');
    assert.equal(detail.user_photo?.signed_url, null);
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test('changing a returned record cannot modify the next read or another month', async () => {
  const history = await getProgressHistory();
  history.items[0].similarity_score = 0;
  const detail = await getProgressRecord('2026-09');
  detail.analysis.overall!.summary = 'changed';
  detail.reference_photo!.photo_id = 'changed';
  assert.equal((await getProgressHistory()).items[0].similarity_score, 45);
  assert.notEqual((await getProgressRecord('2026-09')).analysis.overall!.summary, 'changed');
  assert.notEqual((await getProgressRecord('2026-10')).reference_photo!.photo_id, 'changed');
});

test('unknown and cancelled records fail rather than showing a different month', async () => {
  await assert.rejects(getProgressRecord('2026-12'), /기록을 찾을 수 없어요/);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(getProgressHistory(controller.signal), /취소/);
  await assert.rejects(getProgressRecord('2026-09', controller.signal), /취소/);
});

test('bundled months are real server measurements (RULE) with their rationale, only the photos are demo', async () => {
  const sep = await getProgressRecord('2026-09'); const nov = await getProgressRecord('2026-11');
  assert.equal(sep.similarity_score, 45); assert.equal(nov.similarity_score, 55);
  assert.match(sep.analysis.overall!.score_rationale!, /등급당 25점.* — 보통 4 · 큰 격차 1$/);
  assert.match(nov.analysis.overall!.score_rationale!, /근소 2 · 보통 2 · 큰 격차 1$/);
  assert.match(sep.summary!, /^현재 체형은 상체의 두께가 두드러집니다\./);
  assert.match(nov.summary!, /허리 라인이 덜 뚜렷합니다/);
});
