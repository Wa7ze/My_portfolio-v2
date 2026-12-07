import { gsap } from '../../lib/gsap';
import { headAt, RIG, rot, upperPoint } from '../parts/rig';
import type { Pt } from '../world';

/*
 * Arm solver (STORY.md "Arms and limbs"). The scrubbed timeline never rotates arm joints. It moves
 * each HAND between named TARGETS (keys, desk, laptop, chin, back of the head, the SHIP word) and this
 * solver, once per frame, places the arm:
 *
 *   shoulder S (on the torso; follows lean, hip shift and breathing)
 *     └ upper arm  92 (fixed)   shoulder −185° … +55°   (0 = hanging; − = forward / up)
 *         └ forearm 82 (fixed)  elbow flexion 0° … 145° (ONE way: the forearm folds forward / up)
 *             └ hand            wrist −70° … +70° relative to the forearm
 *   (forearm = elbow → wrist pivot; its capsule is drawn 84 long and the hand pivots 2 inside its end)
 *
 * 2-bone IK (law of cosines) picks the elbow solution that bends the natural way and respects the
 * limits; an unreachable target is clamped to full reach, so bones never stretch. The pose is a pure
 * function of the scrubbed state (target keys + blend) and the body's current lean / breathing, so it
 * rewinds exactly and hands stay in contact with whatever they touch while the body moves.
 */

export const ARM_LIMITS = { shoulder: [-185, 55], elbow: [0, 145], wrist: [-70, 70] } as const;
const L1 = RIG.upper;
/** Elbow → wrist pivot (the forearm capsule is 84 long; the hand pivots 2 inside its rounded end). */
const L2 = RIG.fore - 2;

/** A hand target in scene-local coordinates; `a` = the hand's direction in degrees (90 = down). */
export interface HandTarget {
  x: number;
  y: number;
  a: number;
}
/** The body's current pose, for targets that follow the body (chin, back of the head). */
export interface BodyNow {
  hip: Pt;
  root: number;
  lean: number;
}
export interface TargetDef {
  at: (body: BodyNow) => HandTarget;
  /** The hand touches something here (keys, desk, chin, head): verified to stay in contact. */
  contact?: boolean;
}

/** A desk slab (local x range, top y). A hand never passes through it: it goes round the front edge. */
export interface DeskSlab {
  x1: number;
  x2: number;
  y: number;
}

/** Scrubbed per-arm state: the hand blends from target `from` to `to` (t 0→1), lifted on an arc. */
export interface ArmState {
  from: string;
  to: string;
  t: number;
  lift: number;
}

interface Arm {
  rig: string;
  side: 'N' | 'F';
  hip: Pt;
  targets: Record<string, TargetDef>;
  state: ArmState;
  desk?: DeskSlab;
  els: { s: Element | null; u: Element | null; l: Element | null; h: Element | null; fold: Element | null };
  /** The body groups the pose depends on (cached: no selector lookups per frame). */
  body: {
    root: Element | null;
    torso: Element | null;
    chest: Element | null;
    waist: Element | null;
    breath: Element | null;
  };
  /** Cached setters for the joint rotations (no tween per write). */
  set: { u?: (v: number) => void; l?: (v: number) => void; h?: (v: number) => void };
  /** The scene the arm belongs to (skipped while that scene is outside the render window). */
  scene: string | null;
  /** Inputs of the last solve: an arm is only re-solved (and re-written) when they change. */
  last: string;
  debug: { target: HandTarget; wrist: Pt; flex: number; shoulder: number; wrist_: number; contact: boolean };
}

const arms = new Map<string, Arm>();
const keyOf = (rig: string, side: 'N' | 'F') => `${rig}:${side}`;

