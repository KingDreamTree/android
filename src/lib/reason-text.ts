// Server codes → Korean sentences. Pure (node --test).
// Exclusion reasons come from the backend InvalidReason enum (+ NOT_DETECTED); wording follows the backend's own
// user messages (worker/handlers/vlm.py _LIMIT_MESSAGE) in the app's 해요체.

const HANGUL = /[가-힣]/;
/** An all-caps code such as "MOSTLY_CLOTHING" (never shown as is). */
export const isCode = (text: string) => /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/.test(text.trim());

export const EXCLUDED_REASON_TEXT: Readonly<Record<string, string>> = {
  MOSTLY_CLOTHING: '옷에 가려 비교에서 뺐어요',
  TOO_SMALL: '옷에 가려 윤곽이 충분히 보이지 않았어요',
  TOO_SMALL_RATIO: '사진에서 너무 작게 나와 비교하기 어려웠어요',
  TRUNCATED: '사진에서 잘려 전체 모양을 확인할 수 없었어요',
  NOT_DETECTED: '사진에서 찾지 못했어요',
  NOT_COMPARABLE: '비교 대상 부위가 아니에요',
};
export const EXCLUDED_REASON_FALLBACK = '이번 비교에서는 뺐어요';

/** Reason for a part left out of the comparison: a Korean server sentence wins; codes are translated. */
export function excludedReasonText(reason: string | null | undefined): string {
  const raw = (reason ?? '').trim();
  if (!raw) return EXCLUDED_REASON_FALLBACK;
  if (HANGUL.test(raw)) return raw;
  return EXCLUDED_REASON_TEXT[raw] ?? EXCLUDED_REASON_FALLBACK;
}

/** Which photo the reason is about (backend side = USER | REFERENCE). */
export function photoSideText(side: string | null | undefined): string | null {
  return side === 'USER' ? '현재 사진' : side === 'REFERENCE' ? '목표 사진' : null;
}

/** Any free text that might be a bare code: translate known codes, hide unknown ones behind a neutral phrase. */
export function readableReason(text: string | null | undefined, fallback = EXCLUDED_REASON_FALLBACK): string | null {
  const raw = (text ?? '').trim();
  if (!raw) return null;
  if (!isCode(raw)) return raw;
  return EXCLUDED_REASON_TEXT[raw] ?? fallback;
}
