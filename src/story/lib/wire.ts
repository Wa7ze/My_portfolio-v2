import type { Pt } from '../world';
import { mulberry32 } from './swervePath';

/**
 * Cable routing (STORY.md "The electric shock"): straight runs joined by rounded (circular) corners,
 * like real cable runs. Returns the SVG path, its exact length and where each corner sits along it
 * (as a fraction of the length), so scrubbed effects can fire exactly when the shock passes them.
 */
export interface Route {
  d: string;
  length: number;
  /** Corner midpoints: position + fraction of the length. */
  corners: { pt: Pt; f: number }[];
  /** Point + heading (degrees) at a fraction of the length. */
  at: (f: number) => Pt & { angle: number };
}

export function routedPath(points: readonly Pt[], radius = 14): Route {
  if (points.length < 2) throw new Error('routedPath: needs 2+ points');
  // Pieces: lines and arcs, each with its length and a sampler.
  type Piece = { len: number; sample: (u: number) => Pt & { angle: number } };
  const pieces: Piece[] = [];
  const cornersAt: { pt: Pt; idx: number }[] = [];
  const first = points[0] as Pt;
  let d = `M${first.x} ${first.y}`;
  let cur = first;
  const line = (a: Pt, b: Pt) => {
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1e-6) return;
    const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    pieces.push({ len, sample: (u) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, angle }) });
    d += ` L${b.x} ${b.y}`;
  };
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i] as Pt;
    const n = points[i + 1] as Pt;
    const v1 = { x: p.x - cur.x, y: p.y - cur.y };
    const v2 = { x: n.x - p.x, y: n.y - p.y };
    const l1 = Math.hypot(v1.x, v1.y);
    const l2 = Math.hypot(v2.x, v2.y);
    const u1 = { x: v1.x / l1, y: v1.y / l1 };
    const u2 = { x: v2.x / l2, y: v2.y / l2 };
    const cos = Math.max(-1, Math.min(1, u1.x * u2.x + u1.y * u2.y));
    const theta = Math.acos(cos); // turn angle
    if (theta < 1e-4) continue;
    // Tangent distance from the corner for a circular fillet of `radius`.
    const r = Math.min(radius, Math.min(l1, l2) / 2 / Math.tan(theta / 2));
    const t = r * Math.tan(theta / 2);
    const a = { x: p.x - u1.x * t, y: p.y - u1.y * t };
    const b = { x: p.x + u2.x * t, y: p.y + u2.y * t };
    line(cur, a);
    const cross = u1.x * u2.y - u1.y * u2.x;
    const sweep = cross > 0 ? 1 : 0;
    // Arc centre: perpendicular to u1 at `a`, toward the turn.
    const nrm = cross > 0 ? { x: -u1.y, y: u1.x } : { x: u1.y, y: -u1.x };
    const c = { x: a.x + nrm.x * r, y: a.y + nrm.y * r };
    const a0 = Math.atan2(a.y - c.y, a.x - c.x);
    const dir = cross > 0 ? 1 : -1;
    const h0 = Math.atan2(u1.y, u1.x);
    pieces.push({
      len: r * theta,
      sample: (u) => {
        const ang = a0 + dir * theta * u;
        return {
          x: c.x + r * Math.cos(ang),
          y: c.y + r * Math.sin(ang),
          angle: ((h0 + dir * theta * u) * 180) / Math.PI,
        };
      },
    });
    cornersAt.push({ pt: p, idx: pieces.length - 1 });
    d += ` A${r} ${r} 0 0 ${sweep} ${b.x} ${b.y}`;
    cur = b;
  }
  line(cur, points[points.length - 1] as Pt);

  const length = pieces.reduce((s, p) => s + p.len, 0);
  const starts: number[] = [];
  let acc = 0;
  for (const p of pieces) {
    starts.push(acc);
    acc += p.len;
  }
  const at = (f: number) => {
    const s = Math.max(0, Math.min(1, f)) * length;
    for (let i = pieces.length - 1; i >= 0; i--) {
      const st = starts[i] ?? 0;
      const p = pieces[i] as Piece;
      if (s >= st || i === 0) return p.sample(Math.min(1, (s - st) / p.len));
    }
    return { ...first, angle: 0 };
  };
  const corners = cornersAt.map(({ idx }) => {
    const f = ((starts[idx] ?? 0) + (pieces[idx]?.len ?? 0) / 2) / length;
    const p = at(f);
    return { pt: { x: p.x, y: p.y }, f };
  });
  return { d, length, corners, at };
}

/** Distance of a point along a route, as a fraction (for clips placed on straight runs). */
export function fractionAt(route: Route, pt: Pt, samples = 600): number {
  let best = 0;
  let bd = Infinity;
  for (let i = 0; i <= samples; i++) {
    const p = route.at(i / samples);
    const dd = Math.hypot(p.x - pt.x, p.y - pt.y);
    if (dd < bd) {
      bd = dd;
      best = i / samples;
    }
  }
  return best;
}

/**
 * Electricity is fast and uneven: a seeded, monotonic ease with brief stutters (near-stops) and
 * bursts (sprints) on a fast base speed. Built from a speed profile (smooth transitions), integrated
 * into a lookup table. Same seed → same ease, so it replays exactly in both scroll directions.
 * `inverse(f)` = the time ratio at which the eased progress reaches f.
 */
export function surgeEase(
  seed: number,
  events = 6,
): { ease: (t: number) => number; inverse: (f: number) => number } {
  const rand = mulberry32(seed);
  const N = 400;
  const ev = Array.from({ length: events }, (_, i) => ({
    at: 0.1 + (0.8 * (i + 0.2 + rand() * 0.6)) / events,
    w: 0.025 + rand() * 0.025,
    k: i % 2 === 0 ? 0.08 + rand() * 0.1 : 2.2 + rand() * 0.8, // stutter / burst
  }));
  const speed = (t: number) => {
    // Soft launch + soft arrival, then the events (smooth bumps).
    let v = Math.min(1, t / 0.06, (1 - t) / 0.06) * 0.85 + 0.15;
    for (const e of ev) {
      const x = (t - e.at) / e.w;
      if (Math.abs(x) < 1) v *= 1 + (e.k - 1) * (0.5 + 0.5 * Math.cos(Math.PI * x));
    }
    return v;
  };
  const table = new Float64Array(N + 1);
  for (let i = 1; i <= N; i++) table[i] = (table[i - 1] ?? 0) + speed((i - 0.5) / N);
  const total = table[N] ?? 1;
  for (let i = 0; i <= N; i++) table[i] = (table[i] ?? 0) / total;
  const ease = (t: number) => {
    const x = Math.max(0, Math.min(1, t)) * N;
    const i = Math.min(N - 1, Math.floor(x));
    const a = table[i] ?? 0;
    const b = table[i + 1] ?? 1;
    return a + (b - a) * (x - i);
  };
  const inverse = (f: number) => {
    let lo = 0;
    let hi = 1;
    for (let k = 0; k < 40; k++) {
      const m = (lo + hi) / 2;
      if (ease(m) < f) lo = m;
      else hi = m;
    }
    return (lo + hi) / 2;
  };
  return { ease, inverse };
}
