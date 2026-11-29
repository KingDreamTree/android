import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ApiError } from './api-error.ts';
import { ANALYSIS_MAX_RERUNS, ANALYSIS_POLL_MS, ANALYSIS_SLOW_POLL_MS, POD_BUSY_NOTICE, POD_BUSY_RETRY_MS, runAnalysis, type AnalysisRunDeps } from './analysis-run.ts';
import type { AnalysisProgress, AnalysisResult } from '../../shared/contracts';

const progress = (completed: boolean, partTotal = 0, status = 'PROCESSING'): AnalysisProgress => ({ part: { done: partTotal, failed: 0, total: partTotal, status }, overall: { status: completed ? 'DONE' : status }, completed });
const done = { overall: { status: 'DONE' }, parts: [], excluded: [] } as unknown as AnalysisResult;
const empty = { overall: null, parts: [], excluded: [] } as unknown as AnalysisResult;

function harness(overrides: Partial<AnalysisRunDeps> & { progressSeq?: (AnalysisProgress | Error)[]; resultSeq?: (AnalysisResult | null | Error)[]; kickSeq?: (Error | null)[] }) {
  const log = { kicks: [] as boolean[], waits: [] as number[], phases: [] as number[], notices: [] as (string | null)[] };
  const progressSeq = [...(overrides.progressSeq ?? [])]; const resultSeq = [...(overrides.resultSeq ?? [])]; const kickSeq = [...(overrides.kickSeq ?? [])];
  let clock = 0;
  const next = <T,>(seq: T[], last: T) => seq.length ? seq.shift()! : last;
  const deps: AnalysisRunDeps = {
    quick: false,
    async kickOff(force) { log.kicks.push(force); const e = next(kickSeq, null); if (e) throw e; },
    async progress() { const v = next(progressSeq, progress(true, 9)); if (v instanceof Error) throw v; return v; },
    async result() { const v = next(resultSeq, done); if (v instanceof Error) throw v; return v; },
    async wait(ms) { log.waits.push(ms); clock += ms; },
    now: () => clock, aborted: () => false,
    onPhase: p => log.phases.push(p), onNotice: n => log.notices.push(n),
    ...overrides,
  };
  return { deps, log };
}

