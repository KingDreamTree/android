import { api } from '../lib/api';
import { downloadPhoto, inspectPhoto } from '../lib/photos';
import type { LocalPhoto } from '../lib/api';

/**
 * Downloads one of a session's photos from the server (storage pipeline) as a local photo.
 * GET returns a freshly signed URL; if that download still fails, the URL is re-issued once.
 * Returns null when the server keeps no file (pod pipeline: no signed URL).
 */
export async function fetchServerPhoto(sessionId: string, kind: 'reference' | 'user'): Promise<LocalPhoto | null> {
  const photo = await api.photo(sessionId, kind);
  const url = photo.signed_url;
  if (!url) return null;
  let file;
  try { file = await downloadPhoto(url); }
  catch {
    const path = new URL(url).pathname.match(/\/storage\/v1\/object\/sign\/([^/]+)\/(.+)/);
    if (!path) throw new Error(`${kind} url`);
    const refreshed = await api.signedUrls([{ bucket: decodeURIComponent(path[1]), path: decodeURIComponent(path[2]) }]);
    if (!refreshed.items[0]?.url) throw new Error(`${kind} url`);
    file = await downloadPhoto(refreshed.items[0].url);
  }
  return inspectPhoto(file, 'UPLOAD');
}

/** The session's reference (goal) photo, for reuse in a new measurement. */
export const fetchServerReference = (sessionId: string) => fetchServerPhoto(sessionId, 'reference');
