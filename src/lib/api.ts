import { identity } from './storage';
import { poll } from './async';
import type { ActiveSession, AnalysisResult, AnalysisProgress, User, Session, Job,
  InbodyDetail, RoutineDetail, TodayRoutine, CoachChatMessage, CoachChatResponse,
  SessionSegmentation, PoseLandmark, PhotoCropBox } from '../../shared/contracts';

export const API_URL = (process.env.EXPO_PUBLIC_API_BASE_URL || 'http://10.0.2.2:8000/api/v1').replace(/\/$/, '');
const POD_URL = process.env.EXPO_PUBLIC_POD_BASE_URL?.replace(/\/$/, '');
export type MobileConfig = { auth_mode: 'demo'; photo_pipeline: 'storage' | 'pod'; max_upload_bytes: number; inbody_max_files: number; local_demo?: boolean };
export type PhotoFile = { uri: string; width: number; height: number };
export type LocalPhoto = PhotoFile & { landmarks: PoseLandmark[]; basis: 'TORSO' | 'HIP_KNEE'; area: number; source: 'CAPTURE' | 'UPLOAD' };
export type Completion = { month_routine_id: string; day_order: number; cycle_no: number; feedback_text?: null };
export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}
export const errorMessage = (error: unknown) => error instanceof Error ? error.message : '잠시 후 다시 시도해주세요.';

export async function request<T>(path: string, init: RequestInit = {}, signal?: AbortSignal, anonymous = false): Promise<T> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  const timeout = setTimeout(abort, 120_000);
  try {
    const headers = new Headers(init.headers);
    if (!anonymous) {
      const id = await identity.get();
      if (!id) throw new ApiError(401, 'NO_LOCAL_USER', '홈에서 연결을 다시 확인해주세요.');
      headers.set('X-User-Id', id);
    }
    const response = await fetch(`${API_URL}${path}`, { ...init, headers, signal: controller.signal });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new ApiError(response.status, data.error?.code || 'HTTP_ERROR', data.error?.message || `요청을 처리하지 못했어요. (${response.status})`);
    }
    return response.status === 204 ? undefined as T : response.json() as Promise<T>;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (controller.signal.aborted) throw new Error(signal?.aborted ? '작업이 취소됐어요.' : '연결 시간이 초과됐어요. 다시 확인해주세요.');
    throw new Error('서버에 연결하지 못했어요. 네트워크 연결을 확인해주세요.');
  } finally { clearTimeout(timeout); signal?.removeEventListener('abort', abort); }
}
const json = (method: string, body?: unknown): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
export function appendFile(form: FormData, key: string, file: PhotoFile) {
  // React Native's FormData streams a local URI; never base64 the body photos.
  form.append(key, { uri: file.uri, name: 'photo.jpg', type: 'image/jpeg' } as unknown as Blob);
}

let userLookup: Promise<User> | null = null;
async function ensureUser(): Promise<User> {
  if (userLookup) return userLookup;
  const lookup = (async () => {
    if (await identity.get()) {
      try { return await request<User>('/users/me'); }
      catch (error) { if (!(error instanceof ApiError) || error.status !== 404) throw error; await identity.clear(); }
    }
    const user = await request<User>('/users', json('POST'), undefined, true);
    await identity.set(user.user_id); return user;
  })();
  userLookup = lookup;
  try { return await lookup; } finally { if (userLookup === lookup) userLookup = null; }
}

