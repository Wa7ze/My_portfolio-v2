import type { Pt } from '../world';

type Seg = readonly [Pt, Pt, Pt, Pt];

export interface Curve {
  /** SVG path data (cubic Béziers). */
  d: string;
  segs: Seg[];
  /** Arc length of each segment. */
  lengths: number[];
  total: number;
}

const SAMPLES = 64;

export function bez(s: Seg, t: number): Pt {
  const u = 1 - t;
  const a = u * u * u,
    b = 3 * u * u * t,
    c = 3 * u * t * t,
    d = t * t * t;
  return {
    x: a * s[0].x + b * s[1].x + c * s[2].x + d * s[3].x,
    y: a * s[0].y + b * s[1].y + c * s[2].y + d * s[3].y,
  };
}

function bezDeriv(s: Seg, t: number): Pt {
  const u = 1 - t;
  return {
    x: 3 * u * u * (s[1].x - s[0].x) + 6 * u * t * (s[2].x - s[1].x) + 3 * t * t * (s[3].x - s[2].x),
    y: 3 * u * u * (s[1].y - s[0].y) + 6 * u * t * (s[2].y - s[1].y) + 3 * t * t * (s[3].y - s[2].y),
  };
}

function segLength(s: Seg): number {
  let len = 0;
  let prev = s[0];
  for (let i = 1; i <= SAMPLES; i++) {
    const p = bez(s, i / SAMPLES);
    len += Math.hypot(p.x - prev.x, p.y - prev.y);
    prev = p;
  }
  return len;
}

function pt(points: readonly Pt[], i: number): Pt {
  const p = points[i];
  if (!p) throw new Error(`curve: missing point ${i}`);
  return p;
}

const f = (n: number) => Number(n.toFixed(2));
const dist = (a: Pt, b: Pt) => Math.hypot(b.x - a.x, b.y - a.y);

/**
 * A smooth curve through every point: CENTRIPETAL Catmull-Rom (alpha 0.5), converted to cubic
 * Béziers. Centripetal parameterisation never forms cusps or self-loops and keeps overshoot small,
 * even when neighbouring points are unevenly spaced (e.g. the Section 4 neck arc next to a wide sweep).
 * `ends` optionally gives the phantom points before the first and after the last point (default:
 * reflections, a straight end).
 */
export function catmullRom(points: readonly Pt[], ends: { start?: Pt; end?: Pt } = {}): Curve {
  const first = points[0];
  if (!first) throw new Error('catmullRom: no points');
  const segs: Seg[] = [];
  const n = points.length;
  for (let i = 0; i < n - 1; i++) {
    const p1 = pt(points, i);
    const p2 = pt(points, i + 1);
    // Phantom end points: reflections, so the ends get a natural tangent.
    const p0 = points[i - 1] ?? ends.start ?? { x: 2 * p1.x - p2.x, y: 2 * p1.y - p2.y };
    const p3 = points[i + 2] ?? ends.end ?? { x: 2 * p2.x - p1.x, y: 2 * p2.y - p1.y };
    const d1 = Math.max(1e-6, Math.sqrt(dist(p0, p1)));
    const d2 = Math.max(1e-6, Math.sqrt(dist(p1, p2)));
    const d3 = Math.max(1e-6, Math.sqrt(dist(p2, p3)));
    const b1 = {
      x:
        (d1 * d1 * p2.x - d2 * d2 * p0.x + (2 * d1 * d1 + 3 * d1 * d2 + d2 * d2) * p1.x) /
        (3 * d1 * (d1 + d2)),
      y:
        (d1 * d1 * p2.y - d2 * d2 * p0.y + (2 * d1 * d1 + 3 * d1 * d2 + d2 * d2) * p1.y) /
        (3 * d1 * (d1 + d2)),
    };
    const b2 = {
      x:
        (d3 * d3 * p1.x - d2 * d2 * p3.x + (2 * d3 * d3 + 3 * d3 * d2 + d2 * d2) * p2.x) /
        (3 * d3 * (d3 + d2)),
      y:
        (d3 * d3 * p1.y - d2 * d2 * p3.y + (2 * d3 * d3 + 3 * d3 * d2 + d2 * d2) * p2.y) /
        (3 * d3 * (d3 + d2)),
    };
    segs.push([p1, b1, b2, p2]);
  }
  const d =
    `M${f(first.x)} ${f(first.y)}` +
    segs
      .map((s) => `C${f(s[1].x)} ${f(s[1].y)} ${f(s[2].x)} ${f(s[2].y)} ${f(s[3].x)} ${f(s[3].y)}`)
      .join('');
  const lengths = segs.map(segLength);
  return { d, segs, lengths, total: lengths.reduce((a, b) => a + b, 0) };
}

/** Fraction (0..1) of the total length at which the curve passes through point `index`. */
export function fractionAt(curve: Curve, index: number): number {
  let len = 0;
  for (let i = 0; i < index; i++) len += curve.lengths[i] ?? 0;
  return curve.total === 0 ? 0 : len / curve.total;
}

/** Tangent angle (degrees) of the curve at point `index`. */
export function angleAt(curve: Curve, index: number): number {
  const last = curve.segs.length - 1;
  const seg = curve.segs[Math.min(index, last)];
  if (!seg) return 0;
  const d = bezDeriv(seg, index > last ? 1 : 0);
  return (Math.atan2(d.y, d.x) * 180) / Math.PI;
}

/** Dense samples along the curve (for bounds, clamping and smoothness checks). */
export function sampleCurve(curve: Curve, perSeg = 48): Pt[] {
  const out: Pt[] = [];
  curve.segs.forEach((s, i) => {
    for (let k = i === 0 ? 0 : 1; k <= perSeg; k++) out.push(bez(s, k / perSeg));
  });
  return out;
}

export function xBounds(points: readonly Pt[]): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const p of points) {
    lo = Math.min(lo, p.x);
    hi = Math.max(hi, p.x);
  }
  return [lo, hi];
}

/**
 * Builds a curve through `points` that stays inside [min, max] horizontally: control points are
 * clamped first, then any sampled overshoot pulls the offending free points inward and retries.
 * `fixed` marks points that must not move (neck points, launch / landing points).
 */
export function clampedCurve(
  points: readonly Pt[],
  min: number,
  max: number,
  fixed: (i: number) => boolean,
): Curve {
  let pts = points.map((p, i) => (fixed(i) ? p : { x: Math.min(max, Math.max(min, p.x)), y: p.y }));
  let curve = catmullRom(pts);
  for (let iter = 0; iter < 12; iter++) {
    const [lo, hi] = xBounds(sampleCurve(curve, 24));
    if (lo >= min - 0.5 && hi <= max + 0.5) break;
    const mid = (min + max) / 2;
    pts = pts.map((p, i) => (fixed(i) ? p : { x: mid + (p.x - mid) * 0.95, y: p.y }));
    curve = catmullRom(pts);
  }
  return curve;
}
