import { gsap } from '../../lib/gsap';
import { HEAD_H, type Pt } from '../world';
import { HAND_SHAPES, RIG, spineRotations, type HandShape, type Limb3, type Pose } from './skeleton';

/*
 * Human, jointed bodies: KINEMATICS (STORY.md "Characters" + "Arms and limbs"). Side / ¾ profile,
 * facing +x. The drawing (outfits, shading, hands, shoes) is in body.tsx; the skeleton in skeleton.ts.
 * A body is a tree of joints; every joint is three nested groups:
 *
 *   static translate (joint position) > `${joint}-i` IDLE group (ticker-driven, lib/idle.ts)
 *                                      > `${joint}` POSE group (scrubbed timeline)
 *
 * so idle micro-motion (sway, taps, scratching, tremble) never fights the scrubbed poses.
 *
 *   root (hip; rotate = hip shift / chair tip)
 *   ├─ leg F  hip ▸ thigh ▸ knee ▸ shin ▸ ankle ▸ shoe
 *   ├─ hips (seat)
 *   ├─ torso = lower spine (rotate lean × 0.4 at the hip): stomach, waist, hips of the clothes
 *   │   └─ chest = upper spine (rotate lean × 0.6 at mid-spine) > far arm, breath (idle scaleY) >
 *   │      chest, shoulder line, clothes, neck stub
 *   ├─ leg N
 *   └─ (the near arm is NOT here: <RigNear> draws it in the scene's `Near` layer, above Pak's head,
 *       inside a twin chain root-n > torso-near that the root and torso lean also drive)
 *
 * Arms: shoulder ▸ upper arm ▸ elbow ▸ forearm ▸ wrist ▸ hand. Hands have stacked SHAPES (rest, open
 * palm, point, fist, thumbs-up, tense claw, interlaced) switched by opacity.
 * Angles are SVG rotations in degrees (clockwise +). Limbs rest pointing DOWN (+y). Torso lean > 0
 * tips the chest forward (+x). Poses are plain data built with 2-bone IK (`makePose`).
 */

export { RIG, spineRotations, type Limb3, type Pose, type Skin } from './skeleton';

/* ------------------------------------------------------------------ kinematics */

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
export function rot(p: Pt, a: number): Pt {
  const c = Math.cos(rad(a));
  const s = Math.sin(rad(a));
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
}
const add = (a: Pt, b: Pt): Pt => ({ x: a.x + b.x, y: a.y + b.y });

const MID = RIG.spine.mid;
const LOWER = RIG.spine.lower;

/**
 * A point of the UPPER body (chest, shoulders, neck; body coordinates) to scene-local, through the
 * chain hip > lower spine (root + lower share) > mid-spine > upper spine (root + lean).
 */
export function upperPoint(hip: Pt, root: number, lean: number, p: Pt): Pt {
  const mid = add(hip, rot(MID, root + lean * LOWER));
  return add(mid, rot({ x: p.x - MID.x, y: p.y - MID.y }, root + lean));
}

/** The inverse: a scene-local point in the upper body's frame (body coordinates). */
export function toUpper(hip: Pt, root: number, lean: number, q: Pt): Pt {
  const mid = add(hip, rot(MID, root + lean * LOWER));
  return add(MID, rot({ x: q.x - mid.x, y: q.y - mid.y }, -(root + lean)));
}

/**
 * 2-bone IK in the parent's frame. Returns [upper, lower] rotations so that a chain starting at
 * `base` reaches `target`. `bend` (±1) picks the side the middle joint bends to.
 */
