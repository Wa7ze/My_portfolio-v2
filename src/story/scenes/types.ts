import type { FC } from 'react';
import type { SectionId } from '../../content/types';
import type { Tone } from '../config';
import type { Neon } from '../parts/neon';
import type { IdleChannel } from '../lib/idle';
import type { Pt } from '../world';

/** A normalized slice of total page scroll progress: [start, end] within 0..1. */
export type ProgressRange = readonly [start: number, end: number];

/** Which character Pak's head plays while docked. Accessories belong to the role (client ⇒ glasses). */
export type Role = 'client' | 'ops' | 'dev';

/** A head point ON the guiding line (scene-local), with the head's tilt there. */
export type HeadPoint = Pt & { tilt?: number };

export interface SceneBuildContext {
  /** prefers-reduced-motion: add static key frames (instant sets) instead of motion. */
  reduced: boolean;
  /** World y of this scene's top edge (scene index × 1080). */
  origin: number;
  /** Horizontal safe range (local x) for travelling elements: inside the viewport's 4% margins. */
  safe: { min: number; max: number };
  /** Max flight swerve amplitude (local units): ~40% of the viewport width. */
  flightAmp: number;
  /**
   * Slides the head ALONG the guiding line between two of this scene's stops (e.g. Section 4 leans),
   * with the given timing, so it stays on the line and on the neck.
   */
  slideHead: (from: string, to: string, at: number, duration: number, ease: string) => void;
}

/**
 * One story section ("scene"). See docs/STORY_DEV.md.
 *  - Draws in LOCAL coordinates of a 1920×1080 frame, split into 3 parallax layers (+ an optional
 *    `top` layer above everything). Element ids are prefixed with the scene id.
 *  - The guiding line passes EXACTLY through `dock` (the head point on this body) and through any
 *    extra `stops` (in travel order). The head arrives at `dock` and departs from `depart`.
 *  - `build` adds the scene's own tweens to the master timeline (duration 1 = whole page).
 *  - `idle` returns looping tweens; `channels` returns idle-driver channels (lib/idle.ts).
 */
export interface StoryScene {
  id: string;
  /**
   * The content sections this scene is tied to, in page order (STORY.md "Section mapping"). The scene
   * starts when the first one lands and its trip plays in the gap after the last one.
   */
  sections: readonly SectionId[];
  /** Story-time range (the authored timing; mapped onto the real section positions, lib/scrollMap). */
  range: ProgressRange;
  /** Base tone of the floor (STORY.md "Color system": scenes alternate 0, 1, 0, …). */
  tone: Tone;
  /** The floor's neon accent (rim light, room glow, pendant light, sign). */
  neon: Neon;
  /**
   * Near = the characters' near (right) arms, drawn ABOVE Pak's head at the mid camera (STORY.md:
   * the right arm is always in front of the head and torso; the left arm stays in Mid, behind).
   */
  layers: { Bg?: FC; Mid: FC; Near?: FC; Fg?: FC; Top?: FC };
  role: Role;
  /** Role gear worn by the head while docked here (S3: an over-ear headset). */
  gear?: 'headset';
  /** Head point where the head stops on arrival (local). */
  dock: HeadPoint;
  /** All head points of this scene on the line, in travel order (default: just `dock`). */
  stops?: readonly { key: string; at: HeadPoint }[];
  /** Key of the stop the head leaves from (default 'dock'). */
  depart?: string;
  /**
   * Head timing in ABSOLUTE story time: when the head comes to rest on this
   * body (`arrive`; omitted for the first scene) and when it leaves (`depart`; omitted for the last).
   * The trip between two bodies runs from one scene's `depart` to the next scene's `arrive`.
   */
  head: { arrive?: number; depart?: number };
  build: (tl: gsap.core.Timeline, range: ProgressRange, ctx: SceneBuildContext) => void;
  idle?: () => gsap.core.Animation[];
  channels?: () => IdleChannel[];
}

/** Absolute progress of a fraction `f` inside `range`. */
export const at = (range: ProgressRange, f: number) => range[0] + (range[1] - range[0]) * f;
/** Absolute duration of a fraction span inside `range`. */
export const span = (range: ProgressRange, f: number) => (range[1] - range[0]) * f;
