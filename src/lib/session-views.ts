// Independent loading of the analysis / routine / today views (web stores each result on its own).
import { ApiError } from './api-error.ts';

export type ViewResult<T> = { ok: true; value: T | null } | { ok: false; error: unknown };
/** 404 means "none yet" (null). Any other failure is reported without touching the other views. */
export async function loadView<T>(fn: () => Promise<T>): Promise<ViewResult<T>> {
  try { return { ok: true, value: await fn() }; }
  catch (error) { return error instanceof ApiError && error.status === 404 ? { ok: true, value: null } : { ok: false, error }; }
}
export async function loadSessionViews<A, R, T>(fns: { analysis: () => Promise<A>; routine: () => Promise<R>; today: () => Promise<T> }) {
  const [analysis, routine, today] = await Promise.all([loadView(fns.analysis), loadView(fns.routine), loadView(fns.today)]);
  const failure = [analysis, routine, today].find((r): r is { ok: false; error: unknown } => !r.ok);
  return { analysis, routine, today, error: failure ? failure.error : null };
}
