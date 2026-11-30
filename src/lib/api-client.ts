import { poll } from './async.ts';
import { ApiError, NetworkError, StorageError, networkMessage, toApiError, isConnectionFailure } from './api-error.ts';
import { createAuth, type AuthTokens, type SecretStore } from './auth-client.ts';
import type { ActiveSession, AnalysisResult, AnalysisProgress, User, Session, Job,
  InbodyDetail, RoutineDetail, TodayRoutine, CoachChatMessage, CoachChatResponse,
  SessionSegmentation, PoseLandmark, PhotoCropBox, JobSummary, RoutineDay, RoutineVersion, WorkoutLog, RoutineRevision, BodyPart, SessionPhoto, UserPhotoUploadResponse, PodUploadResponse, AnalysisStartResponse, InbodyListItem } from '../../shared/contracts';

export { ApiError, NetworkError, StorageError } from './api-error.ts';
export { SESSION_EXPIRED, type AuthTokens, type SecretStore } from './auth-client.ts';
export type MobileConfig = { auth_mode: 'demo' | 'bearer'; photo_pipeline: 'storage' | 'pod'; max_upload_bytes: number; inbody_max_files: number; local_demo?: boolean };
export type PhotoFile = { uri: string; width: number; height: number };
export type LocalPhoto = PhotoFile & { landmarks: PoseLandmark[]; basis: 'TORSO' | 'HIP_KNEE'; area: number; source: 'CAPTURE' | 'UPLOAD' }; // CAPTURE: older drafts from the removed camera screen
/** WorkoutLogCreateRequest. month_routine_id is filled by the server from the active version: never sent. */
export type Completion = { day_order: number; cycle_no: number; feedback_text?: null };
export type RestoredSession = { status: 'signedIn'; user: User } | { status: 'signedOut' } | { status: 'unverified'; error: unknown }
  // Secure storage could not be read, so an interrupted logout cannot be ruled out: nothing is restored, tokens are kept.
  | { status: 'unavailable'; error: unknown };
export const errorMessage = (error: unknown) => error instanceof Error ? error.message : '잠시 후 다시 시도해주세요.';

