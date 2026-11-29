// Routine progress for display (web src/lib/routine-progress.ts) and routine-generation phases. Pure.
import type { RoutineProgress } from '../../shared/contracts';

/** Server total_count = exercise_days_per_week × TOTAL_CYCLES. */
const TOTAL_CYCLES = 4;
export type DisplayProgress = { completedCount: number; totalCount: number; percent: number; /** cumulative Day across cycles (Day 1 … Day 8 …) */ nextDay: number };

/**
 * completed_count counts every log of the session (across versions), total_count is the current routine's.
 * Lowering the days per week can show "37 / 16회": clamp for display only, and recompute the percent from it.
 * The Day is the cumulative position (cycle unfolded), not the in-cycle day_order that restarts at 1.
 */
export function displayProgress(progress: RoutineProgress): DisplayProgress {
  const total = Math.max(0, progress.total_count);
  const completed = Math.max(0, Math.min(progress.completed_count, total));
  const perCycle = total > 0 ? Math.max(1, Math.round(total / TOTAL_CYCLES)) : 1;
  const cycle = Math.max(1, progress.cycle_no);
  const cumulative = (cycle - 1) * perCycle + Math.max(1, progress.next_day_order);
  return {
    completedCount: completed, totalCount: total,
    percent: total > 0 ? Math.round((completed / total) * 100) : 0,
    nextDay: total > 0 ? Math.min(progress.is_completed ? total : cumulative, total) : 1,
  };
}

export const ROUTINE_LOADING_STEPS = ['비교 결과 데이터 불러오는 중', '가능한 운동 일수 분석 중', '오늘의 루틴 생성 중', '4주간 핵심 목표 생성 중'] as const;
/** The routine job only has PENDING/PROCESSING/DONE: map what exists onto the 4 steps (web beginRoutine). */
export function routineJobPhase(status: string | undefined): 0 | 1 | 2 | 3 {
  return status === 'DONE' ? 3 : status === 'PROCESSING' ? 2 : status === 'PENDING' ? 1 : 0;
}