test('[5] read failures back off and keep polling instead of failing the analysis', async () => {
  const { deps, log } = harness({ resultSeq: [null, new Error('500'), new Error('offline'), done], progressSeq: [progress(false), new Error('offline'), new TypeError('net'), progress(false, 9), progress(true, 9)] });
  assert.equal(await runAnalysis(deps, 'resume'), done);
  assert.deepEqual(log.kicks, [false]);
  assert.ok(log.waits.includes(ANALYSIS_SLOW_POLL_MS), 'slower interval after a failed read');
});
test('[5] 409 (segmentation not ready) waits without counting as a failure; other kickoff errors retry', async () => {
  const { deps, log } = harness({ resultSeq: [null], progressSeq: [progress(true), progress(true, 9)], kickSeq: [new ApiError(409, 'PRECONDITION_NOT_MET', '세그 대기'), new ApiError(500, 'HTTP_ERROR', 'x'), null] });
  let checks = 0; deps.checkBlocked = async () => { checks++; };
  await runAnalysis(deps, 'resume');
  assert.deepEqual(log.kicks, [false, false, false]);
  assert.equal(checks, 1);
  assert.equal(log.waits[0], ANALYSIS_POLL_MS, '409 keeps the normal interval');
});
test('[5] a failed segmentation stops the 409 wait with a user-actionable error', async () => {
  const { deps } = harness({ resultSeq: [null], progressSeq: [progress(true)], kickSeq: [new ApiError(409, 'PRECONDITION_NOT_MET', '세그 대기')] });
  deps.checkBlocked = async () => { throw new Error('사진에서 비교할 부위를 찾지 못했어요.'); };
  await assert.rejects(runAnalysis(deps, 'resume'), /부위를 찾지 못했어요/);
});
test('[5] POD_BUSY shows the notice and retries after 15s; user-actionable errors stop', async () => {
  const { deps, log } = harness({ resultSeq: [null], progressSeq: [progress(true)], kickSeq: [new ApiError(503, 'POD_BUSY', 'busy'), null] });
  await runAnalysis(deps, 'resume');
  assert.deepEqual(log.notices, [POD_BUSY_NOTICE, null]);
  assert.equal(log.waits[0], POD_BUSY_RETRY_MS);
  const bad = harness({ resultSeq: [null], progressSeq: [progress(true)], kickSeq: [new ApiError(422, 'INSUFFICIENT_PARTS', '부위 부족')] });
  await assert.rejects(runAnalysis(bad.deps, 'resume'), (e: unknown) => e instanceof ApiError && e.code === 'INSUFFICIENT_PARTS');
});
test('[5] completed without a DONE overall re-runs with force, at most twice', async () => {
  const { deps, log } = harness({ resultSeq: [null, empty, empty, done] });
  assert.equal(await runAnalysis(deps, 'resume'), done);
  assert.deepEqual(log.kicks, [false, true, true]);
  assert.equal(ANALYSIS_MAX_RERUNS, 2);
});
test('[5] manual retry checks the server first: a finished result or a running job is not re-run', async () => {
  const finished = harness({ resultSeq: [done] });
  assert.equal(await runAnalysis(finished.deps, 'resume'), done);
  assert.deepEqual(finished.log.kicks, [], 'no force, no new job');
  const running = harness({ resultSeq: [null], progressSeq: [progress(false, 9), progress(true, 9)] });
  await runAnalysis(running.deps, 'resume');
  assert.deepEqual(running.log.kicks, [false], 'non-force start: the server reuses a running job');
  const forced = harness({ resultSeq: [done] });
  await runAnalysis(forced.deps, 'force');
  assert.deepEqual(forced.log.kicks, [true], 'explicit re-analysis still forces');
});
test('[4] phases advance with the real steps and never go backwards', async () => {
  const { deps, log } = harness({ resultSeq: [null, done], progressSeq: [progress(false, 0), progress(false, 0), new Error('offline'), progress(false, 9), progress(true, 9)] });
  await runAnalysis(deps, 'resume');
  assert.deepEqual(log.phases, [0, 1, 2, 3]);
  const quick = harness({ resultSeq: [null, done], progressSeq: [progress(false, 0), progress(true, 0)], quick: true });
  await runAnalysis(quick.deps, 'resume');
  assert.deepEqual(quick.log.phases, [0, 1, 2, 3], 'quick has no part step and moves on');
});
test('[5] POD part failure shows the job error; a lost pod job is re-uploaded once', async () => {
  const failed = progress(false, 9, 'FAILED');
  const { deps, log } = harness({ resultSeq: [null], progressSeq: [failed, progress(true, 9)] });
  let calls = 0; deps.partFailure = async () => (++calls === 1 ? 'restart' : new Error('사진에서 사람을 찾지 못했어요.'));
  await runAnalysis(deps, 'resume');
  assert.deepEqual(log.kicks, [false, true]);
  const again = harness({ resultSeq: [null], progressSeq: [failed] });
  again.deps.partFailure = async () => new Error('사진에서 사람을 찾지 못했어요.');
  await assert.rejects(runAnalysis(again.deps, 'resume'), /사람을 찾지 못했어요/);
});
test('[5] abort stops the loop', async () => {
  let aborted = false;
  const { deps } = harness({ resultSeq: [null], progressSeq: [progress(false)] });
  deps.progress = async () => { aborted = true; return progress(false); };
  deps.aborted = () => aborted;
  await assert.rejects(runAnalysis(deps, 'resume'), /취소/);
});

// ---- R5: retry classification and limits / R10: attempt jobs ----
import { NetworkError } from './api-error.ts';
import { MAX_TRANSIENT_RETRIES, RetryLaterError, classifyKickoff } from './analysis-run.ts';

