import type { Completion } from './api';
export type PendingCompletion = { sessionId: string; body: Completion; logIds?: string[] };
// Keep the original routine version even if a coach edit or refresh advances it.
export function completionFor(sessionId: string, current: Completion, pending: PendingCompletion | null): PendingCompletion {
  return pending?.sessionId === sessionId ? pending : { sessionId, body: current };
}
