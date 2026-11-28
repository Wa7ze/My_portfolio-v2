import type { Pt } from '../world';
import { catmullRom, clampedCurve, type Curve } from './curve';

/** Small, fast, seedable PRNG (mulberry32). Same seed → same sequence, every time. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface SwerveOptions {
  /** Number of broad swerves between source and target (STORY.md: 2 to 4; rounded up to odd). */
  swerves?: number;
  /** Peak sideways offset, in local units (≈ 40% of the viewport width at most). */
  amplitude: number;
  /** Horizontal safe range (local units): the flight never leaves it. */
  min: number;
  max: number;
}

/**
 * A wide, smooth "paper plane" glide from `source` to `target` (STORY.md "Flying objects").
 * The object launches sideways, glides out to a wide extreme, banks round a half-circle turn, glides
 * back across the width (crossing under the content), and so on: `swerves` broad turns that
 * alternate sides, each a half circle of radius = vertical drop / (2 × swerves), so there are no sharp
 * angles. The reach of each swerve (≤ `amplitude`, ~40% of the viewport width) has a seeded jitter;
 * the path starts and ends exactly on its points and stays inside [min, max]. It is fed to
 * MotionPathPlugin and NEVER rendered. Same seed + same range → same flight.
 */
export function swerveCurve(source: Pt, target: Pt, seed: number, opts: SwerveOptions): Curve {
  const { amplitude, min, max } = opts;
  const swerves = (opts.swerves ?? 3) % 2 === 0 ? (opts.swerves ?? 3) + 1 : (opts.swerves ?? 3);
  const rand = mulberry32(seed);
  const drop = target.y - source.y;
  const dir = Math.sign(drop) || 1;
  const r = Math.abs(drop) / (2 * swerves);
  const centre = (source.x + target.x) / 2;
  // Odd number of swerves, starting and ending on the wide (content) side: the object always launches
  // into open space and its last turn brings it back onto the target, never a reversal.
  let side: 1 | -1 = -1;
  const points: Pt[] = [source];
  const run = (a: Pt, b: Pt) => {
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 90));
    for (let k = 1; k <= n; k++)
      points.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
  };
  let at = { x: source.x, y: source.y };
  for (let k = 0; k < swerves; k++) {
    const reach = amplitude * (0.8 + 0.2 * rand());
    const cx =
      side > 0
        ? Math.min(max - r, Math.max(at.x, centre) + reach)
        : Math.max(min + r, Math.min(at.x, centre) - reach);
    run(at, { x: cx, y: at.y });
    for (let j = 1; j <= 10; j++) {
      const phi = (Math.PI * j) / 10;
      points.push({ x: cx + side * r * Math.sin(phi), y: at.y + dir * r * (1 - Math.cos(phi)) });
    }
    at = { x: cx, y: at.y + dir * 2 * r };
    side = side > 0 ? -1 : 1;
  }
  run(at, target);
  return clampedCurve(points, min, max, () => true);
}

export function swervePath(source: Pt, target: Pt, seed: number, opts: SwerveOptions): string {
  return swerveCurve(source, target, seed, opts).d;
}

/** A simple smooth arc through a few points. */
export function arcPath(...points: Pt[]): string {
  return catmullRom(points).d;
}

/**
 * ONE smooth curved arc (STORY.md "The signal"): a parabola-like cubic from `source` to `target`
 * whose two control points are pushed sideways by `bulge` (toward `side`), clamped so the whole arc
 * stays inside [min, max]. Sampled densely and re-joined with Catmull-Rom (same `Curve` shape as the
 * other flights, so the checks treat it alike). It turns one way only: no swerve.
 */
export function arcCurve(
  source: Pt,
  target: Pt,
  opts: { bulge: number; side?: 1 | -1; min: number; max: number },
): Curve {
  const side = opts.side ?? -1;
  const drop = target.y - source.y;
  // The cubic's extreme reaches ~0.75 of the control offset: clamp so it stays inside the range.
  const edge = side < 0 ? Math.min(source.x, target.x) - opts.min : opts.max - Math.max(source.x, target.x);
  const off = side * Math.max(0, Math.min(opts.bulge, (edge - 10) / 0.75));
  const c1 = { x: source.x + off, y: source.y + drop * 0.26 };
  const c2 = { x: target.x + off, y: target.y - drop * 0.4 };
  const pts: Pt[] = [];
  for (let i = 0; i <= 32; i++) {
    const t = i / 32;
    const u = 1 - t;
    pts.push({
      x: u * u * u * source.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * target.x,
      y: u * u * u * source.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * target.y,
    });
  }
  return catmullRom(pts);
}

/** Debug registry of generated flight paths (exposed to the ?debug tooling and checks). */
export const flightRegistry: Record<string, string> = {};