function ik(base: Pt, target: Pt, l1: number, l2: number, bend: 1 | -1): [number, number] {
  const v = { x: target.x - base.x, y: target.y - base.y };
  const d = Math.min(l1 + l2 - 0.5, Math.max(Math.abs(l1 - l2) + 0.5, Math.hypot(v.x, v.y)));
  const phi = deg(Math.atan2(v.y, v.x));
  const alpha = deg(Math.acos((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  const gamma = deg(Math.acos((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2)));
  const upperDir = phi + bend * alpha;
  const lowerDir = upperDir - bend * (180 - gamma);
  return [upperDir - 90, lowerDir - upperDir];
}

type Reach = Pt | Limb3;
const isPt = (r: Reach): r is Pt => !Array.isArray(r);

export interface PoseSpec {
  /** Hip position (scene-local); targets are scene-local too. */
  hip: Pt;
  root?: number;
  lean?: number;
  handN: Reach;
  handF: Reach;
  footN: Reach;
  footF: Reach;
  /** Elbow / knee bend sides and hand / foot angles (relative to the forearm / shin). */
  elbowN?: 1 | -1;
  elbowF?: 1 | -1;
  kneeN?: 1 | -1;
  kneeF?: 1 | -1;
  wristN?: number;
  wristF?: number;
  ankleN?: number;
  ankleF?: number;
}

/** Builds a pose from hand / foot targets (IK) or explicit angles. */
export function makePose(spec: PoseSpec): Pose {
  const root = spec.root ?? 0;
  const lean = spec.lean ?? 0;
  const local = (p: Pt, frame: number) => rot({ x: p.x - spec.hip.x, y: p.y - spec.hip.y }, -frame);
  const arm = (reach: Reach, shoulder: Pt, bend: 1 | -1, wrist: number): Limb3 => {
    if (!isPt(reach)) return reach;
    const [a, b] = ik(shoulder, toUpper(spec.hip, root, lean, reach), RIG.upper, RIG.fore, bend);
    return [a, b, wrist];
  };
  const leg = (reach: Reach, hip: Pt, bend: 1 | -1, ankle: number): Limb3 => {
    if (!isPt(reach)) return reach;
    const [a, b] = ik(hip, local(reach, root), RIG.thigh, RIG.shin, bend);
    return [a, b, ankle - (a + b) - root]; // keep the shoe flat on the floor
  };
  return {
    root,
    lean,
    armN: arm(spec.handN, RIG.shoulderN, spec.elbowN ?? 1, spec.wristN ?? 0),
    armF: arm(spec.handF, RIG.shoulderF, spec.elbowF ?? 1, spec.wristF ?? 0),
    legN: leg(spec.footN, RIG.hipN, spec.kneeN ?? -1, spec.ankleN ?? 0),
    legF: leg(spec.footF, RIG.hipF, spec.kneeF ?? -1, spec.ankleF ?? 0),
  };
}

/** Top of the neck stub (where the head's bottom sits), scene-local. */
export function neckAt(hip: Pt, pose: Pick<Pose, 'root' | 'lean'>): Pt {
  return upperPoint(hip, pose.root, pose.lean, RIG.neck);
}

/** Head centre + tilt for a head docked on this pose (the head tilts by half the lean). */
export function headAt(hip: Pt, pose: Pick<Pose, 'root' | 'lean'>): Pt & { tilt: number } {
  const tilt = (pose.root + pose.lean) * 0.5;
  const c = add(neckAt(hip, pose), rot({ x: 0, y: -HEAD_H / 2 }, tilt));
  return { ...c, tilt };
}

/** Shoulder position (scene-local) for a pose. */
export function shoulderAt(hip: Pt, pose: Pick<Pose, 'root' | 'lean'>, side: 'N' | 'F' = 'N'): Pt {
  return upperPoint(hip, pose.root, pose.lean, side === 'N' ? RIG.shoulderN : RIG.shoulderF);
}

/* ------------------------------------------------------------------ timeline helpers */

const JOINTS = [
  'root',
  'torso',
  'chest',
  'armN-u',
  'armN-l',
  'armN-h',
  'armF-u',
  'armF-l',
  'armF-h',
  'legN-u',
  'legN-l',
  'legN-f',
  'legF-u',
  'legF-l',
  'legF-f',
] as const;
type JointName = (typeof JOINTS)[number];

/** Chain depth of a joint (0 = leads, 2 = settles last) for overlapping action. */
const DEPTH: Record<JointName, number> = {
  root: 0,
  torso: 0,
  chest: 0,
  'armN-u': 0,
  'armN-l': 1,
  'armN-h': 2,
  'armF-u': 0,
  'armF-l': 1,
  'armF-h': 2,
  'legN-u': 0,
  'legN-l': 1,
  'legN-f': 2,
  'legF-u': 0,
  'legF-l': 1,
  'legF-f': 2,
};

function values(p: Pose): number[] {
  return [p.root, ...spineRotations(p.lean), ...p.armN, ...p.armF, ...p.legN, ...p.legF];
}

/**
 * DOM target(s) of a joint. The near arm is drawn in its own layer ABOVE Pak's head (STORY.md: the
 * right arm is always in front of the head and torso), inside a twin chain `root-n > torso-near`,
 * so the root and the torso lean each drive two groups.
 */
const target = (id: string, j: JointName) =>
  j === 'torso'
    ? [`#${id}-torso`, `#${id}-torso-near`]
    : j === 'chest'
      ? [`#${id}-chest`, `#${id}-chest-near`]
      : j === 'root'
        ? [`#${id}-root`, `#${id}-root-n`]
        : `#${id}-${j}`;

/** Idle group ids of a rig (for lib/idle.ts channels; the root's idle also drives its twin). */
export const idleOf = (id: string, j: Exclude<JointName, 'torso' | 'chest'>) =>
  j === 'root' ? `#${id}-root-i, #${id}-root-n-i` : `#${id}-${j}-i`;

/** Sets every joint origin (each joint rotates about its own 0,0) and the starting pose. */
export function setPose(id: string, pose: Pose) {
  const v = values(pose);
  JOINTS.forEach((j, i) => {
    gsap.set(target(id, j), { svgOrigin: '0 0', rotation: v[i] });
    if (j !== 'torso' && j !== 'chest') gsap.set(idleOf(id, j), { svgOrigin: '0 0' });
  });
}

export interface PoseVars {
  duration: number;
  ease?: string;
  /**
   * Overlapping action (STORY.md "Arm expressions"): the shoulder / hip leads, the elbow / knee
   * follows `overlap × duration` later and the hand / foot settles last. 0 = all together.
   */
  overlap?: number;
  /** Ease for the trailing joints (default: a soft settle). */
  settle?: string;
}

/**
 * The scrubbed timeline only drives the BODY joints (hip shift, torso lean, legs). The arms are never
 * tweened joint by joint: the arm solver (lib/armSolver.ts) places them every frame from hand targets
 * with 2-bone IK and joint limits (STORY.md "Arms and limbs").
 */
const isArm = (j: JointName) => j.startsWith('arm');

/** Tweens the body joints (hip, torso, legs) to `pose` on the scrubbed timeline. */
export function poseTo(tl: gsap.core.Timeline, id: string, pose: Pose, vars: PoseVars, at: number) {
  const { duration, ease = 'sine.inOut', overlap = 0.12, settle = 'power2.out' } = vars;
  const v = values(pose);
  JOINTS.forEach((j, i) => {
    if (isArm(j)) return;
    const depth = DEPTH[j];
    const delay = depth * overlap * duration;
    tl.to(
      target(id, j),
      { rotation: v[i], duration: duration * (1 - overlap * 0.5 * depth), ease: depth === 0 ? ease : settle },
      at + delay,
    );
  });
}

/** Instant pose change (reduced-motion key frames). */
export function poseSet(tl: gsap.core.Timeline, id: string, pose: Pose, at: number) {
  const v = values(pose);
  JOINTS.forEach((j, i) => {
    if (!isArm(j)) tl.set(target(id, j), { rotation: v[i] }, at);
  });
}

/* ------------------------------------------------------------------ hands */

export { HAND_SHAPES, type HandShape } from './skeleton';

const handId = (id: string, side: 'N' | 'F', shape: HandShape) => `#${id}-arm${side}-hs-${shape}`;

/** Sets the starting hand shape (call from build). */
export function handInit(id: string, side: 'N' | 'F', shape: HandShape) {
  HAND_SHAPES.forEach((s) => gsap.set(handId(id, side, s), { opacity: s === shape ? 1 : 0 }));
}

/** Switches a hand shape on the scrubbed timeline (instant; reverses cleanly). */
export function handTo(tl: gsap.core.Timeline, id: string, side: 'N' | 'F', shape: HandShape, at: number) {
  HAND_SHAPES.forEach((s) => tl.set(handId(id, side, s), { opacity: s === shape ? 1 : 0 }, at));
}

/* ------------------------------------------------------------------ drawing */

export { Rig, RigNear, type RigProps } from './body';
