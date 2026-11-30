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

/** Scorer wording that is meant for developers / papers, never for the user (F-13). */
const INTERNAL_TERMS = /사상|가중|등간|등급당|산식|계수|평균값|score_|\bweight/i;
/** "유사도는 이렇게 계산했어요": the server rationale only when it is plain user language, else our sentence. */
export function scoreExplanation(rationale: string | null | undefined, judgedCount: number): string {
  const raw = (rationale ?? '').trim();
  if (raw && !INTERNAL_TERMS.test(raw)) return raw;
  return judgedCount > 0
    ? `사진에서 비교할 수 있었던 ${judgedCount}개 부위의 차이를 하나로 모아 100점 만점으로 계산했어요. 차이가 작을수록 점수가 높아요.`
    : '사진에서 비교할 수 있었던 부위의 차이를 하나로 모아 100점 만점으로 계산했어요. 차이가 작을수록 점수가 높아요.';
}
export const isInternalRationale = (text: string | null | undefined) => Boolean(text && INTERNAL_TERMS.test(text));

/**
 * "함께 확인해주세요": cautions + one source for left-out parts (F-03). The server's comparison_limitations already
 * name every excluded part in a sentence, so our own excluded lines are used only when that list is empty.
 */
export function checkItems(cautions: string[] | null | undefined, limitations: string[] | null | undefined, excludedLines: string[]): string[] {
  const parts = limitations?.length ? limitations : excludedLines;
  return [...new Set([...(cautions ?? []), ...parts].map(s => s.trim()).filter(Boolean))];
}

/** "앞으로의 운동 방향" card text, or null when it would only repeat the one-line summary above (F-13). */
export function directionDetail(direction: { summary: string | null; reason: string | null } | null | undefined, oneLine: string): string | null {
  if (!direction) return null;
  const same = (a: string | null) => (a ?? '').trim() === oneLine.trim();
  if (direction.summary && !same(direction.summary)) return direction.summary;
  if (direction.reason && !same(direction.reason)) return direction.reason;
  return null;
}
