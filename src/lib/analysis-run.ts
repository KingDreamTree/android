// Analysis run loop, ported from the web runAnalysis (kingdreamtree-fe App.tsx). Pure: tested in Node.
// - Read failures (progress/result) are not analysis failures: retry with a slower interval, never give up.
// - 409 from POST /analysis means "segmentation not ready yet": wait, it is not an error.
// - 503 POD_BUSY / SCREENING_UNAVAILABLE: tell the user and retry after 15s.
// - completed but no DONE overall: quietly re-run with force up to 2 times.
// - Phases only move forward.
import { ApiError, NetworkError } from './api-error.ts';
import type { AnalysisProgress, AnalysisResult } from '../../shared/contracts';

export const ANALYSIS_POLL_MS = 750;
export const ANALYSIS_SLOW_POLL_MS = 2500;
export const ANALYSIS_SLOW_AFTER_MS = 30_000;
export const POD_BUSY_RETRY_MS = 15_000;
export const ANALYSIS_MAX_RERUNS = 2;
export const POD_BUSY_NOTICE = '지금 분석 요청이 많아요. 잠시 후 다시 시도할게요.';
/** Consecutive automatic retries (network / 5xx) before the error screen with its retry buttons. */
export const MAX_TRANSIENT_RETRIES = 12;
/** Jobs of this attempt (POST /analysis part/overall ids, or the POD upload jobs). */
export type AttemptJobs = { partJobId?: string | null; overallJobId?: string | null };

export type AnalysisRunDeps = {
  quick: boolean;
  /** Start (or re-start with force) the analysis: POST /analysis, or the POD upload. Returns this attempt's jobs. */
  kickOff(force: boolean): Promise<AttemptJobs | void>;
  /** Job status of this attempt (R10): aggregate progress/result are trusted only after these jobs settled. */
  job?(id: string): Promise<{ status: string; result?: Record<string, unknown> | null }>;
  /** POD pipeline: the web treats more codes as fatal and 409 is not a segmentation wait. */
  pod?: boolean;
  progress(): Promise<AnalysisProgress>;
  /** GET /analysis; null when there is none yet (404). */
  result(): Promise<AnalysisResult | null>;
  /** Optional: throws a user-actionable error when a 409 wait can never finish (e.g. segmentation FAILED). */
  checkBlocked?(): Promise<void>;
  /**
   * Optional (POD pipeline): progress reports part FAILED. Return the error to show (user must retake),
   * or 'restart' when the pod lost the job and one silent re-upload is worth trying.
   */
  partFailure?(): Promise<Error | 'restart'>;
  wait(ms: number): Promise<void>;
  now(): number;
  aborted(): boolean;
  onPhase(phase: 0 | 1 | 2 | 3): void;
  onNotice(text: string | null): void;
};

export const isRenderable = (analysis: AnalysisResult | null | undefined): analysis is AnalysisResult => analysis?.overall != null && analysis.overall.status === 'DONE';

export class AbortedRun extends Error { constructor() { super('작업이 취소됐어요.'); } }
const BUSY_CODES = ['POD_BUSY', 'SCREENING_UNAVAILABLE'];
/** POD codes the web sends back to the user instead of retrying (App.tsx kickOff). */
const FATAL_POD_CODES = ['POD_UNAVAILABLE', 'UNSUITABLE_PHOTO', 'PRECONDITION_NOT_MET', 'PHOTOS_UNAVAILABLE'];
export type KickoffFailure = 'busy' | 'wait' | 'transient' | 'fatal';
/**
 * Which kickoff errors are retried automatically (R5): network errors, POD_BUSY / SCREENING_UNAVAILABLE and
 * plain 5xx. Config errors (plain Error), fatal POD codes, 4xx and 429 go back to the error screen.
 * 409 is the segmentation wait on the storage pipeline only.
 */
export function classifyKickoff(error: unknown, pod = false): KickoffFailure {
  if (error instanceof NetworkError) return 'transient';
  if (!(error instanceof ApiError)) return 'fatal';
  if (error.status === 503 && BUSY_CODES.includes(error.code)) return 'busy';
  if (FATAL_POD_CODES.includes(error.code) && (pod || error.code !== 'PRECONDITION_NOT_MET')) return 'fatal';
  if (error.status === 409 && !pod) return 'wait';
  if (error.status >= 500) return 'transient';
  return 'fatal';
}
/** 429: respect retry_after_sec but tell the user (no silent retry). */
export class RetryLaterError extends Error {
  retryAfterMs: number;
  constructor(seconds: number) { super(`요청이 많아요. ${seconds}초 후 다시 시도해주세요.`); this.retryAfterMs = seconds * 1000; }
}
const asUserError = (error: unknown) => {
  if (error instanceof ApiError && error.status === 429) {
    const after = Number((error.detail as { retry_after_sec?: unknown } | undefined)?.retry_after_sec);
    return new RetryLaterError(Number.isFinite(after) && after > 0 ? Math.ceil(after) : 30);
  }
  return error;
};

