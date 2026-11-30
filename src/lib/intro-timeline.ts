// Brand intro timeline — the single source for the app animation and the demo-video (HTML/GSAP) reproduction.
// Pure data (node --test). Times in ms from the first frame; curves are CSS cubic-bezier control points.

export type Bezier = readonly [number, number, number, number];
export const CURVE = {
  /** slow rise, lands softly at the top */ rise: [0.16, 1, 0.3, 1],
  /** falling under gravity: accelerates into the contact */ fall: [0.55, 0, 1, 0.45],
  /** short firm settle after contact (no overshoot) */ settle: [0.2, 0, 0, 1],
  /** standard state change */ standard: [0.4, 0, 0.2, 1],
  /** content appearing */ decelerate: [0.05, 0.7, 0.1, 1],
} as const satisfies Record<string, Bezier>;

/** Full (first launch) ≈ 1.6s: darkness → landing → light sweep → tagline. */
export const FULL = {
  total: 1600,
  // 0–300 darkness: texture + vignette fade in, wordmark lifts (scale 1→1.04, y 0→-10dp)
  dark: { start: 0, duration: 300, textureOpacity: 0.35, vignetteOpacity: 1, curve: CURVE.standard },
  lift: { start: 0, duration: 300, translateY: -10, scale: 1.04, curve: CURVE.rise },
  // 300–620 fall to a 2dp / 0.995 squash, contact at 620, 620–780 settle to rest
  fall: { start: 300, duration: 320, translateY: 2, scale: 0.995, curve: CURVE.fall },
  contact: 620,
  settle: { start: 620, duration: 160, translateY: 0, scale: 1, curve: CURVE.settle },
  // contact shadow under the wordmark: builds while falling, spikes on contact, fades back
  shadow: { buildStart: 300, buildDuration: 320, buildOpacity: 0.35, spikeDuration: 60, spikeOpacity: 0.6, spikeScaleX: 1.15, fadeDuration: 400, restOpacity: 0.25 },
  // screen shake on contact: 3 steps, ≤120ms total, 2.5dp max
  shake: { start: 620, steps: [{ y: 2.5, duration: 30 }, { y: -1.5, duration: 40 }, { y: 0, duration: 50 }] },
  // 860–1340 light sweeps left → right once (1024-unit splash canvas; glyph ink spans x 192–832).
  //   band: clipped to the glyphs. Warm white core (Yellow 100 @ coreOpacity) with Yellow 500 shoulders
  //   (@ edgeOpacity) so it reads on the white RE and on the yellow FIT; transparent at both ends.
  //   bloom: unclipped soft vertical glow travelling with the band, opacity sin(π·progress)·bloomOpacity.
  //   fromX + width < 192, so on the first frame the band is outside the ink and the bloom is at 0.
  sweep: { start: 860, duration: 480, fromX: 20, toX: 880, width: 160, coreOpacity: 0.85, edgeOpacity: 0.6, bloomWidth: 300, bloomHeight: 480, bloomOpacity: 0.13, curve: CURVE.standard },
  // 1300–1600 tagline
  tagline: { start: 1300, duration: 300, translateY: 6, curve: CURVE.decelerate },
} as const;

/** Short (returning launch) ≈ 220ms: texture/vignette fade and a micro settle. No haptic, no shake, no sweep. */
export const SHORT = {
  total: 220,
  dark: { start: 0, duration: 200, textureOpacity: 0.35, vignetteOpacity: 1, curve: CURVE.standard },
  settle: { up: { duration: 90, translateY: -3, curve: CURVE.rise }, down: { duration: 130, translateY: 0, curve: CURVE.settle } },
} as const;

/** Reduced motion: fades only. */
export const REDUCED = {
  full: { total: 450, dark: { duration: 300 }, tagline: { start: 150, duration: 300 } },
  short: { total: 120, dark: { duration: 120 } },
  curve: CURVE.standard,
} as const;

/** Leaving (content ready): veil fades out; full also grows the wordmark 4% (not under reduced motion). */
export const LEAVE = { full: 260, short: 160, scale: 1.04, curve: [0.3, 0, 0.8, 0.15] as Bezier };

export function introLength(mode: 'full' | 'short', reduced: boolean): number {
  if (mode === 'short') return reduced ? REDUCED.short.total : SHORT.total;
  return reduced ? REDUCED.full.total : FULL.total;
}
/** The "still waiting" spinner only after the intro itself plus a grace period, never during the animation. */
export const slowSpinnerAfter = (mode: 'full' | 'short', reduced: boolean) => introLength(mode, reduced) + 900;