export type ClientOptions = {
  baseUrl: string; podUrl?: string; pipeline?: 'storage' | 'pod';
  /** OS secure storage (Android Keystore) for the RE:FIT token pair. Never AsyncStorage. */
  tokens: SecretStore<AuthTokens>;
  pendingLogout?: SecretStore<string[]>;
  fetch?: typeof fetch;
  /**
   * Builds the multipart value for a local photo. The app injects an expo-file-system File based part (see api.ts):
   * Expo's fetch (installed by the SDK 58 runtime) encodes only string / Blob / objects with bytes(), and rejects
   * React Native's {uri, name, type}. The default keeps that RN shape for Node tests.
   */
  filePart?: (file: PhotoFile) => unknown;
  uuid?: () => string; now?: () => number; wait?: (ms: number) => Promise<void>;
};
export function createApi(options: ClientOptions) {
const API_URL = options.baseUrl.replace(/\/$/, '');
const POD_URL = options.podUrl?.replace(/\/$/, '');
const fetch = options.fetch ?? globalThis.fetch;
const auth = createAuth({ baseUrl: API_URL, fetch, tokens: options.tokens, pendingLogout: options.pendingLogout, uuid: options.uuid, now: options.now, wait: options.wait });
// `anonymous` marks public APIs (/health, /body-parts, /pose-criteria, /mobile/config): no Authorization header.
/** Dev-only diagnostics: the original exception behind a user-facing message (never tokens or bodies). */
function logApiError(method: string, path: string, error: unknown) {
  if (typeof __DEV__ === 'undefined' || !__DEV__) return;
  const e = error as { name?: unknown; message?: unknown } | null;
  console.warn('[api]', method, path, e?.name, e?.message);
}
/**
 * Only a rejected fetch() (RN: TypeError 'Network request failed'; expo/fetch: Error 'fetch failed: ...') is a network error. Any other JS exception
 * (building the request, reading the body...) keeps its own message so the real cause stays visible.
 */
const isDev = () => typeof __DEV__ !== 'undefined' && Boolean(__DEV__);
/** A non-network JS exception. Production shows a plain sentence; the raw `name: message` is kept in `detail` (shown only in __DEV__). */
class UnexpectedError extends Error {
  detail: string;
  constructor(detail: string) {
    super(isDev() ? `요청을 처리하지 못했어요. (${detail})` : '요청을 처리하지 못했어요. 잠시 후 다시 시도해주세요.');
    this.detail = detail;
  }
}
function unexpectedError(error: unknown): Error {
  const e = error as { name?: unknown; message?: unknown } | null;
  return new UnexpectedError(`${String(e?.name ?? 'Error')}: ${String(e?.message ?? error)}`);
}
async function request<T>(path: string, init: RequestInit = {}, signal?: AbortSignal, anonymous = false): Promise<T> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  const timeout = setTimeout(abort, 120_000);
  try {
    const gen = auth.generation();
    let token = anonymous ? null : await auth.accessToken();
    for (let attempt = 0; ; attempt++) {
      const headers = new Headers(init.headers);
      if (token) { auth.assertActive(gen); headers.set('Authorization', `Bearer ${token}`); }
      let response: Response;
      try { response = await fetch(path.startsWith('http') ? path : `${API_URL}${path}`, { ...init, headers, signal: controller.signal }); }
      catch (error) {
        logApiError(init.method || 'GET', path, error);
        if (controller.signal.aborted) throw new Error(signal?.aborted ? '작업이 취소됐어요.' : '연결 시간이 초과됐어요. 다시 확인해주세요.');
        throw isConnectionFailure(error) ? new NetworkError(networkMessage) : unexpectedError(error);
      }
      // 401 on a protected API: refresh once (shared with concurrent requests) and retry the original request once.
      if (response.status === 401 && token && attempt === 0) { token = await auth.renew(token); continue; }
      if (!response.ok) throw await toApiError(response);
      return response.status === 204 ? undefined as T : await response.json() as T;
    }
  } catch (error) {
    if (error instanceof ApiError || error instanceof NetworkError || error instanceof StorageError) throw error;
    if (controller.signal.aborted) throw new Error(signal?.aborted ? '작업이 취소됐어요.' : '연결 시간이 초과됐어요. 다시 확인해주세요.');
    if (error instanceof UnexpectedError) throw error;
    logApiError(init.method || 'GET', path, error);
    throw unexpectedError(error);
  } finally { clearTimeout(timeout); signal?.removeEventListener('abort', abort); }
}
const json = (method: string, body?: unknown): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
// Local photos are always saved as JPEG (normalizePhoto); never base64 the body photos.
const filePart = options.filePart ?? ((file: PhotoFile) => ({ uri: file.uri, name: 'photo.jpg', type: 'image/jpeg' }));
function appendFile(form: FormData, key: string, file: PhotoFile) {
  form.append(key, filePart(file) as Blob);
}

const me = (signal?: AbortSignal) => request<User>('/users/me', {}, signal);
/** App start: restore stored tokens, refresh if needed, then confirm with GET /users/me. */
async function restoreSession(timeoutMs = 15_000): Promise<RestoredSession> {
  let interrupted: boolean; let stored: boolean;
  try { interrupted = await auth.finishInterruptedLogout(); stored = interrupted ? false : await auth.hasSession(); }
  catch { return { status: 'unavailable', error: new Error('로그인 정보를 확인하지 못했어요. 앱을 다시 실행해주세요.') }; }
  void auth.retryPendingLogout(); // only after the interrupted-logout check above
  if (interrupted || !stored) return { status: 'signedOut' };
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<RestoredSession>(resolve => { timer = setTimeout(() => { controller.abort(); resolve({ status: 'unverified', error: new NetworkError('연결 시간이 초과됐어요. 로그인 정보는 유지돼요.') }); }, timeoutMs); });
  const check = (async (): Promise<RestoredSession> => {
    try { return { status: 'signedIn', user: await me(controller.signal) }; }
    // Offline, 429 or 503 is not a logout: keep tokens. Only INVALID_REFRESH_TOKEN clears them.
    catch (error) { return await auth.hasSession() ? { status: 'unverified', error } : { status: 'signedOut' }; }
  })();
  try { return await Promise.race([check, timedOut]); } finally { clearTimeout(timer); }
}

