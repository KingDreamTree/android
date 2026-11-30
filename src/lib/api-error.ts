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

// RN's own fetch rejects a connection failure with TypeError('Network request failed'). Expo SDK 58's global
// fetch (expo/fetch) rejects with a plain Error whose message is 'fetch failed: java.net.ConnectException: ...'.
// Both mean "no response"; anything else (bad FormData, JSON parse...) is a real bug and keeps its own cause.
const CONNECTION_FAILURE = /^fetch failed|ConnectException|UnknownHostException|SocketTimeoutException|SocketException|SSLHandshakeException|SSLException/i;
export function isConnectionFailure(error: unknown): boolean {
  if (error instanceof TypeError) return true;
  return error instanceof Error && CONNECTION_FAILURE.test(error.message);
}

export async function toApiError(response: Response): Promise<ApiError> {
  const data = await response.json().catch(() => ({}));
  const message = data.error?.message || (Array.isArray(data.detail) ? data.detail.map((item: { msg?: string }) => item.msg).join(' · ') : `요청을 처리하지 못했어요. (${response.status})`);
  return new ApiError(response.status, data.error?.code || 'HTTP_ERROR', message, data.error?.detail ?? data.detail);
}
