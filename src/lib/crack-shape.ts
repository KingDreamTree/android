/**
 * Turns one crack centre-line into SVG paths for a given drawn length (worklet: runs per frame on the UI
 * thread while the crack grows; also used by tests and the offline PNG check). Pure.
 *
 * fill: a tapered polygon — width eases from widthStart at the contact point to widthEnd at the far end;
 *   while growing, the last `tip` dp narrow to a point so the crack front always looks like it is splitting.
 * lip: a hairline just outside the edge that faces the light (light from above, slightly left), drawn
 *   lighter than the floor: the lit upper edge of a recessed gap.
 */
export type ShapeInput = { xs: number[]; ys: number[]; cum: number[]; widthStart: number; widthEnd: number };

/** Cumulative lengths along a polyline (cum[0] = 0). */
export function cumulative(xs: number[], ys: number[]): number[] {
  const out = [0];
  for (let i = 1; i < xs.length; i += 1) out.push(out[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]));
  return out;
}

const LIGHT_X = -0.3; const LIGHT_Y = -1;

export function crackShape(c: ShapeInput, drawn: number, tip = 8, lipGap = 0.45): { fill: string; lip: string } {
  'worklet';
  const total = c.cum[c.cum.length - 1];
  const d = Math.min(drawn, total);
  if (d <= 0.05) return { fill: 'M0 0Z', lip: 'M0 0' };
  const px: number[] = []; const py: number[] = []; const ps: number[] = [];
  for (let i = 0; i < c.xs.length; i += 1) {
    if (c.cum[i] <= d) { px.push(c.xs[i]); py.push(c.ys[i]); ps.push(c.cum[i]); continue; }
    const seg = c.cum[i] - c.cum[i - 1];
    const t = seg > 0 ? (d - c.cum[i - 1]) / seg : 0;
    px.push(c.xs[i - 1] + (c.xs[i] - c.xs[i - 1]) * t); py.push(c.ys[i - 1] + (c.ys[i] - c.ys[i - 1]) * t); ps.push(d);
    break;
  }
  const n = px.length;
  if (n < 2) return { fill: 'M0 0Z', lip: 'M0 0' };
  const growing = d < total - 0.01;
  const nx: number[] = []; const ny: number[] = []; const w: number[] = [];
  for (let i = 0; i < n; i += 1) {
    // Joint normal: average of the neighbouring segment normals.
    let ax = 0; let ay = 0;
    if (i > 0) { const dx = px[i] - px[i - 1]; const dy = py[i] - py[i - 1]; const l = Math.hypot(dx, dy) || 1; ax += -dy / l; ay += dx / l; }
    if (i < n - 1) { const dx = px[i + 1] - px[i]; const dy = py[i + 1] - py[i]; const l = Math.hypot(dx, dy) || 1; ax += -dy / l; ay += dx / l; }
    const l = Math.hypot(ax, ay) || 1;
    nx.push(ax / l); ny.push(ay / l);
    const base = c.widthStart + (c.widthEnd - c.widthStart) * Math.pow(ps[i] / total, 0.8);
    const front = growing ? Math.min(1, (d - ps[i]) / tip) : 1;
    w.push(Math.max(0.05, base * front));
  }
  let left = ''; let right = ''; let lip = '';
  for (let i = 0; i < n; i += 1) {
    const h = w[i] / 2;
    left += `${i === 0 ? 'M' : 'L'}${(px[i] + nx[i] * h).toFixed(2)} ${(py[i] + ny[i] * h).toFixed(2)}`;
    const j = n - 1 - i; const hj = w[j] / 2;
    right += `L${(px[j] - nx[j] * hj).toFixed(2)} ${(py[j] - ny[j] * hj).toFixed(2)}`;
    // Lit side: the normal that points towards the light.
    const s = nx[i] * LIGHT_X + ny[i] * LIGHT_Y >= 0 ? 1 : -1;
    lip += `${i === 0 ? 'M' : 'L'}${(px[i] + s * nx[i] * (h + lipGap)).toFixed(2)} ${(py[i] + s * ny[i] * (h + lipGap)).toFixed(2)}`;
  }
  return { fill: `${left}${right}Z`, lip };
}