const api = {
  async config(signal?: AbortSignal): Promise<MobileConfig> {
    try { return await request<MobileConfig>('/mobile/config', {}, signal, true); }
    catch (error) {
      // The original backend has no mobile-only endpoint. Never block its existing APIs.
      if (!(error instanceof ApiError) || error.status !== 404) throw error;
      return { auth_mode: 'bearer', photo_pipeline: options.pipeline ?? (POD_URL ? 'pod' : 'storage'), max_upload_bytes: 20 * 1024 * 1024, inbody_max_files: 5 };
    }
  },
  health: (signal?: AbortSignal) => request<{ status: string; db?: string; mode?: string; ai?: string }>(API_URL.replace(/\/api\/v1$/, '') + '/health', {}, signal, true),
  bodyParts: () => request<{ items: BodyPart[] }>('/body-parts', {}, undefined, true),
  auth,
  me,
  restoreSession,
  async active() {
    try { return await request<ActiveSession>('/sessions/active'); }
    catch (error) { if (error instanceof ApiError && error.code === 'NO_ACTIVE_SESSION') return null; throw error; }
  },
  createSession: () => request<Session>('/sessions', json('POST')),
  archive: (id: string) => request<Session>(`/sessions/${id}/archive`, json('POST')),
  // Bearer only. On 204 the server has removed every session of this account.
  async deleteUser() { await request<void>('/users/me', { method: 'DELETE' }); await auth.clear(); },
  criteria: () => request<import('./pose-score').PoseCriteria>('/pose-criteria', {}, undefined, true),
  /** `kinds`: only these photos are (re)posted. Re-posting one makes the server discard its old version and diagnoses. */
  async photos(id: string, reference: LocalPhoto, user: LocalPhoto, scores: { pose_similarity: number; framing_score: number; facing_delta: number; oks: number }, mode: 'full' | 'quick', config: MobileConfig, signal?: AbortSignal, kinds: ('reference' | 'user')[] = ['reference', 'user']) {
    if (config.photo_pipeline === 'pod' && !POD_URL) throw new Error(isDev() ? '사진 처리 서버 주소가 설정되지 않았어요. EXPO_PUBLIC_POD_BASE_URL을 확인해주세요.' : '사진 처리 서버 주소가 설정되지 않았어요.');
    for (const [kind, photo] of ([['reference', reference], ['user', user]] as const).filter(([k]) => kinds.includes(k))) {
      const form = new FormData();
      if (config.photo_pipeline === 'storage') appendFile(form, 'file', photo);
      form.append('pose_landmarks', JSON.stringify(photo.landmarks));
      form.append('pose_scale_basis', photo.basis); // each photo's own basis (#10)
      form.append('pose_person_area_ratio', String(photo.area));
      form.append('multi_person', 'false');
      form.append('is_mirrored', 'false');
      form.append('pipeline', mode);
      if (kind === 'user') {
        form.append('capture_source', photo.source);
        form.append('pose_similarity', String(scores.pose_similarity));
        form.append('framing_score', String(scores.framing_score));
        form.append('facing_delta', String(scores.facing_delta));
        form.append('pose_oks', String(scores.oks));
      }
      if (kind === 'reference') await request<SessionPhoto>(`/sessions/${id}/photos/reference`, { method: 'POST', body: form }, signal);
      else await request<UserPhotoUploadResponse>(`/sessions/${id}/photos/user`, { method: 'POST', body: form }, signal);
    }
  },
  async pod(id: string, reference: LocalPhoto, user: LocalPhoto, mode: 'full' | 'quick', signal: AbortSignal) {
    if (!POD_URL) throw new Error('사진 처리 서버 주소가 설정되지 않았어요.');
    for (let attempt = 0; attempt < 2; attempt++) {
      const { token } = await request<{ token: string }>(`/sessions/${id}/upload-token`, json('POST'), signal);
      const form = new FormData();
      appendFile(form, 'reference', reference); appendFile(form, 'user', user); form.append('pipeline', mode);
      const controller = new AbortController(); const cancel = () => controller.abort();
      signal.addEventListener('abort', cancel, { once: true });
      if (signal.aborted) cancel();
      const timer = setTimeout(cancel, 120_000);
      try {
        let response: Response;
        try { response = await fetch(`${POD_URL}/upload`, { method: 'POST', headers: { 'X-Upload-Token': token }, body: form, signal: controller.signal }); }
        catch (error) {
          logApiError('POST', 'POD /upload', error);
          if (signal.aborted) throw new Error('작업이 취소됐어요.');
          throw isConnectionFailure(error) ? new NetworkError(networkMessage) : unexpectedError(error);
        }
        const data = await response.json().catch(() => ({}));
        if (response.ok || (response.status === 409 && data.error?.code === 'ANALYSIS_IN_PROGRESS')) return data as PodUploadResponse;
        if (response.status === 401 && attempt === 0) continue;
        throw new ApiError(response.status, data.error?.code || 'HTTP_ERROR', data.error?.message || '사진 전송을 다시 시도해주세요.', data.error?.detail);
      } finally { clearTimeout(timer); signal.removeEventListener('abort', cancel); }
    }
  },
  start: (id: string, mode: 'full' | 'quick', signal: AbortSignal, force = false) => request<AnalysisStartResponse>(`/sessions/${id}/analysis?mode=${mode}&force=${force}`, json('POST'), signal),
  progress: (id: string, signal?: AbortSignal) => request<AnalysisProgress>(`/sessions/${id}/analysis/progress`, {}, signal),
  analysis: (id: string, signal?: AbortSignal) => request<AnalysisResult>(`/sessions/${id}/analysis`, {}, signal),
  segmentation: (id: string) => request<SessionSegmentation>(`/sessions/${id}/segmentation`),
  photo: (id: string, kind: 'reference' | 'user') => request<SessionPhoto>(`/sessions/${id}/photos/${kind}`),
  job: (id: string, signal?: AbortSignal) => request<Job>(`/jobs/${id}`, {}, signal),
  jobs: (id: string, signal?: AbortSignal) => request<{ items: JobSummary[] }>(`/sessions/${id}/jobs`, {}, signal),
  async waitJob(id: string, signal?: AbortSignal) {
    return poll(() => api.job(id, signal), job => {
      if (job.status === 'FAILED') throw new Error(job.error || '처리에 실패했어요. 입력 내용을 확인하고 다시 시도해주세요.');
      return job.status === 'DONE';
    }, { signal });
  },
  inbodies: (id: string) => request<InbodyListItem[]>(`/sessions/${id}/inbody`),
  async uploadInbody(id: string, files: PhotoFile[], signal?: AbortSignal) {
    const form = new FormData(); files.forEach(f => appendFile(form, 'files', f));
    return request<{ inbody_id: string; job_id: string }>(`/sessions/${id}/inbody`, { method: 'POST', body: form }, signal);
  },
  inbody: (id: string, signal?: AbortSignal) => request<InbodyDetail>(`/inbody/${id}`, {}, signal),
  patchInbody: (id: string, body: unknown) => request<InbodyDetail>(`/inbody/${id}`, json('PATCH', body)),
  deleteInbody: (id: string) => request(`/inbody/${id}`, json('DELETE')),
  createRoutine: (id: string, days: number, signal?: AbortSignal) => request<{ job_id: string }>(`/sessions/${id}/routines`, json('POST', { exercise_days_per_week: days }), signal),
  routine: (id: string, signal?: AbortSignal) => request<RoutineDetail>(`/sessions/${id}/routines/active`, {}, signal),
  today: (id: string, signal?: AbortSignal) => request<TodayRoutine>(`/sessions/${id}/routines/today`, {}, signal),
  versions: (id: string, signal?: AbortSignal) => request<RoutineVersion[]>(`/sessions/${id}/routines`, {}, signal),
  day: (id: string, day: number, signal?: AbortSignal) => request<RoutineDay>(`/routines/${id}/days/${day}`, {}, signal),
  photoSegmentation: (id: string) => request<import('../../shared/contracts').SegmentationInfo>(`/photos/${id}/segmentation`),
  signedUrls: (items: { bucket: string; path: string }[]) => request<{ items: { bucket: string; path: string; url: string; expires_at: string }[] }>('/storage/signed-urls', json('POST', { items })),
  complete: (id: string, body: Completion) => request(`/sessions/${id}/workout-logs`, json('POST', { day_order: body.day_order, cycle_no: body.cycle_no, feedback_text: body.feedback_text ?? null })),
  logs: (id: string) => request<WorkoutLog[]>(`/sessions/${id}/workout-logs`),
  revisions: (id: string) => request<RoutineRevision[]>(`/sessions/${id}/revisions`),
  coach: (id: string, messages: CoachChatMessage[], signal?: AbortSignal) => request<CoachChatResponse>(`/sessions/${id}/coach-chat`, json('POST', { messages }), signal),
  applyCoach: (id: string, messages: CoachChatMessage[], signal?: AbortSignal) => request<{ no_change?: boolean; month_routine_id: string; version: number; applied_changes: Record<string, unknown>[] }>(`/sessions/${id}/coach-chat/apply`, json('POST', { messages }), signal),
};

return api;
}