/** Registers an arm with its targets and the starting target; returns its scrubbed state. */
export function registerArm(
  rig: string,
  side: 'N' | 'F',
  hip: Pt,
  targets: Record<string, TargetDef>,
  start: string,
  desk?: DeskSlab,
): ArmState {
  const state: ArmState = { from: start, to: start, t: 1, lift: 0 };
  const q = (s: string) => document.getElementById(`${rig}-arm${side}-${s}`);
  const arm: Arm = {
    rig,
    side,
    hip,
    targets,
    state,
    desk,
    els: { s: q('s'), u: q('u'), l: q('l'), h: q('h'), fold: q('fold') },
    body: {
      root: document.getElementById(`${rig}-root`),
      torso: document.getElementById(`${rig}-torso`),
      chest: document.getElementById(`${rig}-chest`),
      waist: document.getElementById(`${rig}-waist-fold`),
      breath: document.getElementById(`${rig}-breath`),
    },
    set: {},
    scene: q('s')?.closest('[data-scene]')?.getAttribute('data-scene') ?? null,
    last: '',
    debug: {
      target: { x: 0, y: 0, a: 0 },
      wrist: { x: 0, y: 0 },
      flex: 0,
      shoulder: 0,
      wrist_: 0,
      contact: false,
    },
  };
  for (const k of ['u', 'l', 'h'] as const) {
    const el = arm.els[k];
    if (!el) continue;
    gsap.set(el, { svgOrigin: '0 0' });
    arm.set[k] = gsap.quickSetter(el, 'rotation') as (v: number) => void;
  }
  arms.set(keyOf(rig, side), arm);
  knees.set(rig, kneesOf(rig));
  solveArm(arm);
  return state;
}

export function clearArms() {
  arms.clear();
  knees.clear();
  lastKey.clear();
}

const lastKey = new Map<string, string>();

/**
 * Scrubbed hand move: from the arm's previous target to `to`, over `duration` with a soft ease.
 * `lift` raises the hand on an arc (to clear the desk edge). Call in time order per arm.
 */
export function armTo(
  tl: gsap.core.Timeline,
  rig: string,
  side: 'N' | 'F',
  to: string,
  at: number,
  duration: number,
  { ease = 'sine.inOut', lift = 0 }: { ease?: string; lift?: number } = {},
) {
  const arm = arms.get(keyOf(rig, side));
  if (!arm) throw new Error(`armTo: ${rig}:${side} not registered`);
  const from = lastKey.get(keyOf(rig, side)) ?? arm.state.to;
  tl.set(arm.state, { from, to, t: 0, lift }, at);
  tl.to(arm.state, { t: 1, duration, ease }, at);
  lastKey.set(keyOf(rig, side), to);
}

/** Instant target change (reduced-motion key frames). */
export function armSet(tl: gsap.core.Timeline, rig: string, side: 'N' | 'F', to: string, at: number) {
  const arm = arms.get(keyOf(rig, side));
  if (!arm) return;
  const from = lastKey.get(keyOf(rig, side)) ?? arm.state.to;
  tl.set(arm.state, { from, to, t: 1, lift: 0 }, at);
  lastKey.set(keyOf(rig, side), to);
}

/** Direct access (the time-based intro drives the S0 client's state itself). */
export const armStateOf = (rig: string, side: 'N' | 'F') => arms.get(keyOf(rig, side))?.state;

/* ------------------------------------------------------------------ solving */

const norm = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const smooth = (x: number) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};
const D = Math.PI / 180;
/** Closest reach for the max elbow flexion (145°): the hand can't come nearer the shoulder. */
const D_MIN = Math.sqrt(L1 * L1 + L2 * L2 - 2 * L1 * L2 * Math.cos((180 - ARM_LIMITS.elbow[1]) * D));
const shoulderOk = (r: number) => r <= ARM_LIMITS.shoulder[1] || r >= 360 + ARM_LIMITS.shoulder[0];

