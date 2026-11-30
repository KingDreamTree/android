// Coach screen presentation helpers. Pure (node --test).

/** Quick questions shown before the first message (sent as the user's own words). */
export const QUICK_QUESTIONS = ['운동 강도가 조금 높았어요', '이 운동을 다른 동작으로 바꾸고 싶어요', '운동 중 불편한 부위가 있었어요'] as const;

/** Within `slack` dp of the bottom of a scroll view. */
export function isNearEnd(contentHeight: number, offsetY: number, viewportHeight: number, slack = 80): boolean {
  return contentHeight - (offsetY + viewportHeight) <= slack;
}

/**
 * A change line like "스쿼트 → 레그프레스" (or "->") split for the 시안 5 change card; anything else is plain text.
 * Only splits on the first arrow and only when both sides are non-empty.
 */
export function splitChange(what: string): { from: string; to: string } | { text: string } {
  const match = /^(.+?)\s*(?:→|->|⇒)\s*(.+)$/.exec(what.trim());
  return match && match[1].trim() && match[2].trim() ? { from: match[1].trim(), to: match[2].trim() } : { text: what.trim() };
}