export const api = {
  sample: () => request<Session>('/local/sample', json('POST')),
  config: (signal?: AbortSignal) => request<MobileConfig>('/mobile/config', {}, signal, true),
  ensureUser,
  async active() {
    try { return await request<ActiveSession>('/sessions/active'); }
    catch (error) { if (error instanceof ApiError && error.code === 'NO_ACTIVE_SESSION') return null; throw error; }
  },
  createSession: () => request<Session>('/sessions', json('POST')),
  archive: (id: string) => request<Session>(`/sessions/${id}/archive`, json('POST')),
  deleteUser: () => request<void>('/users/me', json('DELETE')),
  criteria: () => request<import('./pose-score').PoseCriteria>('/pose-criteria', {}, undefined, true),
  async photos(id: string, reference: LocalPhoto, user: LocalPhoto, scores: { pose_similarity: number; framing_score: number; facing_delta: number; oks: number }, mode: 'full' | 'quick', config: MobileConfig, signal?: AbortSignal) {
    if (config.photo_pipeline === 'pod' && !POD_URL) throw new Error('사진 처리 서버 주소가 설정되지 않았어요. EXPO_PUBLIC_POD_BASE_URL을 확인해주세요.');
    for (const [kind, photo] of [['reference', reference], ['user', user]] as const) {
      const form = new FormData();
      if (config.photo_pipeline === 'storage') appendFile(form, 'file', photo);
      form.append('pose_landmarks', JSON.stringify(photo.landmarks));
      form.append('pose_scale_basis', reference.basis);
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
      await request(`/sessions/${id}/photos/${kind}`, { method: 'POST', body: form }, signal);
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
        const response = await fetch(`${POD_URL}/upload`, { method: 'POST', headers: { 'X-Upload-Token': token }, body: form, signal: controller.signal });
        const data = await response.json();
        if (response.ok || (response.status === 409 && data.error?.code === 'ANALYSIS_IN_PROGRESS')) return;
        if (response.status === 401 && attempt === 0) continue;
        throw new ApiError(response.status, data.error?.code, data.error?.message || '사진 전송을 다시 시도해주세요.');
      } finally { clearTimeout(timer); signal.removeEventListener('abort', cancel); }
    }
  },
  start: (id: string, mode: 'full' | 'quick', signal: AbortSignal, force = false) => request(`/sessions/${id}/analysis?mode=${mode}&force=${force}`, json('POST'), signal),
  progress: (id: string, signal?: AbortSignal) => request<AnalysisProgress>(`/sessions/${id}/analysis/progress`, {}, signal),
  analysis: (id: string, signal?: AbortSignal) => request<AnalysisResult>(`/sessions/${id}/analysis`, {}, signal),
  segmentation: (id: string) => request<SessionSegmentation>(`/sessions/${id}/segmentation`),
  photo: (id: string, kind: string) => request<{ signed_url?: string; crop_box?: PhotoCropBox }>(`/sessions/${id}/photos/${kind}`),
  job: (id: string, signal?: AbortSignal) => request<Job>(`/jobs/${id}`, {}, signal),
  jobs: (id: string, signal?: AbortSignal) => request<{ items: Job[] }>(`/sessions/${id}/jobs`, {}, signal),
  async waitJob(id: string, signal?: AbortSignal) {
    return poll(() => api.job(id, signal), job => {
      if (job.status === 'FAILED') throw new Error('처리에 실패했어요. 입력 내용을 확인하고 다시 시도해주세요.');
      return job.status === 'DONE';
    }, { signal });
  },
  inbodies: (id: string) => request<{ inbody_id: string; status: string }[]>(`/sessions/${id}/inbody`),
  async uploadInbody(id: string, files: PhotoFile[], signal?: AbortSignal) {
    const form = new FormData(); files.forEach(f => appendFile(form, 'files', f));
    return request<{ inbody_id: string; job_id: string }>(`/sessions/${id}/inbody`, { method: 'POST', body: form }, signal);
  },
  inbody: (id: string, signal?: AbortSignal) => request<InbodyDetail>(`/inbody/${id}`, {}, signal),
  patchInbody: (id: string, body: unknown) => request(`/inbody/${id}`, json('PATCH', body)),
  deleteInbody: (id: string) => request(`/inbody/${id}`, json('DELETE')),
  createRoutine: (id: string, days: number, signal?: AbortSignal) => request<{ job_id: string }>(`/sessions/${id}/routines`, json('POST', { exercise_days_per_week: days }), signal),
  routine: (id: string, signal?: AbortSignal) => request<RoutineDetail>(`/sessions/${id}/routines/active`, {}, signal),
  today: (id: string) => request<TodayRoutine>(`/sessions/${id}/routines/today`),
  complete: (id: string, body: Completion) => request(`/sessions/${id}/workout-logs`, json('POST', body)),
  logs: (id: string) => request<{ workout_log_id: string; completed_at: string; cycle_no: number }[]>(`/sessions/${id}/workout-logs`),
  revisions: (id: string) => request<{ routine_revision_id: string; interpretation: string | null; created_at: string }[]>(`/sessions/${id}/revisions`),
  coach: (id: string, messages: CoachChatMessage[], signal?: AbortSignal) => request<CoachChatResponse>(`/sessions/${id}/coach-chat`, json('POST', { messages }), signal),
  applyCoach: (id: string, messages: CoachChatMessage[], signal?: AbortSignal) => request<{ no_change?: boolean }>(`/sessions/${id}/coach-chat/apply`, json('POST', { messages }), signal),
};
