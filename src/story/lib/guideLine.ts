import type { Pt } from '../world';
import { catmullRom, sampleCurve, xBounds, type Curve } from './curve';
import { mulberry32 } from './swervePath';

/*
 * The guiding line and Pak's free flights (STORY.md "Pak's head and the guiding line").
 *
 * The LINE is generated fresh on every page load (one seed per visit, kept across rebuilds) and
 * flows like water down a stream. It is traced as a river meander (a "sine-generated" curve): its
 * heading swings to either side of straight down in half-waves, θ(s) = down ± ω·sin(πs/L), so it can
 * never climb (|ω| < 90°), and its turn rate (ω·π/L) is bounded by construction. Between two bodies it
 * makes 2 to 4 such bends, each with its own side, swing and length; the lengths are solved so the
 * meander lands exactly on the next neck point. It passes straight down through every single-stop
 * body and ENDS at the last one. Every floor is validated (turn rate, margins, no floor like the one
 * above it) and re-rolled until it passes; a tame fallback (small swings) always does.
 *
 * The one exception is a scene with a neck ARC (Section 4's leans, a sideways run): the line turns
 * into it with a quarter circle, follows the arc the head rides (a few units up and down), and turns
 * back down after it.
 *
 * The FLIGHTS are the way up: per trip, a free path from the lower body back up to the upper one,
 * traced the same way pointing up (wide swoops), then over the top of the target and down onto its
 * neck point (the overshoot), with now and then a lazy loop. Seeded per visit and trip. Never drawn.
 */

/** One seed per page load: a new line every visit, the same one for the whole visit. */
const VISIT_SEED = (() => {
  const a = new Uint32Array(1);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(a);
  else a[0] = Math.floor(Math.random() * 2 ** 32);
  return a[0] ?? 1;
})();

/** `?seed=<n>` (checks, screenshots) pins the line; otherwise the visit's own seed. */
export function lineSeed(): number {
  const q = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('seed');
  const n = q === null || q === '' ? NaN : Number(q);
  return Number.isFinite(n) ? n >>> 0 : VISIT_SEED;
}

/** Turn limit (degrees per 10 units of length): no sharp turns (the checks use < 9). */
export const MAX_TURN = 8.5;
/** Max turn rate while tracing (radians per unit): radius ≥ 92 units, well inside MAX_TURN. */
const K_MAX = 1 / 92;
const MARGIN = 26;
const TRIES = 60;
/** Radius of the turns into and out of a neck arc, and of Pak's loops and top hooks. */
const ARC_R = 110;
const LOOP_R = 90;
const HOOK_R = 95;
const DOWN = Math.PI / 2;
const UP = -Math.PI / 2;

export interface SceneStops {
  stops: { key: string; pt: Pt; tilt: number }[];
}

export interface GuideLine {
  points: Pt[];
  keyed: { key: string; idx: number; tilt: number }[];
  curve: Curve;
  /** Vertical ranges where the line follows a neck arc (allowed to go up a little). */
  arcs: [number, number][];
  /** Per gap between bodies: the bend count and opening side (the "no two floors alike" rule). */
  floors: { bends: number; side: number; tame: boolean }[];
  seed: number;
  /** Re-rolls needed before the whole line passed (0 = the visit's seed itself). */
  attempt: number;
}

/* ------------------------------------------------------------------ tracing */

type Step =
  | { kind: 'wave'; L: number; w: number; side: 1 | -1 }
  | { kind: 'arc'; R: number; turn: number }
  | { kind: 'line'; len: number };

const DS = 2;

/** Traces steps from `p` heading `h` (radians); returns points every DS units and the end state. */
function trace(p: Pt, h: number, steps: readonly Step[]): { pts: Pt[]; end: Pt; h: number } {
  const pts: Pt[] = [];
  let x = p.x;
  let y = p.y;
  let heading = h;
  for (const st of steps) {
    const len = st.kind === 'wave' ? st.L : st.kind === 'arc' ? Math.abs(st.turn) * st.R : st.len;
    const n = Math.max(1, Math.ceil(len / DS));
    const ds = len / n;
    const base = heading;
    for (let k = 0; k < n; k++) {
      // Midpoint heading over this small step.
      const s = (k + 0.5) * ds;
      const th =
        st.kind === 'wave'
          ? base + st.side * st.w * Math.sin((Math.PI * s) / st.L)
          : st.kind === 'arc'
            ? base + (st.turn * s) / len
            : base;
      x += Math.cos(th) * ds;
      y += Math.sin(th) * ds;
      pts.push({ x, y });
    }
    heading = st.kind === 'arc' ? base + st.turn : base;
  }
  return { pts, end: { x, y }, h: heading };
}

