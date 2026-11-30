/**
 * Brand-intro floor cracks, baked from generateCracks(CRACK_SEED) (lib/crack-gen.ts); a test keeps them equal.
 * Screen dp relative to the contact point (screen centre + CRACK_BOX.offsetY). Paths 0–2: main cracks
 * (left, right, towards the viewer); 3–6: branches (parent index, parent length at the split).
 * These coordinates are also the spec for the demo-video reproduction.
 */
import type { CrackPath } from './crack-gen.ts';

export const CRACK_SEED = 19;
export const CRACK_PATHS: CrackPath[] = [
  { points: [[0, 0], [-13.1, -1], [-24.5, 2.7], [-36.9, 1.5], [-44.4, 3.9], [-57.7, 2.6], [-67.7, 1.6], [-79, 4.3], [-93.6, 3.6], [-104.2, 8.1], [-114.8, 7.6]], widthStart: 2.1, widthEnd: 0.3 },
  { points: [[0, 0], [11, 1.8], [20.9, 5.4], [32.4, 4.3], [44.5, 3.4], [57.7, 6.9], [68, 5.9], [80.2, 9.3], [91.3, 11.2]], widthStart: 2, widthEnd: 0.3 },
  { points: [[0, 0], [-0.1, 5.1], [5.9, 7.3], [6.1, 12.1], [6.9, 16.7], [14.7, 19.9], [15.3, 23.3]], widthStart: 1.8, widthEnd: 0.3 },
  { points: [[-44.4, 3.9], [-49.6, 5.9], [-55.1, 6], [-61, 9.2], [-69.2, 9.2], [-72.3, 10.9]], widthStart: 0.8, widthEnd: 0.3, parent: 0, parentAt: 45.5 },
  { points: [[-67.7, 1.6], [-67.7, 5.1], [-69.3, 8.9], [-69.3, 12.3], [-75.1, 14]], widthStart: 0.6, widthEnd: 0.3, parent: 0, parentAt: 68.9 },
  { points: [[44.5, 3.4], [43.4, 7.5], [48, 9.2], [46.7, 12.7], [53.4, 15.4]], widthStart: 0.6, widthEnd: 0.3, parent: 1, parentAt: 45.4 },
  { points: [[6.1, 12.1], [4.9, 14.6], [-0.3, 16.1], [-1.7, 18.9], [-5.9, 20.4]], widthStart: 0.6, widthEnd: 0.3, parent: 2, parentAt: 16.3 },
];
