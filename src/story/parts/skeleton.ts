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
} as const;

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
