// Coach screen decisions ported from the web (FeedbackAttentionAreaScreen) plus the apply retry rule. Pure.
import type { RoutineRevision } from '../../shared/contracts';
import { findAppliedRevision, type PendingCoachApply } from './workflows.ts';

/** Text for a chat bubble. Raw tool-call JSON sometimes comes back as the answer: never show it. */
export function chatText(content: unknown): string | null {
  const text = typeof content === 'string' ? content.trim() : '';
  if (!text) return null;
  const looksLikeJson = (text.startsWith('{') && text.endsWith('}')) || (text.startsWith('[') && text.endsWith(']'));
  return looksLikeJson ? null : text;
}

/** tool_events as user-language badges. A contraindication is registered immediately, without [적용]. */
export function toolEventLabel(event: { name: string; args: Record<string, unknown> }): string {
  if (event.name === 'flag_contraindication') {
    const area = typeof event.args.area === 'string' ? event.args.area : typeof event.args.body_part === 'string' ? event.args.body_part : null;
    return area ? `${area} → 주의 부위 등록` : '주의 부위 등록';
  }
  if (event.name === 'replace_exercise') return '운동 교체';
  if (event.name === 'adjust_intensity') return '강도 조절';
  return event.name;
}

/** A request sent less than this long ago may still be processing: no re-send offer yet (R1). */
export const COACH_RESEND_AFTER_MS = 60_000;
/**
 * The server has no idempotent apply, so the client can only reduce the risk (R1):
 * - applied: a matching new revision exists
 * - stale: the routine changed meanwhile (a new conversation is needed; never re-send)
 * - wait: the first request was sent under 60s ago and may still be processing
 * - resend: no matching revision is visible *right now* on the same routine. This is not proof that the first
 *   request was never processed (it may still land); call this again right before sending.
 */
export function decideCoachRetry(pending: PendingCoachApply, revisions: RoutineRevision[], routine: { month_routine_id: string; version?: number }, now = Date.now()): 'applied' | 'stale' | 'wait' | 'resend' {
  if (findAppliedRevision(pending, revisions)) return 'applied';
  if (routine.month_routine_id !== pending.routineId || (pending.routineVersion !== undefined && routine.version !== undefined && routine.version !== pending.routineVersion)) return 'stale';
  if (pending.sentAt !== undefined && now - pending.sentAt < COACH_RESEND_AFTER_MS) return 'wait';
  return 'resend';
}
