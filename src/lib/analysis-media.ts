// Which photos / segmentation the analysis screen may show (Codex R1). Pure (node --test).
// Replacing a photo keeps the same session id, so the session alone cannot tell old media from new.

/** Media generation: the session plus the local photos of the current draft. A new photo pick changes it. */
export function mediaGeneration(sessionId: string | null | undefined, draft: { reference?: { uri: string } | null; user?: { uri: string } | null } | null | undefined): string | null {
  if (!sessionId) return null;
  return `${sessionId}|${draft?.reference?.uri ?? ''}|${draft?.user?.uri ?? ''}`;
}

type Seg = { photo_id: string };
/**
 * Keep a segmentation side only when it belongs to the photo the server reports as current.
 * Unknown current ids (missing photo) keep what the server sent; a mismatch drops it (no stale mask/photo).
 */
export function alignSegmentation<T extends { reference: Seg | null; user: Seg | null }>(data: T, referencePhotoId?: string | null, userPhotoId?: string | null): T {
  const keep = (info: Seg | null, id?: string | null) => (info && id && info.photo_id !== id ? null : info);
  return { ...data, reference: keep(data.reference, referencePhotoId), user: keep(data.user, userPhotoId) };
}
