/**
 * Typography tokens — Figma "디자인 시스템(타이포)": Pretendard, line-height 150%, letter-spacing -3%.
 * Figma sizes are for the web (Hero 50 / Heading1 38). On a 360dp-wide phone they are scaled down while the
 * ratios between steps stay close: hero 32 · heading1 28 · heading2 22 · subheading 18 · body1 16 · body2 14 · caption 12.
 */
import type { TextStyle } from 'react-native';

/** Bundled fonts (assets/fonts, loaded in App.tsx). Android does not synthesize weights for custom fonts, so each weight is its own family. */
export const fonts = {
  regular: 'Pretendard-Regular',
  medium: 'Pretendard-Medium',
  semibold: 'Pretendard-SemiBold',
  bold: 'Pretendard-Bold',
  /** 이사만루체 — wordmark only */ brand: 'GongGothic-Bold',
} as const;

export const fontAssets = {
  [fonts.regular]: require('../../assets/fonts/Pretendard-Regular.otf'),
  [fonts.medium]: require('../../assets/fonts/Pretendard-Medium.ttf'),
  [fonts.semibold]: require('../../assets/fonts/Pretendard-SemiBold.otf'),
  [fonts.bold]: require('../../assets/fonts/Pretendard-Bold.otf'),
  [fonts.brand]: require('../../assets/fonts/GongGothic-Bold.ttf'),
};

/**
 * fontWeight → Pretendard family. fontWeight itself is reset so Android does not fake-bold an already bold face.
 * Figma weights: Bold (700) · Medium (500) · Light (300).
 * - 700/800/900/bold → Bold
 * - 600 → SemiBold (kept for existing emphasis; not a Figma weight)
 * - 500 → Medium
 * - 100–400/normal → Regular. Figma "Light" is mapped to Regular on purpose: Light strokes thin out on a dark
 *   background at 12–16dp and lose AA legibility on S23-class OLED panels.
 */
export function fontFor(weight: TextStyle['fontWeight']): Pick<TextStyle, 'fontFamily' | 'fontWeight'> {
  const w = String(weight ?? '400');
  const family = ['700', '800', '900', 'bold'].includes(w) ? fonts.bold
    : w === '600' ? fonts.semibold
    : w === '500' ? fonts.medium
    : fonts.regular;
  return { fontFamily: family, fontWeight: 'normal' };
}

/** Figma rule: line-height 150%, letter-spacing -3%. */
const step = (size: number) => ({ fontSize: size, lineHeight: Math.round(size * 1.5), letterSpacing: Math.round(size * -0.03 * 100) / 100 });
export const typeScale = {
  hero: step(32),
  heading1: step(28),
  heading2: step(22),
  subheading: step(18),
  body1: step(16),
  body2: step(14),
  caption: step(12),
} as const;
export type TypeStep = keyof typeof typeScale;
export type TypeWeight = 'bold' | 'medium' | 'regular';

const family: Record<TypeWeight, string> = { bold: fonts.bold, medium: fonts.medium, regular: fonts.regular };

/** A complete text style for a Figma step + weight, e.g. `type('body1', 'medium')`. */
export function type(stepName: TypeStep, weight: TypeWeight = 'regular'): TextStyle {
  return { ...typeScale[stepName], fontFamily: family[weight], fontWeight: 'normal' };
}

/** Numbers in stats, scores, timers and counters keep their width while they change. */
export const numeric: Pick<TextStyle, 'fontVariant'> = { fontVariant: ['tabular-nums'] };

/**
 * App extension: large metric numerals (scores, counters). Tighter line-height than 150% because they stand alone.
 */
export const metric = {
  xl: { fontSize: 54, lineHeight: 62, letterSpacing: -1.6, fontFamily: fonts.bold, fontWeight: 'normal', fontVariant: ['tabular-nums'] },
  lg: { fontSize: 34, lineHeight: 40, letterSpacing: -1, fontFamily: fonts.bold, fontWeight: 'normal', fontVariant: ['tabular-nums'] },
  md: { fontSize: 22, lineHeight: 28, letterSpacing: -0.66, fontFamily: fonts.bold, fontWeight: 'normal', fontVariant: ['tabular-nums'] },
} as const satisfies Record<string, TextStyle>;
