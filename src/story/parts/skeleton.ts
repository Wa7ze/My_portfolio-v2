/*
 * The body skeleton shared by the kinematics (rig.tsx, lib/armSolver.ts) and the drawing (body.tsx):
 * joint positions and FIXED bone lengths, in a body frame whose origin is the hip, facing +x.
 */
export const RIG = {
  neck: { x: 12, y: -196 },
  shoulderN: { x: 8, y: -160 },
  shoulderF: { x: -4, y: -158 },
  hipN: { x: 6, y: 0 },
  hipF: { x: -8, y: -3 },
  upper: 92,
  fore: 84,
  thigh: 118,
  shin: 112,
  /**
   * The spine in two segments (STORY.md "FULL BODY RIG": pelvis > lower spine > upper spine > neck).
   * A pose's `lean` is split: the lower spine (stomach) bends `lower` of it at the hip, the upper spine
   * (chest, shoulders, neck) the rest about `mid`, so the stomach compresses when the body leans.
   */
  spine: { mid: { x: 2, y: -88 }, lower: 0.4 },
} as const;

/** Rotations of the two spine segments for a pose's total lean (lower at the hip, upper at mid-spine). */
export const spineRotations = (lean: number): [number, number] => [
  lean * RIG.spine.lower,
  lean * (1 - RIG.spine.lower),
];

/**
 * Outfits (STORY.md "Characters"): the client (shirt, tie, trousers), the ops person (plain casual),
 * the developer at the desk (black on black), the developer in the meeting (suit on top, red heart
 * shorts underneath).
 */
export type Skin = 'client' | 'ops' | 'dev' | 'devMeeting';
export type Limb3 = readonly [number, number, number];

export interface Pose {
  root: number;
  lean: number;
  armN: Limb3;
  armF: Limb3;
  legN: Limb3;
  legF: Limb3;
}

export const HAND_SHAPES = ['rest', 'open', 'point', 'fist', 'thumb', 'claw', 'interlace'] as const;
export type HandShape = (typeof HAND_SHAPES)[number];
