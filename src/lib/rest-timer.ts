// Rest timer between sets. Pure state machine driven by wall-clock timestamps, so a dropped frame or a slow JS
// thread never makes it drift (node --test).

export type RestTimer = { total: number; remainingMs: number; status: 'idle' | 'running' | 'paused' | 'done'; endsAt: number | null };

export function createTimer(totalSec: number): RestTimer {
  const total = Math.max(1, Math.round(totalSec));
  return { total, remainingMs: total * 1000, status: 'idle', endsAt: null };
}
export function start(t: RestTimer, now: number): RestTimer {
  if (t.status === 'running') return t;
  const fresh = t.status === 'done' ? createTimer(t.total) : t;
  return { ...fresh, status: 'running', endsAt: now + fresh.remainingMs };
}
export function pause(t: RestTimer, now: number): RestTimer {
  if (t.status !== 'running' || t.endsAt == null) return t;
  return { ...t, status: 'paused', remainingMs: Math.max(0, t.endsAt - now), endsAt: null };
}
/** Advance to `now`; becomes done at zero. */
export function tick(t: RestTimer, now: number): RestTimer {
  if (t.status !== 'running' || t.endsAt == null) return t;
  const remainingMs = Math.max(0, t.endsAt - now);
  return remainingMs === 0 ? { ...t, remainingMs: 0, status: 'done', endsAt: null } : { ...t, remainingMs };
}
export function skip(t: RestTimer): RestTimer { return { ...t, remainingMs: 0, status: 'done', endsAt: null }; }
export function reset(t: RestTimer): RestTimer { return createTimer(t.total); }

/** Whole seconds shown (rounded up: "0:01" until the very end). */
export function secondsLeft(t: RestTimer): number { return Math.ceil(t.remainingMs / 1000); }
/** 0..1 of the ring still to go. */
export function fractionLeft(t: RestTimer): number { return Math.min(1, Math.max(0, t.remainingMs / (t.total * 1000))); }
export function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
