import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ProgressPhotoUnavailableError, createCompletedProgress, progressFailureNotice, type CompletedProgressDeps, type CompletedProgressInput } from './completed-progress.ts';
import { getProgressRecord } from '../data/monthly-progress.ts';
import { progressStats, sameProgressGoal } from './progress-history.ts';

async function input(userId = 'account-a', sessionId = 'live-session'): Promise<CompletedProgressInput> {
  const analysis = (await getProgressRecord('2026-11')).analysis;
  analysis.overall = { ...analysis.overall!, similarity_score: 81, score_source: 'RULE', summary: '백엔드가 반환한 총평',
    exercise_strategy: { mode: 'MAINTAIN', mode_basis: null, mode_reason: null, focus: ['서버 추천'], next_cycle: null } };
  return { userId, sessionId, referenceUri: 'file:///draft/reference.jpg', userUri: 'file:///draft/user.jpg', analysis };
}
function memory() {
  const rows = new Map<string, unknown>(); const files = new Set<string>(); let copies = 0; let failWrite = false;
  const deps: CompletedProgressDeps = {
    read: async id => rows.has(id) ? JSON.parse(JSON.stringify(rows.get(id))) : null,
    write: async (id, value) => { if (failWrite) throw new Error('disk full'); rows.set(id, JSON.parse(JSON.stringify(value))); },
    remove: async id => { rows.delete(id); },
    copyPhoto: async (_, id, key) => { copies++; const uri = `file:///progress/${id}/${key}.jpg`; files.add(uri); return uri; },
    removePhoto: async uri => { files.delete(uri); },
  };
  return { deps, rows, files, copies: () => copies, failWrite: () => { failWrite = true; } };
}

test('DONE backend result becomes December; exact score, total and strategy survive a new store instance', async () => {
  const disk = memory(); const capture = await input(); const store = createCompletedProgress(disk.deps);
  await store.save(capture);
  capture.analysis.overall!.summary = 'caller mutation';
  const restored = createCompletedProgress(disk.deps);
  const history = await restored.history('account-a');
  assert.deepEqual(history.items.map(row => row.similarity_score), [45, 55, 55, 81]);
  assert.equal(history.items.at(-1)?.measured_at, '2026-12-01');
  const detail = await restored.detail('account-a', '2026-12');
  assert.equal(detail.analysis.overall!.summary, '백엔드가 반환한 총평');
  assert.deepEqual(detail.analysis.overall!.exercise_strategy!.focus, ['서버 추천']);
  assert.equal(detail.score_source, 'RULE'); assert.equal(detail.is_demo, false);
  assert.equal(detail.analysis_session_id, 'live-session');
  assert.ok(detail.user_photo!.signed_url!.startsWith('file:///progress/'));
  assert.notEqual(detail.user_photo!.signed_url, capture.userUri);
  assert.ok(disk.files.has(detail.reference_photo!.signed_url!));
});

test('repeated completion is idempotent and a fresh analysis replaces only December', async () => {
  const disk = memory(); const store = createCompletedProgress(disk.deps); const capture = await input();
  assert.equal(await store.save(capture), true); assert.equal(await store.save(capture), false);
  assert.equal(disk.copies(), 2);
  const next = await input('account-a', 'new-session'); next.analysis.overall!.similarity_score = 86;
  await store.save(next);
  assert.equal((await store.history('account-a')).items.length, 4);
  assert.deepEqual((await store.history('account-a')).items.map(row => row.similarity_score), [45, 55, 55, 86]);
  assert.equal(disk.files.size, 2);
  assert.equal((await store.detail('account-a', '2026-12')).analysis_session_id, 'new-session');
});

test('incomplete results and missing photographs never create a December record', async () => {
  const disk = memory(); const store = createCompletedProgress(disk.deps); const capture = await input();
  capture.analysis.overall!.status = 'PENDING';
  await assert.rejects(store.save(capture));
  capture.analysis.overall!.status = 'DONE'; capture.userUri = '';
  await assert.rejects(store.save(capture));
  assert.equal((await store.history('account-a')).items.length, 3); assert.equal(disk.copies(), 0);
});

test('failed photo copy removes staged files and leaves the previous month intact', async () => {
  const disk = memory(); const store = createCompletedProgress(disk.deps); await store.save(await input());
  const previous = await store.detail('account-a', '2026-12'); const oldCopy = disk.deps.copyPhoto;
  disk.deps.copyPhoto = async (uri, owner, key) => {
    if (key.endsWith('-user')) throw new Error('copy failed');
    return oldCopy(uri, owner, key);
  };
  await assert.rejects(store.save(await input('account-a', 'next-session')), /copy failed/);
  assert.deepEqual(await store.detail('account-a', '2026-12'), previous); assert.equal(disk.files.size, 2);
});

