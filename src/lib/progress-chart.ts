// Monthly similarity chart geometry. Pure (node --test). Drawn at the measured width (no viewBox stretching).
import type { ProgressRecord } from '../../shared/contracts';
import { progressStats, sameProgressGoal, validProgressScore } from './progress-history.ts';

/**
 * Dynamic Y axis: the valid scores ± a margin (20% of the spread, at least 5 points), snapped to multiples of 5
 * and kept inside 0..100. A single score or a flat line still gets a 10+ point window.
 */
export function scoreRange(scores: number[]): { lo: number; hi: number } {
  const valid = scores.filter(s => validProgressScore(s));
  if (!valid.length) return { lo: 0, hi: 100 };
  const min = Math.min(...valid); const max = Math.max(...valid);
  const margin = Math.max(5, (max - min) * 0.2);
  let lo = Math.max(0, Math.floor((min - margin) / 5) * 5);
  let hi = Math.min(100, Math.ceil((max + margin) / 5) * 5);
  if (hi - lo < 10) { if (hi + 5 <= 100) hi += 5; if (hi - lo < 10) lo = Math.max(0, lo - 5); }
  // Span a multiple of 10 so the middle tick lands on a 5 (45/65/85, 40/60/80 — never 63).
  if ((hi - lo) % 10 !== 0) { if (hi + 5 <= 100) hi += 5; else lo = Math.max(0, lo - 5); }
  return { lo, hi };
}

export type ChartPoint = { item: ProgressRecord; x: number; y: number | null; score: number | null };
export type ChartModel = {
  points: ChartPoint[];
  /** smooth line paths, one per unbroken run (same goal, valid scores) */
  lines: string[];
  /** filled areas under each line down to the bottom of the plot */
  areas: string[];
  range: { lo: number; hi: number };
  /** y for grid values lo / mid / hi */
  grid: { value: number; y: number }[];
  latest: ChartPoint | null;
};

const f = (n: number) => Number(n.toFixed(1));
/**
 * Smooth line through the points (Catmull-Rom, tension 1/6) with each segment's control-point y clamped to that
 * segment's two endpoints (Codex R5). A cubic stays inside its control hull, so the curve never invents a peak
 * or dip between two measurements (45→55→55 stays flat at 55; 0→100→100→0 never leaves 0..100).
 */
export function smoothPath(pts: { x: number; y: number }[]): string {
  if (!pts.length) return '';
  let d = `M${f(pts[0].x)} ${f(pts[0].y)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]; const p1 = pts[i]; const p2 = pts[i + 1]; const p3 = pts[i + 2] ?? p2;
    const lo = Math.min(p1.y, p2.y); const hi = Math.max(p1.y, p2.y);
    const clamp = (y: number) => Math.min(hi, Math.max(lo, y));
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: clamp(p1.y + (p2.y - p0.y) / 6) };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: clamp(p2.y - (p3.y - p1.y) / 6) };
    d += ` C${f(c1.x)} ${f(c1.y)} ${f(c2.x)} ${f(c2.y)} ${f(p2.x)} ${f(p2.y)}`;
  }
  return d;
}

/** Plot box: left gutter for axis labels, top room for node labels, bottom room for month labels. */
export function progressChartModel(items: ProgressRecord[], width: number, height: number, pad = { left: 30, right: 16, top: 26, bottom: 26 }): ChartModel {
  const { sorted } = progressStats(items);
  const range = scoreRange(sorted.map(i => i.similarity_score as number));
  const plotW = Math.max(1, width - pad.left - pad.right); const plotH = Math.max(1, height - pad.top - pad.bottom);
  const monthIndex = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;
  const first = sorted[0] ? monthIndex(sorted[0].measured_at) : 0;
  const span = sorted.length > 1 ? monthIndex(sorted.at(-1)!.measured_at) - first : 0;
  const yOf = (score: number) => pad.top + (1 - (score - range.lo) / (range.hi - range.lo)) * plotH;
  const points: ChartPoint[] = sorted.map(item => {
    const score = validProgressScore(item.similarity_score) ? item.similarity_score : null;
    return { item, score, x: pad.left + (span ? (monthIndex(item.measured_at) - first) / span : 0.5) * plotW, y: score == null ? null : yOf(score) };
  });
  // Runs of consecutive valid points on the same goal line.
  const runs: { x: number; y: number }[][] = [];
  points.forEach((p, i) => {
    if (p.y == null) return;
    const prev = points[i - 1];
    if (prev?.y != null && sameProgressGoal(prev.item, p.item)) runs[runs.length - 1].push({ x: p.x, y: p.y });
    else runs.push([{ x: p.x, y: p.y }]);
  });
  const bottom = pad.top + plotH;
  const lines = runs.filter(r => r.length > 1).map(smoothPath);
  const areas = runs.filter(r => r.length > 1).map(r => `${smoothPath(r)} L${f(r.at(-1)!.x)} ${f(bottom)} L${f(r[0].x)} ${f(bottom)} Z`);
  const mid = Math.round((range.lo + range.hi) / 2);
  const grid = [range.hi, mid, range.lo].map(value => ({ value, y: yOf(value) }));
  const latest = [...points].reverse().find(p => p.y != null) ?? null;
  return { points, lines, areas, range, grid, latest };
}

/** Change badge: up = success (green), down = warning, none = neutral. */
export function deltaTone(delta: number | null): { tone: 'success' | 'warning' | 'neutral'; text: string } | null {
  if (delta == null) return null;
  const value = Math.round(delta);
  if (value > 0) return { tone: 'success', text: `+${value}점` };
  if (value < 0) return { tone: 'warning', text: `${value}점` };
  return { tone: 'neutral', text: '변화 없음' };
}

/**
 * Where a node's score label goes so it does not sit on the line (review 11). y grows downward.
 * Peak (no neighbour above) → above. Valley (no neighbour below) → below. On a slope → above, pushed to the side
 * the line is falling toward, which is the open side.
 */
export function labelPlacement(prevY: number | null, y: number, nextY: number | null): { dx: number; dy: number; anchor: 'start' | 'middle' | 'end' } {
  const ys = [prevY, nextY].filter((v): v is number => v != null);
  if (!ys.length || ys.every(n => n >= y - 1)) return { dx: 0, dy: -11, anchor: 'middle' };
  if (ys.every(n => n <= y + 1)) return { dx: 0, dy: 19, anchor: 'middle' };
  // Rising left→right (prev lower): the line goes up-right, so the label goes up-left; falling: up-right.
  const rising = prevY != null && prevY > y;
  return rising ? { dx: -7, dy: -9, anchor: 'end' } : { dx: 7, dy: -9, anchor: 'start' };
}
