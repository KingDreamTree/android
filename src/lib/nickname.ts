// Device-local nickname. The backend collects no nickname (docs/app-auth.md), so it lives on this device only,
// tied to the signed-in user_id. Pure apart from the injected store (node --test).

export const NICKNAME_KEY = 'nickname';
export const NICKNAME_MAX = 12;
export const DEFAULT_NAME = '카카오 회원';

/**
 * Korean, Latin letters, digits, spaces and . _ - only. Emoji are not allowed: Pretendard has no emoji glyphs,
 * so they would render in a different font and break the greeting's line height on S23.
 */
const ALLOWED = /^[가-힣ㄱ-ㅎㅏ-ㅣA-Za-z0-9 ._-]+$/;

export type NicknameCheck = { ok: true; value: string } | { ok: false; error: string };
export function validateNickname(input: string | null | undefined): NicknameCheck {
  const value = (input ?? '').replace(/\s+/g, ' ').trim();
  const length = Array.from(value).length;
  if (!length) return { ok: false, error: '닉네임을 입력해주세요.' };
  if (length > NICKNAME_MAX) return { ok: false, error: `닉네임은 ${NICKNAME_MAX}자까지 쓸 수 있어요.` };
  if (!ALLOWED.test(value)) return { ok: false, error: '한글, 영문, 숫자와 . _ - 만 쓸 수 있어요.' };
  return { ok: true, value };
}

export type StoredNickname = { userId: string; value: string };
type Store = { get<T>(key: string): Promise<T | null>; set(key: string, value: unknown): Promise<void>; remove(key: string): Promise<void> };

export function createNicknameStore(store: Store) {
  return {
    /** Only the nickname saved for this user (another account's never leaks). */
    async get(userId: string | null | undefined): Promise<string | null> {
      if (!userId) return null;
      const saved = await store.get<StoredNickname>(NICKNAME_KEY).catch(() => null);
      return saved && saved.userId === userId && validateNickname(saved.value).ok ? saved.value : null;
    },
    async set(userId: string, input: string): Promise<NicknameCheck> {
      const check = validateNickname(input);
      if (check.ok) await store.set(NICKNAME_KEY, { userId, value: check.value } satisfies StoredNickname);
      return check;
    },
    remove: () => store.remove(NICKNAME_KEY),
  };
}

/** "민지님, 2주차 루틴 진행 중" — without a nickname just the status. */
export function greeting(nickname: string | null | undefined, status: string): string {
  return nickname ? `${nickname}님, ${status}` : status;
}
export const displayName = (nickname: string | null | undefined) => nickname || DEFAULT_NAME;
