/**
 * Motion tokens. Timings target a 120Hz panel (Galaxy S23): short, decelerating entrances; nothing over 500ms
 * except one-shot data reveals (score ring, count-up) that tell the user "this number was just computed".
 * Rules (design-system/README.md §모션):
 * - animate transform/opacity only; never setState per frame
 * - loops pause when the screen is blurred, the app is backgrounded, or reduced motion is on
 * - reduced motion: no translation/scale/loops; opacity fades are kept but shortened
 */
import { Easing } from 'react-native-reanimated';

export const duration = {
  /** press feedback, toggles */ instant: 100,
  /** chevrons, small state changes */ fast: 160,
  /** default enter / exit */ base: 240,
  /** larger surfaces, sheets, page-level content */ slow: 360,
  /** hero / intro elements */ emphasized: 480,
  /** progress bar fill */ progress: 600,
  /** count-up numbers */ count: 900,
  /** score ring drawing */ ring: 1100,
  /** one breath of a pulse loop (half cycle) */ pulse: 900,
  /** reduced-motion replacement for any fade */ reduced: 120,
} as const;

/** Material 3-style curves. `standard` for state changes, `decelerate` for things entering, `accelerate` for leaving. */
export const easing = {
  standard: Easing.bezier(0.2, 0, 0, 1),
  decelerate: Easing.bezier(0.05, 0.7, 0.1, 1),
  accelerate: Easing.bezier(0.3, 0, 0.8, 0.15),
  /** the web landing's reveal curve (cubic-bezier(.2,.8,.2,1)) — keeps the brand feel consistent */
  brand: Easing.bezier(0.2, 0.8, 0.2, 1),
  linear: Easing.linear,
  inOut: Easing.inOut(Easing.quad),
} as const;

/** Springs for things the finger touches. Critically damped-ish so nothing wobbles on a 120Hz screen. */
export const spring = {
  /** button / card press */ press: { damping: 20, stiffness: 380, mass: 0.6 },
  /** chips, toggles, tab indicator */ snappy: { damping: 22, stiffness: 260, mass: 0.8 },
  /** sheets, larger surfaces */ gentle: { damping: 24, stiffness: 180, mass: 1 },
  /** celebratory pop (completion check) — one small overshoot */ bouncy: { damping: 12, stiffness: 220, mass: 0.8 },
} as const;

/** Distances and scales. */
export const motionScale = {
  /** entering content rises this far (dp) */ enterOffset: 12,
  /** pressed scale for buttons / cards */ pressed: 0.97,
  /** pressed scale for large cards */ pressedLarge: 0.985,
  /** pulse loop scale peak */ pulsePeak: 1.06,
  /** bounce loop height (dp) */ bounceHeight: 6,
} as const;

/** Lists: each item starts this much later than the previous one, up to `staggerMax` items (then together). */
export const stagger = { step: 50, max: 8 } as const;
