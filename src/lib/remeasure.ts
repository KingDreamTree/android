// Photo re-upload policy (team split 2026-11-24, coordinator decisions). Pure: tested in Node.
// - Replace photos in the same session: only before a routine exists (the routine was built from that analysis).
//   The server's re-upload discards the old photo, derived files, jobs and diagnoses; routines are untouched.
// - New measurement = new session (history keeps the archived one): archive → POST /sessions.
import { ApiError } from './api-error.ts';

export type MeasureState = {
  hasSession: boolean;
  hasRoutine: boolean;
  analysisDone: boolean;
  analysisFailed: boolean;
  photosUploaded: boolean;
};
export type MeasureOptions = { replacePhotos: boolean; newMeasurement: boolean };

/**
 * Which entry points to show.
 * - replacePhotos: same session, before any routine, once photos were uploaded (done, failed or rejected analysis)
 * - newMeasurement: a session with an analysis or a routine exists (after a routine it is the only option)
 */
export function measureOptions(state: MeasureState): MeasureOptions {
  const replacePhotos = state.hasSession && !state.hasRoutine && (state.analysisDone || state.analysisFailed || state.photosUploaded);
  const newMeasurement = state.hasSession && (state.analysisDone || state.hasRoutine);
  return { replacePhotos, newMeasurement };
}

export type SessionLike = { session_id: string };
/**
 * archive (current) → POST /sessions, safe to retry:
 * - archive is idempotent, so a retry may archive again;
 * - an ACTIVE session other than the one being replaced means an earlier attempt already created it: reuse it;
 * - 409 ACTIVE_SESSION_EXISTS continues with detail.session_id.
 */
export async function startNewSession<S extends SessionLike>(deps: {
  fromSessionId: string | null;
  active(): Promise<S | null>;
  archive(sessionId: string): Promise<unknown>;
  create(): Promise<S>;
}): Promise<{ session: S; resumed: boolean }> {
  const active = await deps.active();
  if (active && deps.fromSessionId && active.session_id !== deps.fromSessionId) return { session: active, resumed: true };
  if (active) await deps.archive(active.session_id);
  try { return { session: await deps.create(), resumed: false }; }
  catch (error) {
    const existing = error instanceof ApiError && error.status === 409 ? (error.detail as { session_id?: unknown } | null)?.session_id : undefined;
    if (typeof existing !== 'string') throw error;
    const current = await deps.active();
    if (current?.session_id !== existing) throw error;
    return { session: current, resumed: true };
  }
}

export type ReferenceResult<P> = { source: 'server' | 'local'; photo: P } | { source: 'pick' };
/**
 * Reuse the previous session's reference ("같은 목표로 다시 측정").
 * storage pipeline: the server photo first (fresh signed URL); otherwise / pod: the device original;
 * nothing usable: the user picks the reference again.
 */
export async function resolveReference<P>(deps: {
  pipeline: 'storage' | 'pod';
  fromServer(): Promise<P | null>;
  local?: P | null;
  localExists(photo: P): Promise<boolean>;
}): Promise<ReferenceResult<P>> {
  if (deps.pipeline === 'storage') {
    const photo = await deps.fromServer().catch(() => null);
    if (photo) return { source: 'server', photo };
  }
  if (deps.local && await deps.localExists(deps.local).catch(() => false)) return { source: 'local', photo: deps.local };
  return { source: 'pick' };
}

export type PhotoKindKey = 'reference' | 'user';
/**
 * Photos to POST: the ones chosen again (`changed`) plus any the server does not have yet.
 * Re-posting an unchanged photo would make the server discard and re-process it for nothing.
 */
export function uploadKinds(changed: PhotoKindKey[] | undefined, server: { reference?: boolean; user?: boolean }): PhotoKindKey[] {
  return (['reference', 'user'] as const).filter(kind => changed?.includes(kind) || !server[kind]);
}

/** Draft fields reset when photos of the same session are replaced (the server drops the old diagnoses). */
export const REPLACE_DRAFT_RESET = { uploaded: false, started: false, modeUnknown: false } as const;