test('metadata failure preserves previous record and cleans only new copies', async () => {
  const disk = memory(); const store = createCompletedProgress(disk.deps); await store.save(await input());
  const previous = await store.detail('account-a', '2026-12'); disk.failWrite();
  await assert.rejects(store.save(await input('account-a', 'next-session')), /disk full/);
  assert.deepEqual(await store.detail('account-a', '2026-12'), previous); assert.equal(disk.files.size, 2);
});

test('account isolation and logout cleanup never change another account or the bundled history', async () => {
  const disk = memory(); const store = createCompletedProgress(disk.deps); await store.save(await input());
  assert.equal((await store.history('account-b')).items.length, 3);
  await assert.rejects(store.detail('account-b', '2026-12'));
  await assert.rejects(store.detail(null, '2026-12'));
  await store.save(await input('account-b', 'b-session'));
  await store.clear('account-a');
  assert.equal((await store.history('account-a')).items.length, 3);
  assert.equal((await store.history('account-b')).items.length, 4); assert.equal(disk.files.size, 2);
});

test('logout while copying cancels the pending save and removes its photo copies', async () => {
  const disk = memory(); const oldCopy = disk.deps.copyPhoto;
  let release!: () => void; let started!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const began = new Promise<void>(resolve => { started = resolve; });
  disk.deps.copyPhoto = async (uri, owner, key) => { started(); await gate; return oldCopy(uri, owner, key); };
  const store = createCompletedProgress(disk.deps); const pending = store.save(await input());
  await began; const clearing = store.clear('account-a'); release();
  await assert.rejects(pending, /계정이 변경/); await clearing;
  assert.equal((await store.history('account-a')).items.length, 3); assert.equal(disk.files.size, 0);
});

test('live December joins the bundled months as one goal series, so line and delta connect', async () => {
  const disk = memory(); const store = createCompletedProgress(disk.deps);
  await store.save(await input());
  const { items } = await store.history('account-a');
  const [nov, dec] = items.slice(-2);
  assert.equal(nov.is_demo, true); assert.equal(dec.is_demo, false);
  assert.equal(sameProgressGoal(nov, dec), true);
  assert.equal(progressStats(items).delta, 81 - 45);
});

test('a draft restored from the server (no local photos) saves December from the server photos', async () => {
  const disk = memory(); const store = createCompletedProgress(disk.deps);
  const fetched: string[] = []; const copiedFrom: string[] = [];
  const deps = { ...disk.deps, copyPhoto: async (uri: string, id: string, key: string) => { copiedFrom.push(uri); return disk.deps.copyPhoto(uri, id, key); } };
  const capture = { ...(await input()), referenceUri: '', userUri: '', fetchPhoto: async (kind: 'reference' | 'user') => { fetched.push(kind); return `file:///cache/server-${kind}.jpg`; } };
  const withServer = createCompletedProgress(deps);
  assert.equal(await withServer.save(capture), true);
  assert.deepEqual(fetched, ['reference', 'user']);
  assert.deepEqual(copiedFrom, ['file:///cache/server-reference.jpg', 'file:///cache/server-user.jpg']);
  assert.deepEqual((await store.history('account-a')).items.map(row => row.similarity_score), [45, 55, 55, 81]);
  // The next launch recognises the same analysis before downloading anything.
  assert.equal(await withServer.save(capture), false);
  assert.deepEqual(fetched, ['reference', 'user']);
});

test('one missing local photo is filled from the server; the existing local one is used as is', async () => {
  const disk = memory(); const fetched: string[] = [];
  const store = createCompletedProgress(disk.deps);
  const capture = { ...(await input()), referenceUri: '', fetchPhoto: async (kind: 'reference' | 'user') => { fetched.push(kind); return `file:///cache/server-${kind}.jpg`; } };
  assert.equal(await store.save(capture), true);
  assert.deepEqual(fetched, ['reference']);
});

test('no photo on the device or the server: nothing is saved, no partial copies, a typed error', async () => {
  const disk = memory(); const store = createCompletedProgress(disk.deps);
  const capture = { ...(await input()), referenceUri: '', userUri: '', fetchPhoto: async () => null };
  await assert.rejects(store.save(capture), ProgressPhotoUnavailableError);
  assert.equal(disk.files.size, 0);
  assert.deepEqual((await store.history('account-a')).items.map(row => row.similarity_score), [45, 55, 55]);
});

test('a background (auto) save failure shows no notice; the user flow keeps the retryable notice', () => {
  const describe = (error: unknown) => (error as Error).message;
  assert.equal(progressFailureNotice(new ProgressPhotoUnavailableError(), 'auto', describe), null);
  assert.equal(progressFailureNotice(new Error('disk full'), 'auto', describe), null);
  const notice = progressFailureNotice(new Error('disk full'), 'user', describe);
  assert.ok(notice?.startsWith('분석은 완료됐지만 변화 기록을 저장하지 못했어요.') && notice.endsWith('disk full'));
});
