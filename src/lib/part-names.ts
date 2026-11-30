// Body-part keys (Sapiens2 class_name) → Korean. Pure (node --test).
// Source: backend body_part master seed (KingDreamTree-Backend docs/db-design-v4.md, name_ko column), with the app's
// display wording (위팔 → 상완, 팔뚝 → 전완) applied. Server name_ko wins when it is available.
import { displayPartName } from './analysis-format.ts';

export const PART_NAMES_KO: Readonly<Record<string, string>> = {
  // comparable parts (is_comparable = true)
  Torso: '몸통',
  Left_Upper_Arm: '왼팔 상완', Left_Lower_Arm: '왼팔 전완', Right_Upper_Arm: '오른팔 상완', Right_Lower_Arm: '오른팔 전완',
  Left_Upper_Leg: '왼쪽 허벅지', Left_Lower_Leg: '왼쪽 종아리', Right_Upper_Leg: '오른쪽 허벅지', Right_Lower_Leg: '오른쪽 종아리',
  // other classes that can still appear in free text
  Left_Hand: '왼손', Right_Hand: '오른손', Left_Foot: '왼발', Right_Foot: '오른발', Face_Neck: '얼굴·목', Hair: '머리카락',
  Left_Shoe: '왼쪽 신발', Right_Shoe: '오른쪽 신발', Left_Sock: '왼쪽 양말', Right_Sock: '오른쪽 양말',
  Upper_Clothing: '상의', Lower_Clothing: '하의', Apparel: '의류', Eyeglass: '안경', Background: '배경',
  Upper_Lip: '윗입술', Lower_Lip: '아랫입술', Upper_Teeth: '윗니', Lower_Teeth: '아랫니', Tongue: '혀',
  // inbody segments
  LEFT_ARM: '왼팔', RIGHT_ARM: '오른팔', TRUNK: '몸통', LEFT_LEG: '왼쪽 다리', RIGHT_LEG: '오른쪽 다리',
};
export const UNKNOWN_PART = '기타 부위';

const HANGUL = /[가-힣]/;
/** Looks like an internal key: "Left_Upper_Arm", "Torso", "LEFT_ARM" (ASCII letters/underscores only). */
const KEY = /^[A-Za-z]+(?:_[A-Za-z]+)*$/;

/**
 * Korean name for a part key. Order: server name_ko (from analysis parts / body-parts) → static map →
 * already-Korean text as is → "기타 부위" for any other internal key. Never returns the raw key.
 */
export function partNameKo(key: string | null | undefined, known: ReadonlyArray<{ class_name: string; name_ko?: string | null }> = []): string {
  const raw = (key ?? '').trim();
  if (!raw) return UNKNOWN_PART;
  const server = known.find(p => p.class_name === raw)?.name_ko?.trim();
  if (server) return displayPartName(server);
  if (PART_NAMES_KO[raw]) return PART_NAMES_KO[raw];
  if (HANGUL.test(raw)) return displayPartName(raw);
  return KEY.test(raw) ? UNKNOWN_PART : raw;
}

/** Distinct Korean names for a list of keys (left/right keys that map to the same name collapse). */
export function partNamesKo(keys: ReadonlyArray<string>, known: ReadonlyArray<{ class_name: string; name_ko?: string | null }> = []): string[] {
  return [...new Set(keys.map(k => partNameKo(k, known)))];
}

/**
 * Free text from the server (goal, load basis, muscle group) with any embedded part key replaced by Korean.
 * Only underscore keys and the known single-word keys are touched, so ordinary English (e.g. "RIR") stays.
 */
export function localizePartKeys(text: string | null | undefined, known: ReadonlyArray<{ class_name: string; name_ko?: string | null }> = []): string {
  if (!text) return '';
  return text.replace(/\b[A-Za-z]+(?:_[A-Za-z]+)+\b|\b(?:Torso|Hair|Apparel|Eyeglass|Tongue|Background)\b/g, match => partNameKo(match, known));
}