/** Solves the 2-bone chain in the torso frame. Returns upper / forearm directions (deg, 90 = down). */
function ik(v: Pt): { u: number; f: number; flex: number } {
  const d0 = Math.hypot(v.x, v.y) || 1;
  const d = clamp(d0, D_MIN + 0.01, L1 + L2 - 0.5);
  const phi = Math.atan2(v.y, v.x) / D;
  const alpha = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)) / D;
  const tx = (v.x / d0) * d;
  const ty = (v.y / d0) * d;
  let best: { u: number; f: number; flex: number; score: number } | null = null;
  for (const s of [1, -1]) {
    const u = phi + s * alpha;
    const ex = L1 * Math.cos(u * D);
    const ey = L1 * Math.sin(u * D);
    const f = Math.atan2(ty - ey, tx - ex) / D;
    const flex = -norm(f - u);
    const r = (((u - 90) % 360) + 360) % 360; // shoulder rotation in [0, 360)
    const score = (flex >= -0.5 && flex <= ARM_LIMITS.elbow[1] + 0.5 ? 0 : 10) + (shoulderOk(r) ? 0 : 1);
    if (!best || score < best.score) best = { u, f, flex, score };
  }
  if (!best) return { u: 90, f: 90, flex: 0 };
  let { u, f, flex } = best;
  // Clamp the shoulder (and re-aim the forearm from the clamped elbow) if the target asks too much.
  const r = (((u - 90) % 360) + 360) % 360;
  if (!shoulderOk(r)) {
    // Nearest limit: +55° (raised back) or −185° (raised forward over the head).
    const lim =
      r - ARM_LIMITS.shoulder[1] < 360 + ARM_LIMITS.shoulder[0] - r
        ? ARM_LIMITS.shoulder[1]
        : ARM_LIMITS.shoulder[0];
    u = lim + 90;
    const ex = L1 * Math.cos(u * D);
    const ey = L1 * Math.sin(u * D);
    f = Math.atan2(ty - ey, tx - ex) / D;
    flex = clamp(-norm(f - u), 0, ARM_LIMITS.elbow[1]);
    f = u - flex;
  }
  flex = clamp(flex, 0, ARM_LIMITS.elbow[1]);
  return { u, f: u - flex, flex };
}

/** Clearance of the waypoint in front of the desk's front edge (local units). */
const EDGE_GAP = { x: 14, y: 16 };

/**
 * The hand's path from A to B at blend t. Straight (lifted on an arc by `lift`), except when the
 * straight line would pass through the desk slab (one end under the desk top, the path reaching past
 * the front edge): then it curves smoothly through a waypoint just in front of and above the edge
 * (a quadratic through that point), the way a hand comes up from the lap onto a desk.
 */
function handPath(A: Pt, B: Pt, t: number, lift: number, desk?: DeskSlab): Pt {
  const crosses =
    desk !== undefined && A.y > desk.y !== B.y > desk.y && Math.max(A.x, B.x) > desk.x1 - EDGE_GAP.x;
  if (!crosses) {
    return { x: A.x + (B.x - A.x) * t, y: A.y + (B.y - A.y) * t - lift * Math.sin(Math.PI * t) };
  }
  const V = { x: desk.x1 - EDGE_GAP.x, y: desk.y - EDGE_GAP.y };
  const C = { x: 2 * V.x - (A.x + B.x) / 2, y: 2 * V.y - (A.y + B.y) / 2 };
  const u = 1 - t;
  return {
    x: u * u * A.x + 2 * u * t * C.x + t * t * B.x,
    y: u * u * A.y + 2 * u * t * C.y + t * t * B.y,
  };
}

const num = (el: Element | null, prop: string, d: number) =>
  el ? Number(gsap.getProperty(el, prop)) || d : d;

