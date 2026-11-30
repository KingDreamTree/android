// Routine / workout screen view logic. Pure (node --test). Only real routine data — nothing is invented.
import type { RoutineExercise, RoutineProgress } from '../../shared/contracts';
import { loadText } from './exercise-format.ts';

export type StepState = 'done' | 'current' | 'upcoming';

/**
 * Week tabs (시안 "1~4주차"): one per cycle. Before the current cycle = done, the current one, later = upcoming.
 * A completed routine marks every cycle done. There is no per-week plan in the data, so tabs are status only.
 */
export function cycleTabs(progress: Pick<RoutineProgress, 'cycle_no' | 'is_completed'>, totalCycles: number): { week: number; state: StepState }[] {
  const total = Math.max(1, Math.round(totalCycles) || 1);
  const current = Math.min(total, Math.max(1, progress.cycle_no));
  return Array.from({ length: total }, (_, i) => {
    const week = i + 1;
    const state: StepState = progress.is_completed || week < current ? 'done' : week === current ? 'current' : 'upcoming';
    return { week, state };
  });
}

/** A DAY in the current cycle: before next_day_order = done, next_day_order = current (today), after = upcoming. */
export function dayState(dayOrder: number, progress: Pick<RoutineProgress, 'next_day_order' | 'is_completed'>): StepState {
  if (progress.is_completed || dayOrder < progress.next_day_order) return 'done';
  return dayOrder === progress.next_day_order ? 'current' : 'upcoming';
}

export type StatChip = { label: string; value: string };
/**
 * Up to three prescription chips (시안 "무게 20kg · 10세트 · 5회"). Weight only when the server gave a load guide
 * (null is normal: bodyweight / no inbody); then rest fills the slot. Cardio shows its time.
 */
export function exerciseChips(e: Pick<RoutineExercise, 'exercise_kind' | 'load_guide' | 'sets' | 'reps' | 'duration_min' | 'rest_sec'>): StatChip[] {
  const chips: StatChip[] = [];
  const load = loadText(e);
  if (e.exercise_kind === 'CARDIO') {
    if (e.duration_min) chips.push({ label: '시간', value: `${e.duration_min}분` });
    if (e.rest_sec) chips.push({ label: '휴식', value: `${e.rest_sec}초` });
    return chips;
  }
  if (load) chips.push({ label: '무게', value: load });
  if (e.sets) chips.push({ label: '세트', value: `${e.sets}세트` });
  if (e.reps) chips.push({ label: '횟수', value: `${e.reps}회` });
  else if (e.duration_min) chips.push({ label: '시간', value: `${e.duration_min}분` });
  if (e.rest_sec) chips.push({ label: '휴식', value: `${e.rest_sec}초` });
  return chips.slice(0, 3);
}

/** Only https images from the catalog CDN are shown (same rule as the existing ExerciseCard). */
export function exerciseImage(e: Pick<RoutineExercise, 'image_url'>): string | null {
  return e.image_url?.startsWith('https://') ? e.image_url : null;
}
export function exerciseVideo(e: Pick<RoutineExercise, 'video_url'>): string | null {
  return e.video_url?.startsWith('https://') ? e.video_url : null;
}

/** "2/5 · 다음 레그 프레스" parts for the workout sheet (Korean UI: no STEP/NEXT). */
export function stepLabel(index: number, exercises: Pick<RoutineExercise, 'name'>[]): { step: string; next: string | null } {
  const total = exercises.length;
  const i = Math.min(Math.max(0, index), Math.max(0, total - 1));
  return { step: `${total ? i + 1 : 0}/${total}`, next: exercises[i + 1]?.name ?? null };
}

/** Index of the first exercise whose order_index is not checked yet, else the last one. */
export function firstOpenStep(orders: readonly number[], checked: readonly number[]): number {
  const i = orders.findIndex(order => !checked.includes(order));
  return i >= 0 ? i : Math.max(0, orders.length - 1);
}

/** Rest that did not fit in the three chips (R4): shown as its own line so rest_sec is never dropped. */
export function restNote(e: Parameters<typeof exerciseChips>[0]): string | null {
  if (!e.rest_sec) return null;
  return exerciseChips(e).some(c => c.label === '휴식') ? null : `세트 사이 휴식 ${e.rest_sec}초`;
}

/** The coach note already talks about reps in reserve, so the separate RIR line would repeat it. */
export function noteCoversRir(note: string | null | undefined): boolean {
  return Boolean(note && /여유|RIR|남[는기겨]|더 할 수/.test(note));
}

/** Feedback when a week tab is tapped (tabs show status only; there is no per-week plan to open). */
export function weekTabHint(week: number, state: StepState, currentWeek: number): string {
  if (state === 'done') return `${week}주차는 마쳤어요. 같은 DAY 구성을 반복해요.`;
  if (state === 'current') return `지금 ${week}주차를 진행 중이에요. 이번 주 DAY를 모두 마치면 다음 주차가 열려요.`;
  return `${currentWeek}주차를 마치면 ${week}주차가 열려요.`;
}
