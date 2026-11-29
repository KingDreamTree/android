// Inbody step decisions (web App.tsx skipInbody / InbodyUploadAfterScreen). Pure: tested in Node.

/**
 * "인바디 없이 분석하기": inbody is optional input, so its API must never block the photo analysis.
 * No inbody in this draft → no request at all. Otherwise delete it once; a failed delete does not block (web).
 */
export async function skipInbody(inbodyId: string | null | undefined, deleteInbody: (id: string) => Promise<unknown>): Promise<'none' | 'deleted' | 'delete_failed'> {
  if (!inbodyId) return 'none';
  try { await deleteInbody(inbodyId); return 'deleted'; } catch { return 'delete_failed'; }
}

/** After a replacement is saved, older results are cleaned up best-effort; failures never block the next step. */
export async function removeOtherInbodies(keep: string, list: () => Promise<{ inbody_id: string }[]>, deleteInbody: (id: string) => Promise<unknown>) {
  try { for (const row of await list()) if (row.inbody_id !== keep) await deleteInbody(row.inbody_id).catch(() => undefined); }
  catch { /* listing failed: keep going, the saved result is the newest one */ }
}

/** OCR polling ends only on DONE or FAILED (web App.tsx), never on an intermediate status. */
export const inbodySettled = (status: string | undefined) => status === 'DONE' || status === 'FAILED';

const daysIn = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();
/**
 * Measured date as YYYY-MM-DD (web asDateValue). Accepts 2026-11-23, 2026.11.23, 2026/11/9, 20261123.
 * Empty → null (unknown). A date that does not exist in the calendar is an error.
 */
export function normalizeMeasuredAt(text: string | null | undefined): { value: string | null } | { error: string } {
  const raw = String(text ?? '').trim();
  if (!raw) return { value: null };
  const m = raw.match(/^(\d{4})[-./ ]?(\d{1,2})[-./ ]?(\d{1,2})\.?$/) ?? raw.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (!m) return { error: '측정일은 2026-11-23 형식으로 입력해주세요.' };
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (month < 1 || month > 12 || day < 1 || day > daysIn(year, month)) return { error: '달력에 있는 날짜로 입력해주세요.' };
  return { value: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` };
}

/** A warning or error on a field hidden by the collapsed form must open it, otherwise nobody sees it. */
export function needsExpand(keys: string[], visible: readonly string[]) {
  return keys.some(key => !visible.includes(key));
}
/** Validation level → hint tone. Only blocking errors use the danger color. */
export const hintTone = (level: string | undefined): 'error' | 'warning' => level === 'ERROR' || level === 'FAIL' ? 'error' : 'warning';
