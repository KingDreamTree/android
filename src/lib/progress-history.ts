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
export function progressStats(items: ProgressRecord[]) {
  const sorted = [...items].sort((a, b) => a.measured_at.localeCompare(b.measured_at));
  const latest = sorted.at(-1) ?? null;
  const first = sorted[0];
  // No fallback to an older score when the latest measurement has no comparable parts.
  const delta = latest && first && sorted.length > 1 && first.target_session_id === latest.target_session_id
    && first.score_source === latest.score_source && validProgressScore(first.similarity_score)
    && validProgressScore(latest.similarity_score) ? latest.similarity_score - first.similarity_score : null;
  return { sorted, latest, delta };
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
