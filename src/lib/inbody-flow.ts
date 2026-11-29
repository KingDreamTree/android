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
