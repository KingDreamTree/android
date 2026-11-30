/**
 * RE:FIT design tokens — team Figma design system ("디자인 시스템(컬러)") is the source of truth.
 * Scales are copied verbatim from Figma. Values marked "app extension" are not in Figma; they fill
 * gaps a dark mobile UI needs (an extra surface step, AA-corrected text tints) and are documented in
 * design-system/README.md.
 */
import type { ViewStyle } from 'react-native';

/** Figma Yellow scale (900 → 0). Yellow 500 is the brand primary. */
export const yellow = {
  900: '#3D2B00', 800: '#735800', 700: '#A68500', 600: '#D9B518', 500: '#FFE250',
  400: '#FFE752', 300: '#FFEB80', 200: '#FFF5B3', 100: '#FFFCE0', 0: '#FFFFFF',
} as const;

/** Figma Gray scale (900 → 0) plus two app-extension steps (850, 750) used for dark surfaces and hairlines. */
export const gray = {
  900: '#222222', /** app extension: card surface between 900 and 800 */ 850: '#2D2D2D', 800: '#3B3B3B',
  /** app extension: hairline on cards */ 750: '#444444', 700: '#555555', 600: '#707070', 500: '#8E8E8E',
  400: '#B0B0B0', 300: '#CCCCCC', 200: '#E2E2E2', 100: '#F4F4F4', 0: '#FFFFFF',
} as const;

/** Figma "White" (text on dark) and semantic colors. */
export const white = '#F6F6F6';
export const semantic = { yellow: '#FFC646', green: '#4BC27D', red: '#E52F28', blue: '#198DD5' } as const;

/**
 * Status roles. `base` is the Figma semantic color (borders, icons, badge dots).
 * `text` is what goes on dark surfaces as body text: green/yellow pass AA as-is;
 * red/blue fail AA on #222222 (3.61 / 4.40), so their text uses AA-corrected tints.
 * `surface` is the tinted container background.
 */
export const status = {
  success: { base: semantic.green, text: semantic.green, surface: '#20362A' },
  warning: { base: semantic.yellow, text: semantic.yellow, surface: yellow[900] },
  danger: { base: semantic.red, /** AA on #222222: 7.9 */ text: '#FF9C95', surface: '#382A29' },
  info: { base: semantic.blue, /** AA on #222222: 8.4 */ text: '#7CC4F2', surface: '#1A2F40' },
} as const;
export type StatusTone = keyof typeof status;

/** Role tokens: screens should reach for these, not raw scale steps. */
export const surface = {
  /** screen background */ base: gray[900],
  card: gray[850],
  /** chips, tracks, image placeholders, secondary buttons */ raised: gray[800],
  /** selected / in-progress card: Yellow 500 at 6% over the card surface — a whisper of warmth, never a yellow box (app extension) */ selected: '#3A382F',
  accent: yellow[500],
} as const;
export const text = {
  primary: white,
  /** Gray 400 — secondary copy, inactive tab labels */ secondary: gray[400],
  /** Gray 500 — captions and icons on #222222 only (4.86:1); not for body text on cards */ tertiary: gray[500],
  placeholder: gray[400],
  accent: yellow[500],
  onAccent: gray[900],
  inverse: gray[900],
} as const;
export const border = {
  subtle: gray[750],
  /** soft white highlight edge for raised surfaces (replaces decorative yellow outlines) */ highlight: 'rgba(255, 255, 255, 0.07)',
  /** inputs */ strong: gray[700],
  accent: yellow[500],
} as const;

/**
 * Flat, backwards-compatible palette used across screens (`colors.ink`, `colors.accent` …).
 * Every value resolves to a Figma token or a documented app extension above.
 */
export const colors = {
  bg: surface.base,
  surface: surface.card,
  raised: surface.raised,
  selected: surface.selected,
  ink: text.primary,
  muted: text.secondary,
  subtle: text.tertiary,
  placeholder: text.placeholder,
  line: border.subtle,
  hairlight: border.highlight,
  lineStrong: border.strong,
  accent: yellow[500],
  dark: gray[900],
  white: gray[0],
  onAccent: text.onAccent,
  danger: status.danger.text,
  warning: status.warning.text,
  success: status.success.text,
  info: status.info.text,
  dangerBase: status.danger.base,
  warningBase: status.warning.base,
  successBase: status.success.base,
  infoBase: status.info.base,
  successSurface: status.success.surface,
  warningSurface: status.warning.surface,
  dangerSurface: status.danger.surface,
  infoSurface: status.info.surface,
} as const;

/** 4-pt spacing scale. */
export const spacing = { xxs: 4, xs: 8, sm: 12, md: 16, lg: 20, xl: 24, xxl: 32 } as const;

/**
 * Corner radius. Role names follow the Figma components; the size keys stay for existing call sites.
 * card 16 · DAY card 20 · input/button 12 · chip/pill 24.
 */
export const radius = {
  xs: 8, sm: 12, md: 14, lg: 16, xl: 20, pill: 24,
  control: 12, card: 16, dayCard: 20, chip: 24, full: 999,
} as const;

/**
 * Elevation on a dark UI: depth comes mostly from the surface steps (base → card → raised).
 * Shadows are soft and only used for floating layers (sheets, FAB, toasts). `glow` reproduces the
 * Figma AI_Button / start_button yellow glow. RN 0.88 (new architecture) renders `boxShadow` on Android.
 */
export const elevation = {
  0: {},
  /** cards that float above a photo or gradient */ 1: { boxShadow: '0px 2px 8px rgba(0, 0, 0, 0.28)' },
  /** hero cards: soft, wide, downward — depth without a coloured edge */ hero: { boxShadow: '0px 10px 28px rgba(0, 0, 0, 0.38)' },
  /** bottom sheets, sticky footers */ 2: { boxShadow: '0px -4px 20px rgba(0, 0, 0, 0.36)' },
  /** dialogs, toasts */ 3: { boxShadow: '0px 12px 32px rgba(0, 0, 0, 0.45)' },
  glow: { boxShadow: '0px 0px 18px rgba(255, 226, 80, 0.45)' },
} as const satisfies Record<string, ViewStyle>;

/** Minimum touch target (dp). */
export const touchTarget = 48;
