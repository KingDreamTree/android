// Analysis result wording (web ComparisonAnalysisScreen). Pure.
import { readableReason } from './reason-text.ts';
type Part = { class_name: string; name_ko?: string | null; gap_level?: string | null; blocked_reason?: string | null };

export const displayPartName = (name: string | null | undefined) => (name ?? '부위').replaceAll('팔뚝', '전완').replaceAll('위팔', '상완');
export function mirrorClassName(className: string): string | null {
  if (className.startsWith('Left_')) return `Right_${className.slice(5)}`;
  if (className.startsWith('Right_')) return `Left_${className.slice(6)}`;
  return null;
}
/**
 * Headline from priority_parts: every part tied with the top gap level, a left/right pair merged into "양쪽".
 * Falls back to '개선 포인트 요약'.
 */
export function priorityHeadline(priority: string[] | null | undefined, parts: Part[]): string {
  const top = priority?.[0]; const topPart = top ? parts.find(p => p.class_name === top) : null;
  const worst = topPart?.gap_level ?? null;
  const tied = worst ? (priority ?? []).filter(name => parts.find(p => p.class_name === name)?.gap_level === worst) : [];
  const seen = new Set<string>(); const names: string[] = [];
  for (const className of tied) {
    if (seen.has(className)) continue;
    const part = parts.find(p => p.class_name === className); if (!part) continue;
    const mirror = mirrorClassName(className); const paired = mirror != null && tied.includes(mirror);
    seen.add(className); if (paired && mirror) seen.add(mirror);
    names.push(paired ? displayPartName(part.name_ko).replace(/^(왼팔|오른팔|왼쪽|오른쪽)\s*/, '양쪽 ') : displayPartName(part.name_ko ?? className));
  }
  return names.length ? `${names.join('·')} 중심 개선 필요` : '개선 포인트 요약';
}
/** A part judged from inbody because the photo could not show it: neutral badge, not an error. */
export const blockedBadge = (part: Part, inbodyId: string | null | undefined) => { const reason = readableReason(part.blocked_reason, '사진으로 판단하기 어려워요'); return reason ? `${reason}${inbodyId ? ' · 인바디 기준' : ''}` : null; };
/** Parts the user can pick (judged ones only, like the web). */
export const judgedParts = <T extends Part>(parts: T[]) => parts.filter(p => p.gap_level != null);
/** Quick analysis has no score and no parts: hide the score ring and the part section instead of showing "—". */
export const hasScore = (score: number | null | undefined) => typeof score === 'number' && Number.isFinite(score);

export type GapTone = 'success' | 'info' | 'warning' | 'danger' | 'neutral';
/** Part gap level → semantic tone and label: NONE green, SLIGHT info, MODERATE warning, SIGNIFICANT danger. */
export function gapTone(level: string | null | undefined): { tone: GapTone; label: string } {
  switch (level) {
    case 'NONE': return { tone: 'success', label: '유사함' };
    case 'SLIGHT': return { tone: 'info', label: '작은 차이' };
    case 'MODERATE': return { tone: 'warning', label: '차이 있음' };
    case 'SIGNIFICANT': return { tone: 'danger', label: '뚜렷한 차이' };
    default: return { tone: 'neutral', label: '확인 어려움' };
  }
}
/** Keep the selected part across a refresh of the same result; fall back to the first judged part. */
export function retainSelection(previous: string | null, parts: Part[]): string | null {
  const judged = judgedParts(parts);
  return previous && judged.some(p => p.class_name === previous) ? previous : judged[0]?.class_name ?? null;
}

/** Hero caption under a similarity score, in user words (the scorer's formula stays in a folded detail). */
export function scoreBasisText(judgedCount: number): string {
  return judgedCount > 0 ? `사진에서 비교할 수 있었던 ${judgedCount}개 부위를 기준으로 낸 점수예요.` : '사진에서 비교할 수 있었던 부위를 기준으로 낸 점수예요.';
}