/**
 * A meander of half-waves from `a` to `b`, both ends heading `h` (straight down, or straight up for a
 * flight). The half-waves alternate sides from `open`; their lengths are scaled per side (one factor
 * for each side) so the meander lands exactly on `b`. Null when the solve or the turn limit fails.
 */
function meander(
  a: Pt,
  b: Pt,
  h: number,
  swings: readonly number[],
  weights: readonly number[],
  open: 1 | -1,
) {
  const sides = swings.map((_, j) => (j % 2 === 0 ? open : (-open as 1 | -1)));
  // Displacement of each half-wave per unit length (it scales linearly with L).
  const unit = swings.map(
    (w, j) => trace({ x: 0, y: 0 }, h, [{ kind: 'wave', L: 1000, w, side: sides[j] as 1 | -1 }]).end,
  );
  const sum = (s: 1 | -1, k: 'x' | 'y') =>
    unit.reduce((acc, u, j) => acc + (sides[j] === s ? (u[k] / 1000) * (weights[j] as number) : 0), 0);
  const ax = sum(open, 'x');
  const bx = sum(-open as 1 | -1, 'x');
  const ay = sum(open, 'y');
  const by = sum(-open as 1 | -1, 'y');
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const det = ax * by - bx * ay;
  if (Math.abs(det) < 1e-6) return null;
  const al = (dx * by - bx * dy) / det;
  const be = (ax * dy - dx * ay) / det;
  if (!(al > 0 && be > 0)) return null;
  const steps: Step[] = swings.map((w, j) => ({
    kind: 'wave',
    L: (weights[j] as number) * (sides[j] === open ? al : be),
    w,
    side: sides[j] as 1 | -1,
  }));
  for (const st of steps) if (st.kind === 'wave' && (st.w * Math.PI) / st.L > K_MAX) return null;
  return steps;
}

/** Points of a traced run, nudged so it ends exactly on `b` (removes the tracing's tiny drift). */
function landed(a: Pt, h: number, steps: readonly Step[], b: Pt): Pt[] {
  const { pts, end } = trace(a, h, steps);
  const ex = b.x - end.x;
  const ey = b.y - end.y;
  const n = pts.length;
  return pts.map((p, k) => ({ x: p.x + (ex * (k + 1)) / n, y: p.y + (ey * (k + 1)) / n }));
}

/** How far a run strays outside [lo, hi] (0 = inside). */
const overflow = (pts: readonly Pt[], lo: number, hi: number) =>
  pts.reduce((m, p) => Math.max(m, lo - p.x, p.x - hi), 0);
const inside = (pts: readonly Pt[], lo: number, hi: number) => overflow(pts, lo, hi) === 0;

/** Draws a meander's random shape: bend count, swings (radians) and relative lengths. */
function shape(rand: () => number, bends: number, tame: boolean) {
  const swings = Array.from({ length: bends }, () => (tame ? 0.45 + rand() * 0.2 : 0.75 + rand() * 0.7));
  const weights = Array.from({ length: bends }, () => (tame ? 1 : 0.6 + rand() * 0.8));
  return { swings, weights };
}

/* ------------------------------------------------------------------ the line */

