// Independent loading of the analysis / routine / today views (web stores each result on its own).
import { ApiError } from './api-error.ts';

export type ViewResult<T> = { ok: true; value: T | null } | { ok: false; error: unknown };
/** 404 means "none yet" (null). Any other failure is reported without touching the other views. */
export async function loadView<T>(fn: () => Promise<T>): Promise<ViewResult<T>> {
  try { return { ok: true, value: await fn() }; }
  catch (error) { return error instanceof ApiError && error.status === 404 ? { ok: true, value: null } : { ok: false, error }; }
}
type Fns<A, R, T> = { analysis: () => Promise<A>; routine: () => Promise<R>; today: () => Promise<T> };
type OnView<A, R, T> = { analysis?: (value: A | null) => void; routine?: (value: R | null) => void; today?: (value: T | null) => void };
/**
 * Each view is applied the moment its own request finishes (R3): a slow or hanging today/routine never delays
 * a finished analysis. Resolves when all three settled, with the first non-404 error (or null).
 */
export async function loadSessionViews<A, R, T>(fns: Fns<A, R, T>, on: OnView<A, R, T> = {}) {
  const run = async <V,>(fn: () => Promise<V>, apply?: (value: V | null) => void) => {
    const result = await loadView(fn);
    if (result.ok) apply?.(result.value);
    return result;
  };
  const [analysis, routine, today] = await Promise.all([run(fns.analysis, on.analysis), run(fns.routine, on.routine), run(fns.today, on.today)]);
  const failure = [analysis, routine, today].find((r): r is { ok: false; error: unknown } => !r.ok);
  return { analysis, routine, today, error: failure ? failure.error : null };
}
