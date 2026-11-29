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

/**
 * The server has no idempotent apply. After an unconfirmed apply, the same messages may be re-sent only when
 * the revision list (read successfully) shows no matching revision and the routine is still the same version.
 * - applied: a matching new revision exists
 * - stale: the routine changed meanwhile (a new conversation is needed; never re-send)
 * - resend: confirmed not applied → offer "다시 적용"
 */
export function decideCoachRetry(pending: PendingCoachApply, revisions: RoutineRevision[], routine: { month_routine_id: string; version?: number }): 'applied' | 'stale' | 'resend' {
  if (findAppliedRevision(pending, revisions)) return 'applied';
  if (routine.month_routine_id !== pending.routineId) return 'stale';
  return 'resend';
}
