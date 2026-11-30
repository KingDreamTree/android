import { api } from '../lib/api';
import { downloadPhoto, inspectPhoto } from '../lib/photos';
import type { LocalPhoto } from '../lib/api';

/**
 * Downloads a session's reference from the server (storage pipeline) as a local photo for reuse.
 * GET returns a freshly signed URL; if that download still fails, the URL is re-issued once.
 * Returns null when the server keeps no file (pod pipeline).
 */
export async function fetchServerReference(sessionId: string): Promise<LocalPhoto | null> {
  const photo = await api.photo(sessionId, 'reference');
  const url = photo.signed_url;
  if (!url) return null;
  let file;
  try { file = await downloadPhoto(url); }
  catch {
    const path = new URL(url).pathname.match(/\/storage\/v1\/object\/sign\/([^/]+)\/(.+)/);
    if (!path) throw new Error('reference url');
    const refreshed = await api.signedUrls([{ bucket: decodeURIComponent(path[1]), path: decodeURIComponent(path[2]) }]);
    if (!refreshed.items[0]?.url) throw new Error('reference url');
    file = await downloadPhoto(refreshed.items[0].url);
  }
  return inspectPhoto(file, 'UPLOAD');
}
