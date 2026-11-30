// Tips rotated on the waiting screens (analysis, routine generation). General guidance only — no user data.
export const WAIT_TIPS = [
  '운동 전 5분만 가볍게 몸을 데워도 부상 위험이 줄어요.',
  '다음 비교 사진은 같은 조명·같은 자세로 찍으면 더 정확해요.',
  '근육은 쉬는 동안 자라요. 같은 부위는 하루 이상 쉬어주세요.',
  '세트 사이에는 호흡을 고르는 데 집중해보세요.',
  '물은 운동 전후로 나눠서 충분히 마셔주세요.',
] as const;
/** Tip shown at a given rotation tick (wraps around; negative or fractional ticks are safe). */
export function tipAt(tick: number, tips: readonly string[] = WAIT_TIPS): string {
  if (!tips.length) return '';
  const i = Math.floor(Math.abs(tick)) % tips.length;
  return tips[i];
}
export const TIP_INTERVAL_MS = 5000;
