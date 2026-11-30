/**
 * Seeded procedural generator for the brand-intro floor cracks. Deterministic: the same seed always gives the
 * same shape. The app never runs it at launch — its output is baked into lib/intro-cracks.ts (CRACK_PATHS) and
 * a test keeps the two in sync. Pure (node --test).
 *
 * Model: cracks are drawn on a floor plane seen at a low angle, then squashed vertically (PERSPECTIVE) into
 * screen dp around the contact point (0, 0). Each crack is a zigzag of short segments whose heading wobbles
 * ±15–35° per segment around a base heading (real concrete cracks follow aggregate edges, so they kink, they do
 * not curve). Branches split off the middle of a main crack at an acute angle and are thinner.
 */
export type Pt = [number, number];
export type CrackPath = {
  /** screen dp relative to the contact point */
  points: Pt[];
  /** width (dp) at the first and last point; tapers in between */
  widthStart: number; widthEnd: number;
  /** for a branch: index of the parent main crack and the parent's drawn length (dp) where it splits off */
  parent?: number; parentAt?: number;
};

/** mulberry32: tiny seeded PRNG (uniform 0..1). */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const PERSPECTIVE = 0.42;
const DEG = Math.PI / 180;
const round = (v: number) => Math.round(v * 10) / 10;

export function polylineLength(pts: readonly (readonly [number, number])[]) {
  let sum = 0;
  for (let i = 1; i < pts.length; i += 1) sum += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return sum;
}

/** Zigzag on the floor plane from `start` (floor coords), heading `base` (deg, 0 = right, 90 = towards viewer). */
function zigzag(r: () => number, start: Pt, base: number, segments: number, minLen: number, maxLen: number, wobble: [number, number]): Pt[] {
  const pts: Pt[] = [start];
  let sign = r() < 0.5 ? -1 : 1;
  let [x, y] = start;
  for (let i = 0; i < segments; i += 1) {
    // Mostly alternate the kink direction (zigzag), sometimes keep it (irregular).
    if (r() < 0.72) sign = -sign;
    const dev = sign * (wobble[0] + r() * (wobble[1] - wobble[0]));
    const len = minLen + r() * (maxLen - minLen);
    const heading = (base + dev) * DEG;
    x += Math.cos(heading) * len; y += Math.sin(heading) * len;
    pts.push([x, y]);
  }
  return pts;
}

const toScreen = (pts: Pt[]): Pt[] => pts.map(([x, y]) => [round(x), round(y * PERSPECTIVE)]);

export function generateCracks(seed: number): CrackPath[] {
  const r = rng(seed);
  // Three main cracks, deliberately unequal: a long one left, a slightly shorter one right, a short one
  // running towards the viewer (lower right). Base headings lean a little towards the viewer (the floor in
  // front of the wordmark) and differ per side, so nothing is symmetric or runs up behind the glyphs.
  const mains = [
    { base: 168 + r() * 8, segments: 10, min: 9, max: 15.5, width: 2.1 },
    { base: 4 + r() * 8, segments: 8, min: 10, max: 16, width: 2.0 },
    { base: 62 + r() * 14, segments: 6, min: 8, max: 13, width: 1.8 },
  ];
  const out: CrackPath[] = [];
  const floorMains = mains.map(m => zigzag(r, [0, 0], m.base, m.segments, m.min, m.max, [15, 35]));
  floorMains.forEach((pts, i) => out.push({ points: toScreen(pts), widthStart: mains[i].width, widthEnd: 0.3 }));
  // Branches: from the middle of the two long cracks (+ one on the short one), at an acute 25–40° to the
  // parent's local heading, on the side facing the viewer (never back up behind the glyphs).
  const plan = [{ parent: 0, at: 0.38 }, { parent: 0, at: 0.62 }, { parent: 1, at: 0.5 }, { parent: 2, at: 0.55 }];
  plan.forEach(b => {
    const parent = floorMains[b.parent];
    const idx = Math.max(1, Math.min(parent.length - 2, Math.round(b.at * (parent.length - 1))));
    const [px, py] = parent[idx]; const [qx, qy] = parent[idx + 1];
    const heading = Math.atan2(qy - py, qx - px) / DEG;
    const spread = 25 + r() * 15;
    const base = Math.sin((heading + spread) * DEG) >= Math.sin((heading - spread) * DEG) ? heading + spread : heading - spread;
    const pts = zigzag(r, [px, py], base, 3 + Math.floor(r() * 3), 5, 10, [15, 30]);
    const screenParent = toScreen(parent);
    const parentAt = round(polylineLength(screenParent.slice(0, idx + 1)));
    // A branch starts at about half the parent's width there.
    const parentLen = polylineLength(screenParent);
    const parentWidth = mains[b.parent].width + (0.3 - mains[b.parent].width) * (parentAt / parentLen);
    out.push({ points: toScreen(pts), widthStart: round(Math.max(0.6, parentWidth * 0.55)), widthEnd: 0.3, parent: b.parent, parentAt });
  });
  return out;
}
