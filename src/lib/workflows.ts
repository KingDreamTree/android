import { ApiError, type createApi } from './api-client.ts';
import type { ActiveSession, AnalysisProgress, CoachChatMessage, RoutineRevision } from '../../shared/contracts.ts';
import type { Draft } from '../state/AppState';
import { pendingRoutineId, type PendingCompletion } from './completion.ts';

type Api = ReturnType<typeof createApi>;
export async function loadRoutineVersions(api: Api, sessionId: string, localDemo: boolean, signal?: AbortSignal) {
  try { return await api.versions(sessionId, signal); }
  catch (error) {
    // The demo has POST /routines but no GET on that path, hence FastAPI returns 405.
    if (localDemo && error instanceof ApiError && [404, 405].includes(error.status)) return [];
    throw error;
  }
}
export function analysisFinished(progress: AnalysisProgress) {
  if (progress.overall.status === 'DONE') return true;
  if (progress.part.status === 'FAILED' || progress.overall.status === 'FAILED') throw new Error('분석을 마치지 못했어요. 사진을 확인한 후 다시 시도해주세요.');
  return false;
}

export async function restoreDraft(api: Api, active: ActiveSession, saved: Draft | null): Promise<Draft> {
  if (saved?.sessionId === active.session_id) return saved;
  const id = active.session_id;
  const [jobs, inbodies] = await Promise.all([api.jobs(id), api.inbodies(id)]);
  const mode = await restoreMode(api, jobs.items);
  const uploaded = Boolean(active.steps.reference_photo?.uploaded && active.steps.user_photo?.uploaded);
  return { sessionId: id, mode: mode ?? 'full', ...(mode == null && uploaded ? { modeUnknown: true } : {}),
    uploaded,
    started: jobs.items.some(j => ['VLM_PART', 'VLM_OVERALL'].includes(j.kind)) || Boolean(active.steps.analysis?.overall_status),
    inbodyId: inbodies[0]?.inbody_id, inbodyUploaded: inbodies.length > 0 };
}

/**
 * Analysis mode without a local draft: the latest analysis job's payload (VLM_PART or VLM_OVERALL) decides.
 * Nothing in the contract tells it otherwise (GET photos has no capture_source), so it stays unknown (null)
 * and the user is asked to restart instead of guessing "full".
 */
async function restoreMode(api: Api, jobs: { job_id: string; kind: string }[]): Promise<'quick' | 'full' | null> {
  const latest = [...jobs].reverse().find(j => j.kind === 'VLM_PART' || j.kind === 'VLM_OVERALL');
  if (!latest) return null;
  const job = await api.job(latest.job_id).catch(() => null);
  const mode = job?.payload?.mode;
  return mode === 'quick' || mode === 'full' ? mode : null;
}

type ApiClient = ReturnType<typeof createApi>;
// Check server state first. The routine version is compared locally only (it is not part of the request).
export async function completionState(api: ApiClient, pending: PendingCompletion) {
  const [today, logs] = await Promise.all([api.today(pending.sessionId), api.logs(pending.sessionId)]);
  if (pending.logIds && logs.some(log => !pending.logIds!.includes(log.workout_log_id))) return 'recorded' as const;
  const body = pending.body;
  if (today.month_routine_id !== pendingRoutineId(pending) || today.progress.is_completed || today.cycle_no !== body.cycle_no || today.day.day_order !== body.day_order) return 'changed' as const;
  return 'retry' as const;
}
export function isDefinitiveRejection(error: unknown) {
  return error instanceof ApiError && error.status >= 400 && error.status < 500 && ![408, 429].includes(error.status);
}
export type PendingCoachApply = { sessionId: string; routineId: string; routineVersion?: number; revisionIds: string[]; summary: string; messages: CoachChatMessage[]; /** when the apply POST was sent (ms) */ sentAt?: number };
export function findAppliedRevision(pending: PendingCoachApply, revisions: RoutineRevision[]) {
  return revisions.find(r => !pending.revisionIds.includes(r.routine_revision_id) && r.interpretation === pending.summary);
}