/** Path statistics: the worst turn per 10 units, climbs outside `arcs`, x bounds. */
export function lineStats(curve: Curve, arcs: readonly [number, number][] = []) {
  const pts = sampleCurve(curve, 24);
  const even: Pt[] = [pts[0] as Pt];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1] as Pt;
    const b = pts[i] as Pt;
    acc += Math.hypot(b.x - a.x, b.y - a.y);
    if (acc >= 10) {
      even.push(b);
      acc = 0;
    }
  }
  let maxTurn = 0;
  let at: Pt = { x: 0, y: 0 };
  for (let i = 2; i < even.length; i++) {
    const a = even[i - 2] as Pt;
    const b = even[i - 1] as Pt;
    const c = even[i] as Pt;
    let d = Math.abs(Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x));
    if (d > Math.PI) d = 2 * Math.PI - d;
    if ((d * 180) / Math.PI > maxTurn) {
      maxTurn = (d * 180) / Math.PI;
      at = b;
    }
  }
  let climbs = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1] as Pt;
    const b = pts[i] as Pt;
    const inArc = arcs.some(([y0, y1]) => b.y >= y0 && b.y <= y1);
    if (!inArc && b.y < a.y - 0.01) climbs++;
  }
  const [minX, maxX] = xBounds(pts);
  return { maxTurn, at, climbs, minX, maxX };
}

/**
 * Resamples a traced run (from its fixed start point to its fixed end point, both included) to
 * evenly spaced interior points about `gap` units apart: even spacing right up to the fixed points
 * keeps the Catmull-Rom curve through them as smooth as the run itself.
 */
