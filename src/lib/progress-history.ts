import type { ProgressRecord } from '../../shared/contracts';

export function progressDate(iso: string) {
  const [year, month, day] = iso.split('-');
  return `${year}. ${Number(month)}. ${Number(day)}`;
}
export function progressMonth(iso: string) {
  return `${Number(iso.slice(5, 7))}월`;
}
export function validProgressScore(value: number | null): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100;
}
/**
 * Whether two records belong to the same progress line (chart segment and delta).
 *
 * The comparison key is target_session_id only. The monthly demo is built on "the same goal
 * reference": the bundled 9-11월 records and the on-device 12월 record share one target id
 * (completed-progress.ts stores the bundled target on the live record). score_source is NOT
 * compared: it only says which scorer produced a number (bundled 'DEMO' vs live 'RULE' etc.),
 * and the bundled scores will later be replaced with real analysis values, so a source
 * difference must not cut the line. Different real goals still have different target ids and stay split.
 */
export function sameProgressGoal(a: Pick<ProgressRecord, 'target_session_id'>, b: Pick<ProgressRecord, 'target_session_id'>) {
  return a.target_session_id === b.target_session_id;
}
export function progressStats(items: ProgressRecord[]) {
  const sorted = [...items].sort((a, b) => a.measured_at.localeCompare(b.measured_at));
  const latest = sorted.at(-1) ?? null;
  const first = sorted[0];
  // No fallback to an older score when the latest measurement has no comparable parts.
  const delta = latest && first && sorted.length > 1 && sameProgressGoal(first, latest)
    && validProgressScore(first.similarity_score)
    && validProgressScore(latest.similarity_score) ? latest.similarity_score - first.similarity_score : null;
  return { sorted, latest, delta };
}
/** Month labels to draw under the chart. Up to 6 points: all of them. Beyond that thin them out, always keeping first and last. */
export const PROGRESS_LABEL_ALL_MAX = 6;
export function progressLabelIndexes(count: number): Set<number> {
  if (count <= 0) return new Set();
  if (count <= PROGRESS_LABEL_ALL_MAX) return new Set(Array.from({ length: count }, (_, i) => i));
  const last = count - 1;
  const step = Math.ceil(last / 4); // at most 5 labels
  const picked = new Set<number>([0, last]);
  // Skip an index that would sit right next to the last label and overlap it.
  for (let i = step; last - i >= step; i += step) picked.add(i);
  return picked;
}
export function progressChart(items: ProgressRecord[]) {
  const { sorted } = progressStats(items);
  const monthIndex = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;
  const first = sorted[0] ? monthIndex(sorted[0].measured_at) : 0;
  const span = sorted.length > 1 ? monthIndex(sorted.at(-1)!.measured_at) - first : 0;
  return sorted.map(item => ({
    item, x: span ? 34 + (monthIndex(item.measured_at) - first) / span * 270 : 169,
    y: validProgressScore(item.similarity_score) ? 122 - item.similarity_score * 0.96 : null,
  }));
}
