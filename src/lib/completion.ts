import type { Completion } from './api';
/**
 * A completion awaiting confirmation. `routineId` is the routine version it was meant for: kept locally for the
 * duplicate guard (current Day re-check), never sent. Older saved entries had it inside `body`.
 */
export type PendingCompletion = { sessionId: string; routineId?: string; body: Completion & { month_routine_id?: string }; logIds?: string[] };
export const pendingRoutineId = (pending: PendingCompletion) => pending.routineId ?? pending.body.month_routine_id;
// Keep the original routine version even if a coach edit or refresh advances it.
export function completionFor(sessionId: string, routineId: string, current: Completion, pending: PendingCompletion | null): PendingCompletion {
  return pending?.sessionId === sessionId ? pending : { sessionId, routineId, body: current };
}
