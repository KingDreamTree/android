// In-progress workout (checked exercises + current step) kept on the device so leaving or restarting the app does not
// lose it. Keyed by session, routine version, cycle, DAY and local date: anything else is a different workout and is
// ignored. Cleared when the completion is recorded (and with the other account caches). Pure (node --test).

export const WORKOUT_PROGRESS_KEY = 'workoutProgress';

export type WorkoutIdentity = { sessionId: string; routineId: string; cycleNo: number; dayOrder: number; date: string };
export type SavedWorkout = WorkoutIdentity & { checked: number[]; step: number };

/** Local calendar date (YYYY-MM-DD): a workout left open overnight starts fresh the next day. */
export function localDate(now: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

export function sameWorkout(a: WorkoutIdentity, b: WorkoutIdentity): boolean {
  return a.sessionId === b.sessionId && a.routineId === b.routineId && a.cycleNo === b.cycleNo && a.dayOrder === b.dayOrder && a.date === b.date;
}

/**
 * What to restore for the workout on screen: only a save for the same identity, only order_index values that still
 * exist in today's exercises, and a step clamped to the list. null = nothing to restore.
 */
export function restoreWorkout(saved: SavedWorkout | null | undefined, current: WorkoutIdentity, orders: readonly number[]): { checked: number[]; step: number } | null {
  if (!saved || !sameWorkout(saved, current) || !orders.length) return null;
  const checked = [...new Set(saved.checked)].filter(order => orders.includes(order));
  const step = Math.min(Math.max(0, Math.round(saved.step) || 0), orders.length - 1);
  return checked.length || step ? { checked, step } : null;
}
