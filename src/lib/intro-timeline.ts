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

/**
 * Floor crack: a photoreal impact-crack image (transparent WebP, 1536×576, from a 2048×768 master) laid on
 * the floor under the wordmark. Which variant ships is chosen in src/components/IntroCrack.tsx (one require).
 * The image's impact point (impact.x, impact.y as fractions of the image) sits on the contact point:
 * screen centre + contactOffsetY (just under the glyph baseline, the centre of the contact shadow).
 * Reveal: an elliptical soft mask (rx:ry = 3:1) centred on the impact point grows from 0 to mask.rx/ry; its
 * last `feather` fraction fades out, so the edge of the reveal is soft and the cracks seem to run outward.
 */
export const CRACK_IMAGE = {
  width: 420, aspect: 576 / 1536,
  impact: { x: 0.5, y: 0.37 },
  contactOffsetY: 22,
  /** final mask radii (dp): the fully opaque part (1 - feather) covers the whole image from the impact point */
  mask: { rx: 470, ry: 157, feather: 0.2 },
  /** the floor right around the cracks darkens slightly (revealed with them) */ shade: { rx: 190, ry: 46, opacity: 0.14 },
  /** 4 tiny concrete chips hop out low and vanish */ dust: [
    { x: -9, dx: -30, h: 8, size: 1.6 }, { x: -4, dx: -15, h: 5, size: 1.2 }, { x: 6, dx: 19, h: 7, size: 1.4 }, { x: 11, dx: 33, h: 4.5, size: 1.2 },
  ],
} as const;

/** Full (first launch) 1.7s: darkness → lift → landing (haptic, shake, cracks) → FIT fills with Yellow → tagline. */
export const FULL = {
  total: 1700,
  // 0–300 darkness: texture + vignette fade in, wordmark (all white, = the splash) lifts (scale 1→1.04, y 0→-10dp)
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
  // crack 620: layer opacity 0 → peakOpacity (instant, with the haptic); 620–820 mask radius 0 → 100%
  //   (fast start, soft end); 820–940 settles peakOpacity → opacity (a brief brighter moment);
  //   620–940 dust; 1100–1700 fades to restOpacity (sinks into the texture), then leaves with the intro.
  crack: { start: 620, reveal: { duration: 200, curve: CURVE.decelerate }, peakOpacity: 1, opacity: 0.95, settleDuration: 120, dustDuration: 320, fadeStart: 1100, fadeDuration: 600, restOpacity: 0.35, fadeCurve: CURVE.standard },
  // 680–1040 FIT fills with Yellow 500 from the bottom up (1024-unit splash canvas; FIT ink spans y 439–585).
  //   A Yellow rect clipped to the FIT glyphs moves its top edge from fromY (below the ink) to toY (above it);
  //   its top `feather` units fade from transparent (≈3dp soft edge). Ends exactly on the brand colours.
  //   highlight: a thin Yellow 100 line riding the fill front, opacity sin(π·progress)·highlightOpacity.
  fill: { start: 680, duration: 360, fromY: 590, toY: 422, feather: 14, highlightOpacity: 0.6, curve: CURVE.settle },
  // 1100–1450 tagline (after the fill), held until 1700
  tagline: { start: 1100, duration: 350, translateY: 6, curve: CURVE.decelerate },
} as const;

/** Short (returning launch) 280ms: darkness, a 3dp micro settle and the FIT fill. No haptic, shake or cracks. */
export const SHORT = {
  total: 280,
  dark: { start: 0, duration: 200, textureOpacity: 0.35, vignetteOpacity: 1, curve: CURVE.standard },
  settle: { up: { duration: 90, translateY: -3, curve: CURVE.rise }, down: { duration: 130, translateY: 0, curve: CURVE.settle } },
  fill: { start: 40, duration: 240, curve: CURVE.settle },
} as const;

/** Reduced motion: fades only. FIT turns yellow by a 200ms crossfade (no movement). */
export const REDUCED = {
  full: { total: 600, dark: { duration: 300 }, fill: { start: 100, duration: 200 }, tagline: { start: 300, duration: 300 } },
  short: { total: 200, dark: { duration: 120 }, fill: { start: 0, duration: 200 } },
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