function thin(pts: readonly Pt[], gap: number): Pt[] {
  const acc = [0];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1] as Pt;
    const b = pts[i] as Pt;
    acc.push((acc[i - 1] as number) + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const total = acc[acc.length - 1] as number;
  const n = Math.max(1, Math.round(total / gap));
  const out: Pt[] = [];
  let j = 1;
  for (let k = 1; k < n; k++) {
    const L = (k * total) / n;
    while (j < acc.length - 1 && (acc[j] as number) < L) j++;
    const a = pts[j - 1] as Pt;
    const b = pts[j] as Pt;
    const t = (L - (acc[j - 1] as number)) / ((acc[j] as number) - (acc[j - 1] as number) || 1);
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
  return out;
}

/**
 * Builds the line through every scene's stops (world coordinates, top to bottom) inside the safe
 * range [min, max], seeded. The whole line is validated (no sharp turn, never climbing outside a
 * neck arc, inside the margins) and re-rolled until it passes.
 */
export function guideLine(
  scenes: readonly SceneStops[],
  safe: { min: number; max: number },
  seed: number,
): GuideLine {
  let line: GuideLine | null = null;
  for (let attempt = 0; attempt < 20; attempt++) {
    line = { ...buildLine(scenes, safe, mulberry32((seed + attempt * 7919) >>> 0)), seed, attempt };
    // Turns and climbs are judged on the whole line; the margins per floor (best effort where the
    // viewport is too narrow for any meander, e.g. a phone, where even the neck arc meets the edge).
    const st = lineStats(line.curve, line.arcs);
    if (st.maxTurn < MAX_TURN && st.climbs === 0) break;
  }
  return line as GuideLine;
}

function buildLine(
  scenes: readonly SceneStops[],
  safe: { min: number; max: number },
  rand: () => number,
): Omit<GuideLine, 'seed' | 'attempt'> {
  const lo = safe.min + MARGIN;
  const hi = safe.max - MARGIN;
  const points: Pt[] = [];
  const keyed: GuideLine['keyed'] = [];
  const arcs: [number, number][] = [];
  const floors: GuideLine['floors'] = [];
  const push = (from: Pt, pts: readonly Pt[]) => points.push(...thin([from, ...pts], 22));
  const fix = (key: string, p: Pt, tilt: number) => {
    keyed.push({ key, idx: points.length, tilt });
    points.push(p);
  };
  /**
   * A neck arc's run-in and run-out: 70 units straight along the arc's own first / last direction,
   * joined to the straight-down meanders by circular turns. `entry` / `exit` are where those turns
   * meet the meanders (heading straight down).
   */
  const arcEnds = (list: SceneStops['stops']) => {
    const p0 = (list[0] as SceneStops['stops'][number]).pt;
    const p1 = (list[1] as SceneStops['stops'][number]).pt;
    const q1 = (list[list.length - 2] as SceneStops['stops'][number]).pt;
    const q0 = (list[list.length - 1] as SceneStops['stops'][number]).pt;
    const hIn = Math.atan2(p1.y - p0.y, p1.x - p0.x);
    const hOut = Math.atan2(q0.y - q1.y, q0.x - q1.x);
    const sideIn = { x: p0.x - 70 * Math.cos(hIn), y: p0.y - 70 * Math.sin(hIn) };
    const sideOut = { x: q0.x + 70 * Math.cos(hOut), y: q0.y + 70 * Math.sin(hOut) };
    const turnIn: Step = { kind: 'arc', R: ARC_R, turn: hIn - DOWN };
    const turnOut: Step = { kind: 'arc', R: ARC_R, turn: DOWN - hOut };
    const e = trace({ x: 0, y: 0 }, DOWN, [turnIn]).end;
    const entry = { x: sideIn.x - e.x, y: sideIn.y - e.y };
    const exit = trace(sideOut, hOut, [turnOut]).end;
    return { sideIn, sideOut, turnIn, turnOut, hOut, entry, exit, mid: [p0, q0] };
  };
  const exitOf = (list: SceneStops['stops']): Pt =>
    list.length > 1 ? arcEnds(list).exit : (list[list.length - 1] as SceneStops['stops'][number]).pt;
  const entryOf = (list: SceneStops['stops']): Pt =>
    list.length > 1 ? arcEnds(list).entry : (list[0] as SceneStops['stops'][number]).pt;

  scenes.forEach((s, i) => {
    const list = s.stops;
    if (list.length === 0) return;
    if (list.length === 1) {
      const st = list[0] as SceneStops['stops'][number];
      fix(st.key, st.pt, st.tilt);
    } else {
      // A neck arc: quarter turn from down to rightward, a short run, the arc's own stops, a short
      // run, and a quarter turn back down.
      const g = arcEnds(list);
      const [p0, q0] = g.mid as [Pt, Pt];
      if (i > 0) points.push(g.entry);
      push(g.entry, trace(g.entry, DOWN, [g.turnIn]).pts);
      points.push(g.sideIn);
      points.push({ x: (g.sideIn.x + p0.x) / 2, y: (g.sideIn.y + p0.y) / 2 });
      for (const st of list) fix(st.key, st.pt, st.tilt);
      points.push({ x: (g.sideOut.x + q0.x) / 2, y: (g.sideOut.y + q0.y) / 2 });
      points.push(g.sideOut);
      push(g.sideOut, trace(g.sideOut, g.hOut, [g.turnOut]).pts);
      points.push(g.exit);
      const ys = [g.sideIn.y, g.sideOut.y, ...list.map((st) => st.pt.y)];
      arcs.push([Math.min(...ys) - 30, Math.max(...ys) + 30]);
    }
    const next = scenes[i + 1];
    if (!next || next.stops.length === 0) return; // the line ENDS at the last body
    const a = exitOf(list);
    const b = entryOf(next.stops);
    const prev = floors[floors.length - 1];
    let run: Pt[] | null = null;
    let floor: GuideLine['floors'][number] | null = null;
    // A narrow viewport may leave no meander inside the margins: keep the one that strays least.
    let best: { pts: Pt[]; over: number; floor: GuideLine['floors'][number] } | null = null;
    for (let t = 0; t < TRIES && !run; t++) {
      const tame = t >= TRIES - 12; // the last tries: small, even swings
      const bends = tame ? 2 + (t % 2) : 2 + Math.floor(rand() * 3);
      const open: 1 | -1 = rand() < 0.5 ? 1 : -1;
      // No two floors alike: a new bend count or a new opening side.
      if (prev && prev.bends === bends && prev.side === open) continue;
      const { swings, weights } = shape(rand, bends, tame);
      const steps = meander(a, b, DOWN, swings, weights, open);
      if (!steps) continue;
      const pts = landed(a, DOWN, steps, b);
      const over = overflow(pts, lo, hi);
      if (over === 0) {
        run = pts;
        floor = { bends, side: open, tame };
      } else if (!best || over < best.over) best = { pts, over, floor: { bends, side: open, tame } };
    }
    if (!run && best) {
      run = best.pts;
      floor = best.floor;
    }
    if (!run) {
      // Nothing solved at all (bodies almost level): a straight run.
      run = landed(
        a,
        Math.atan2(b.y - a.y, b.x - a.x),
        [{ kind: 'line', len: Math.hypot(b.x - a.x, b.y - a.y) }],
        b,
      );
      floor = { bends: 0, side: 0, tame: true };
    }
    floors.push(floor as GuideLine['floors'][number]);
    // The run's last point is the next entry (pushed by the next scene).
    push(a, run);
  });
  // Phantom ends on the meander's own circle of curvature (the line runs straight down through the
  // first and last bodies): the mirror of the neighbouring point across the horizontal through the end.
  const p1 = points[0] as Pt;
  const p2 = points[1] ?? p1;
  const q1 = points[points.length - 1] as Pt;
  const q2 = points[points.length - 2] ?? q1;
  const ends = { start: { x: p2.x, y: 2 * p1.y - p2.y }, end: { x: q2.x, y: 2 * q1.y - q2.y } };
  return { points, keyed, curve: catmullRom(points, ends), arcs, floors };
}

/* ------------------------------------------------------------------ flights */

/**
 * Pak's free flight UP for one trip, returned from the upper neck point A (u = 0) to the lower one B
 * (u = 1), so the way up runs it backwards. Traced from B pointing up: 2–3 wide swoops, sometimes a
 * lazy loop at a swoop's end, up past A to one side, over the top (a half-circle hook: the overshoot)
 * and down onto A.
 */
export function flightCurve(A: Pt, B: Pt, safe: { min: number; max: number }, seed: number): Curve {
  const rand = mulberry32((seed * 2654435761) >>> 0);
  const lo = safe.min + MARGIN;
  const hi = safe.max - MARGIN;
  for (let t = 0; t <= TRIES; t++) {
    const tame = t === TRIES;
    const g = rand() < 0.5 ? 1 : -1; // the side the hook comes over from
    const drop = tame ? 40 : 40 + rand() * 50; // the settle onto A after the hook
    const H = { x: A.x + 2 * HOOK_R * g, y: A.y - drop };
    const bends = tame ? 2 : 2 + Math.floor(rand() * 2);
    const open: 1 | -1 = rand() < 0.5 ? 1 : -1;
    const { swings, weights } = shape(rand, bends, tame);
    const steps = meander(
      B,
      H,
      UP,
      swings.map((w) => w * 1.08),
      weights,
      open,
    );
    if (!steps) continue;
    // A lazy loop, about one flight in three, at a swoop's end (heading straight up there, so a full
    // circle slots in without a kink).
    if (!tame && rand() < 0.34) {
      const at = 1 + Math.floor(rand() * (steps.length - 1));
      steps.splice(at, 0, { kind: 'arc', R: LOOP_R, turn: (rand() < 0.5 ? 1 : -1) * 2 * Math.PI });
    }
    const up = landed(B, UP, steps, H);
    // The hook: over the top toward A, then straight down onto it.
    const hook = trace(H, UP, [
      { kind: 'arc', R: HOOK_R, turn: -g * Math.PI },
      { kind: 'line', len: drop },
    ]).pts;
    const path = [B, ...up, ...hook];
    if (!tame && !inside(path, lo, hi)) continue;
    // Thinned, then reversed: u = 0 at A (the upper neck point), 1 at B.
    return catmullRom([A, ...thin([...path, A], 16).reverse(), B]);
  }
  return catmullRom([A, B]);
}

/** Position on a curve at arc-length fraction u (0..1), from a lookup table. */
export function curveSampler(curve: Curve): (u: number) => Pt & { angle: number } {
  const pts = sampleCurve(curve, 16);
  const acc = [0];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1] as Pt;
    const b = pts[i] as Pt;
    acc.push((acc[i - 1] as number) + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const total = acc[acc.length - 1] || 1;
  return (u: number) => {
    const L = Math.max(0, Math.min(1, u)) * total;
    let lo = 0;
    let hi = acc.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if ((acc[m] as number) <= L) lo = m;
      else hi = m;
    }
    const a = pts[lo] as Pt;
    const b = pts[hi] as Pt;
    const seg = (acc[hi] as number) - (acc[lo] as number) || 1;
    const t = (L - (acc[lo] as number)) / seg;
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI,
    };
  };
}
