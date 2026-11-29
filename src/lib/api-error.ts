// Platform-independent API errors. No React Native imports: tests run this in Node.
export class ApiError extends Error {
  status: number; code: string; detail: unknown;
  constructor(status: number, code: string, message: string, detail?: unknown) { super(message); this.status = status; this.code = code; this.detail = detail; }
}
// The request never got a response (offline, DNS, timeout). Stored login data stays as-is.
export class NetworkError extends Error {}
// The OS secure storage rejected a read/write. The previous login state is kept.
export class StorageError extends Error {}
export const storageMessage = '로그인 정보를 저장하지 못했어요. 잠시 후 다시 시도해주세요.';

export const networkMessage = '서버에 연결하지 못했어요. 네트워크 연결을 확인해주세요.';

export async function toApiError(response: Response): Promise<ApiError> {
  const data = await response.json().catch(() => ({}));
  const message = data.error?.message || (Array.isArray(data.detail) ? data.detail.map((item: { msg?: string }) => item.msg).join(' · ') : `요청을 처리하지 못했어요. (${response.status})`);
  return new ApiError(response.status, data.error?.code || 'HTTP_ERROR', message, data.error?.detail ?? data.detail);
}