test('[R5] classification: only network, busy and plain 5xx retry automatically', () => {
  assert.equal(classifyKickoff(new NetworkError('offline')), 'transient');
  assert.equal(classifyKickoff(new ApiError(500, 'HTTP_ERROR', 'x')), 'transient');
  assert.equal(classifyKickoff(new ApiError(503, 'POD_BUSY', 'x')), 'busy');
  assert.equal(classifyKickoff(new ApiError(503, 'SCREENING_UNAVAILABLE', 'x')), 'busy');
  assert.equal(classifyKickoff(new Error('사진 처리 서버 주소가 설정되지 않았어요.')), 'fatal', 'config error');
  assert.equal(classifyKickoff(new ApiError(503, 'POD_UNAVAILABLE', 'x'), true), 'fatal');
  assert.equal(classifyKickoff(new ApiError(429, 'TOO_MANY_REQUESTS', 'x')), 'fatal');
  assert.equal(classifyKickoff(new ApiError(422, 'UNSUITABLE_PHOTO', 'x')), 'fatal');
  assert.equal(classifyKickoff(new ApiError(409, 'PRECONDITION_NOT_MET', '세그 대기')), 'wait', 'storage: segmentation wait');
  assert.equal(classifyKickoff(new ApiError(409, 'PRECONDITION_NOT_MET', 'x'), true), 'fatal', 'POD: fatal like the web');
});
test('[R5] a config error or fatal POD code goes straight to the error screen', async () => {
  const config = harness({ resultSeq: [null], kickSeq: [new Error('사진 처리 서버 주소가 설정되지 않았어요.')] });
  await assert.rejects(runAnalysis(config.deps, 'resume'), /서버 주소/);
  assert.deepEqual(config.log.kicks, [false], 'no automatic retry');
  const pod = harness({ resultSeq: [null], kickSeq: [new ApiError(503, 'POD_UNAVAILABLE', '사진 처리 서버에 연결할 수 없어요.')], pod: true });
  await assert.rejects(runAnalysis(pod.deps, 'resume'), (e: unknown) => e instanceof ApiError && e.code === 'POD_UNAVAILABLE');
  assert.equal(pod.log.kicks.length, 1);
});
test('[R5] 429 is shown as an error that carries retry_after', async () => {
  const { deps, log } = harness({ resultSeq: [null], kickSeq: [new ApiError(429, 'TOO_MANY_REQUESTS', 'x', { retry_after_sec: 40 })] });
  await assert.rejects(runAnalysis(deps, 'resume'), (e: unknown) => e instanceof RetryLaterError && e.retryAfterMs === 40_000 && /40초/.test(e.message));
  assert.equal(log.kicks.length, 1);
});
test('[R5] automatic retries stop after the limit and surface the error', async () => {
  const kicks = harness({ resultSeq: [null], kickSeq: Array.from({ length: MAX_TRANSIENT_RETRIES + 5 }, () => new NetworkError('offline')) });
  await assert.rejects(runAnalysis(kicks.deps, 'resume'), (e: unknown) => e instanceof NetworkError);
  assert.equal(kicks.log.kicks.length, MAX_TRANSIENT_RETRIES + 1);
  const reads = harness({ resultSeq: [null], progressSeq: Array.from({ length: MAX_TRANSIENT_RETRIES + 5 }, () => new ApiError(502, 'HTTP_ERROR', 'gateway')) });
  await assert.rejects(runAnalysis(reads.deps, 'resume'), (e: unknown) => e instanceof ApiError && e.status === 502);
});
test("[R10] an earlier attempt's DONE is not adopted before this attempt's jobs settle", async () => {
  const order: string[] = []; let partPolls = 0;
  const { deps } = harness({});
  deps.kickOff = async () => { order.push('kick'); return { partJobId: 'part-B', overallJobId: null }; };
  deps.job = async id => {
    order.push(`job:${id}`);
    if (id === 'part-B') return ++partPolls < 3 ? { status: 'PROCESSING' } : { status: 'DONE', result: { overall_job_id: 'overall-B' } };
    return { status: 'DONE' };
  };
  // Aggregate and result already say DONE (attempt A) from the start.
  deps.progress = async () => { order.push('progress'); return progress(true, 9); };
  const firstResult = deps.result; let resultReads = 0;
  deps.result = async () => { resultReads++; if (resultReads === 1) return null; order.push('result'); return firstResult(); };
  await runAnalysis(deps, 'resume');
  assert.deepEqual(order, ['kick', 'job:part-B', 'job:part-B', 'job:part-B', 'job:overall-B', 'progress', 'result']);
});
