/**
 * Korean "keep-all" line breaking for display text (CSS `word-break: keep-all`).
 *
 * Android breaks Hangul between any two syllables ("약한 부/위"), and React Native exposes no keep-all option.
 * Inserting U+2060 WORD JOINER between letters of one 어절 removes those break opportunities, so a line can
 * only break at spaces (and the usual punctuation rules). WJ is a default-ignorable, zero-width character:
 * nothing is drawn, and an 어절 longer than the line still breaks (the layout falls back to a forced break),
 * so text never overflows.
 *
 * Joined: Hangul–Hangul and Hangul–ASCII letter/digit ("3회", "DAY1일") boundaries.
 * Untouched: spaces, newlines, punctuation, emoji, and runs without Hangul ("RE:FIT", "70", "4/12").
 * Display only — never apply to stored/compared strings, accessibility labels, inputs or selectable text.
 */
export const WORD_JOINER = '⁠';

const isHangul = (c: number) =>
  (c >= 0xac00 && c <= 0xd7a3) || // syllables
  (c >= 0x1100 && c <= 0x11ff) || // jamo
  (c >= 0x3130 && c <= 0x318f) || // compatibility jamo
  (c >= 0xa960 && c <= 0xa97f) || (c >= 0xd7b0 && c <= 0xd7ff); // jamo extended A/B
const isAsciiWord = (c: number) => (c >= 0x30 && c <= 0x39) || (c >= 0x41 && c <= 0x5a) || (c >= 0x61 && c <= 0x7a);
/** Letters that belong to the same 어절 as an adjacent Hangul syllable. */
export const isWordChar = (c: number) => isHangul(c) || isAsciiWord(c);
const joins = (a: number, b: number) => (isHangul(a) && isWordChar(b)) || (isWordChar(a) && isHangul(b));

const HANGUL_RE = /[ᄀ-ᇿ㄰-㆏ꥠ-꥿가-힣ힰ-퟿]/;
export const hasHangul = (text: string) => HANGUL_RE.test(text);

// Display strings repeat a lot (list rows, re-renders): cache the joined form. Bounded, cleared when full.
const CACHE_MAX = 800;
const cache = new Map<string, string>();

export function keepAll(text: string): string {
  if (text.length < 2 || !hasHangul(text)) return text;
  const hit = cache.get(text);
  if (hit !== undefined) return hit;
  let out = text[0];
  for (let i = 1; i < text.length; i += 1) {
    if (joins(text.charCodeAt(i - 1), text.charCodeAt(i))) out += WORD_JOINER;
    out += text[i];
  }
  if (cache.size >= CACHE_MAX) cache.clear();
  cache.set(text, out);
  return out;
}

/**
 * Edge of a string next to a sibling element inside one Text (`{a}<Text>b</Text>`): the boundary between the
 * spans is a break opportunity too. Joins when the string's edge letter is a word character.
 */
export function joinEdges(text: string, before: boolean, after: boolean): string {
  if (!text) return text;
  let out = text;
  if (before && isWordChar(text.charCodeAt(0)) && hasHangul(text)) out = WORD_JOINER + out;
  if (after && isWordChar(text.charCodeAt(text.length - 1)) && hasHangul(text)) out += WORD_JOINER;
  return out;
}

/** For tests / logs: the text as typed. */
export const stripJoiners = (text: string) => text.split(WORD_JOINER).join('');