function solveArm(arm: Arm, force = false) {
  const { side, hip, targets, state, els } = arm;
  const root = num(arm.body.root, 'rotation', 0);
  // The two spine segments (parts/rig.tsx spineRotations) add up to the pose's lean.
  const lean = num(arm.body.torso, 'rotation', 0) + num(arm.body.chest, 'rotation', 0);
  const breath = num(arm.body.breath, 'scaleY', 1);
  // Dirty check (perf budget): nothing moved → the arm is already placed.
  const inputs = `${state.from}|${state.to}|${state.t.toFixed(5)}|${state.lift}|${root.toFixed(3)}|${lean.toFixed(3)}|${breath.toFixed(5)}`;
  if (!force && inputs === arm.last) return;
  arm.last = inputs;
  const frame = root + lean;
  const body: BodyNow = { hip, root, lean };
  const base = side === 'N' ? RIG.shoulderN : RIG.shoulderF;
  const sLocal = { x: base.x, y: base.y * breath };
  const sWorld = upperPoint(hip, root, lean, sLocal);
  // The stomach compresses as the body leans forward: the waist crease deepens with it.
  arm.body.waist?.setAttribute('opacity', foldOpacity(lean, 4, 18));

  const A = (targets[state.from] ?? targets[state.to])?.at(body);
  const B = targets[state.to]?.at(body);
  if (!A || !B) return;
  const t = clamp(state.t, 0, 1);
  const p = handPath(A, B, t, state.lift, arm.desk);
  const tgt: HandTarget = {
    x: p.x,
    y: p.y,
    // The wrist settles last: its orientation trails the hand's position.
    a: A.a + norm(B.a - A.a) * smooth((t - 0.15) / 0.85),
  };
  const v = rot({ x: tgt.x - sWorld.x, y: tgt.y - sWorld.y }, -frame);
  const { u, f, flex } = ik(v);
  const wrist = clamp(norm(tgt.a - frame - f), ARM_LIMITS.wrist[0], ARM_LIMITS.wrist[1]);

  els.s?.setAttribute('transform', `translate(${sLocal.x.toFixed(2)} ${sLocal.y.toFixed(2)})`);
  arm.set.u?.(u - 90);
  arm.set.l?.(f - u);
  arm.set.h?.(wrist);
  // Sleeve / skin creases at the elbow deepen with the bend (clothes follow the joints).
  els.fold?.setAttribute('opacity', foldOpacity(flex, 30, 120));

  const elbow = { x: L1 * Math.cos(u * D), y: L1 * Math.sin(u * D) };
  const wl = { x: elbow.x + L2 * Math.cos(f * D), y: elbow.y + L2 * Math.sin(f * D) };
  const ww = rot(wl, frame);
  const settled = t === 0 || t === 1;
  const key = t === 0 ? state.from : state.to;
  arm.debug = {
    target: tgt,
    wrist: { x: sWorld.x + ww.x, y: sWorld.y + ww.y },
    flex,
    shoulder: norm(u - 90),
    wrist_: wrist,
    contact: settled && Boolean(targets[key]?.contact) && state.lift === 0,
  };
}

/** Crease opacity for a joint bend (degrees): none below `from`, full at `to`. */
function foldOpacity(bend: number, from: number, to: number): string {
  return clamp((Math.abs(bend) - from) / (to - from), 0, 1).toFixed(3);
}

interface Knee {
  fold: Element;
  leg: Element | null;
  last: string;
}
/** Knee creases per rig (cached elements). */
const knees = new Map<string, { scene: string | null; list: Knee[] }>();
function kneesOf(rig: string) {
  const list = (['N', 'F'] as const).flatMap((side) => {
    const fold = document.getElementById(`${rig}-leg${side}-fold`);
    return fold ? [{ fold, leg: document.getElementById(`${rig}-leg${side}-l`), last: '' }] : [];
  });
  const any = list[0]?.fold ?? document.getElementById(`${rig}-root`);
  return { scene: any?.closest('[data-scene]')?.getAttribute('data-scene') ?? null, list };
}

/** Knee creases of every registered rig follow the (scrubbed) knee bend. */
function solveKneeFolds(force: boolean) {
  for (const { scene, list } of knees.values()) {
    if (!force && !isLive(scene)) continue;
    for (const k of list) {
      const v = foldOpacity(num(k.leg, 'rotation', 0), 25, 95);
      if (v === k.last) continue;
      k.last = v;
      k.fold.setAttribute('opacity', v);
    }
  }
}

/** Which scenes are rendered (lib/sceneWindow.ts); arms of hidden scenes are not solved. */
let isLive: (scene: string | null) => boolean = () => true;
export function setArmFilter(fn: ((scene: string | null) => boolean) | null) {
  isLive = fn ?? (() => true);
}

const solveAll = (force = false) => {
  arms.forEach((a) => {
    if (force || isLive(a.scene)) solveArm(a, force);
  });
  solveKneeFolds(force);
};

/** Solves every arm now (the checks scrub the detached timeline and need the pose immediately). */
export const solveArmsNow = () => solveAll(true);

/** Starts the per-frame solver; returns a stop function. */
export function startArmSolver(): () => void {
  const tick = () => solveAll();
  solveAll(true);
  gsap.ticker.add(tick);
  return () => gsap.ticker.remove(tick);
}

/** Snapshot for the ?debug tooling and the arm checks. */
export function armDebug() {
  return [...arms.values()].map((a) => ({
    arm: keyOf(a.rig, a.side),
    from: a.state.from,
    to: a.state.to,
    t: a.state.t,
    ...a.debug,
  }));
}

/** Head point of a body in its CURRENT pose (hands on the head follow it; the flying head is ignored). */
export const headOf = (body: BodyNow) => headAt(body.hip, { root: body.root, lean: body.lean });
