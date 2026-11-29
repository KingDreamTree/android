// Inbody step decisions (web App.tsx skipInbody / InbodyUploadAfterScreen). Pure: tested in Node.

/**
 * "인바디 없이 분석하기" (R2).
 * - Never uploaded in this draft → no request at all (the inbody API cannot block the photo analysis).
 * - Uploaded at least once (e.g. A, then replacement B) → delete every inbody of the session, otherwise an older
 *   DONE result would still feed the analysis.
 * - Any list/delete failure throws: "without inbody" is not confirmed, the caller shows the error and a retry.
 */
export async function skipInbody(uploaded: boolean, list: () => Promise<{ inbody_id: string }[]>, deleteInbody: (id: string) => Promise<unknown>): Promise<'none' | 'deleted'> {
  if (!uploaded) return 'none';
  for (const row of await list()) await deleteInbody(row.inbody_id);
  return 'deleted';
}
export const SKIP_INBODY_FAILED = '이전 인바디 결과를 지우지 못했어요. 다시 시도해주세요. 지우기 전에는 인바디 없이 진행하지 않아요.';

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
