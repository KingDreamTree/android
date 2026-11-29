// Exercise card text (web TodayRoutineScreen / CustomRoutineDetailScreen). Pure.
import type { RoutineExercise } from '../../shared/contracts';

/** The load is recalculated after coach feedback, so it is "지금 들 무게", never "시작 무게". Same min/max → one value. */
export function loadText(e: Pick<RoutineExercise, 'load_guide'>): string | null {
  const load = e.load_guide;
  if (!load) return null;
  return load.min_kg === load.max_kg ? `${load.min_kg}kg` : `${load.min_kg}~${load.max_kg}kg`;
}
/** Sets × reps × rest; cardio by time; time-based strength (no reps) never shows "—회". */
export function exerciseSummary(e: Pick<RoutineExercise, 'exercise_kind' | 'sets' | 'reps' | 'duration_min' | 'rest_sec'>): string {
  if (e.exercise_kind === 'CARDIO') return `${e.duration_min ?? '-'}분`;
  const parts: string[] = [];
  if (e.sets) parts.push(`${e.sets}세트`);
  if (e.reps) parts.push(`${e.reps}회`);
  else if (e.duration_min) parts.push(`${e.duration_min}분`);
  if (e.rest_sec) parts.push(`휴식 ${e.rest_sec}초`);
  return parts.join(' × ') || '자유 진행';
}