/**
 * Runs or resumes an analysis until a renderable result is in hand.
 * `mode`: 'resume' first checks the server (a finished result or a running job is reused, no force),
 * 'force' re-runs on purpose (a fresh analysis of the same photos).
 */
export async function runAnalysis(deps: AnalysisRunDeps, mode: 'resume' | 'force'): Promise<AnalysisResult> {
  const startedAt = deps.now();
  let failures = 0; let phase = 0;
  const advance = (next: 0 | 1 | 2 | 3) => { if (next > phase) { phase = next; deps.onPhase(next); } };
  const alive = () => { if (deps.aborted()) throw new AbortedRun(); };
  const tick = async () => {
    const slow = deps.now() - startedAt > ANALYSIS_SLOW_AFTER_MS || failures > 0;
    await deps.wait(slow ? ANALYSIS_SLOW_POLL_MS : ANALYSIS_POLL_MS); alive();
  };
  /** Read failures are retried with backoff, up to MAX_TRANSIENT_RETRIES in a row; then the error screen. */
  const read = async <T,>(fn: () => Promise<T>): Promise<T> => {
    for (;;) {
      alive();
      try { const value = await fn(); failures = 0; return value; }
      catch (error) {
        if (error instanceof AbortedRun) throw error;
        if (++failures > MAX_TRANSIENT_RETRIES) throw asUserError(error);
        await tick();
      }
    }
  };
  let attempt: AttemptJobs = {};
  const kickOff = async (force: boolean) => {
    for (;;) {
      alive();
      try { attempt = (await deps.kickOff(force)) || {}; deps.onNotice(null); failures = 0; return; }
      catch (error) {
        const kind = classifyKickoff(error, deps.pod);
        if (kind === 'fatal') throw asUserError(error);
        if (kind === 'busy') { deps.onNotice(POD_BUSY_NOTICE); await deps.wait(POD_BUSY_RETRY_MS); alive(); continue; }
        if (kind === 'wait') await deps.checkBlocked?.();
        else if (++failures > MAX_TRANSIENT_RETRIES) throw error;
        await tick();
      }
    }
  };
  /** R10: wait for this attempt's own jobs so an earlier attempt's DONE aggregate/result is not adopted. */
  const settleAttempt = async () => {
    if (!deps.job) return;
    const pending = [attempt.partJobId, attempt.overallJobId].filter((id): id is string => Boolean(id));
    const seen = new Set<string>();
    while (pending.length) {
      const id = pending.shift()!; if (seen.has(id)) continue; seen.add(id);
      for (;;) {
        const job = await read(() => deps.job!(id));
        if (job.status === 'DONE' || job.status === 'FAILED') {
          if (id === attempt.partJobId) advance(2);
          const next = job.result?.overall_job_id;
          if (typeof next === 'string') pending.push(next);
          break;
        }
        await tick();
      }
    }
  };

  deps.onPhase(0);
  // Resume never forces: a finished result is used as is, and a non-force start reuses a running job
  // (POST /analysis guards; the POD kickOff checks running jobs). No needless re-run / AI cost.
  if (mode === 'resume') {
    const existing = await deps.result().catch(() => null);
    if (isRenderable(existing)) { advance(3); return existing; }
  }
  await kickOff(mode === 'force');
  advance(1);

  let reruns = 0; let restarts = 0;
  for (;;) {
    await settleAttempt();
    for (;;) {
      const progress = await read(deps.progress);
      if (progress.part.status === 'FAILED' && deps.partFailure) {
        const failure = await deps.partFailure();
        if (failure === 'restart' && restarts < 1) { restarts++; await kickOff(true); await settleAttempt(); continue; }
        throw failure === 'restart' ? new Error('부위 분석에 실패했어요. 다른 사진으로 다시 시도해주세요.') : failure;
      }
      if (deps.quick || progress.part.total > 0) advance(2);
      if (progress.completed) break;
      await tick();
    }
    advance(3);
    const analysis = await read(deps.result);
    if (isRenderable(analysis)) return analysis;
    if (reruns < ANALYSIS_MAX_RERUNS) { reruns++; await kickOff(true); } // settled at the top of the loop
    else await tick();
  }
}
