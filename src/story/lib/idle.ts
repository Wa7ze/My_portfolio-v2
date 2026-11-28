import { gsap } from '../../lib/gsap';

/*
 * Idle micro-motion driver (STORY.md: idle motion "uses separate looping tweens, independent of
 * scroll"; "small idle motion on the arms at all times").
 *
 * One gsap.ticker callback drives every channel:   value = base + gate(progress) × amp × wave(time)
 *  - `wave` is time-based (never scroll-locked): a sine sway, typing tap bursts, a scratch, a tremble,
 *    a heartbeat, a flicker.
 *  - `gate` fades a gesture's idle in and out with the moment it belongs to (e.g. scratching only while
 *    the head sits on the developer), read from the scrubbed timeline's CURRENT progress. Scrubbing
 *    back therefore fades it out again; the idle itself stays time-based.
 * Channels only ever touch dedicated idle groups (rig `-i` groups, glow wrappers), never a property
 * the scrubbed timeline animates.
 */

export type Wave = 'sine' | 'tap' | 'scratch' | 'tremble' | 'beat' | 'flicker';

export interface IdleChannel {
  /** CSS selector of the idle group. */
  target: string;
  prop: 'rotation' | 'x' | 'y' | 'scale' | 'scaleY' | 'opacity';
  amp: number;
  base?: number;
  wave?: Wave;
  /** Cycles per second (default per wave). */
  freq?: number;
  /** Phase offset in cycles. */
  phase?: number;
  /** Progress window [start, end] in which the channel is active (faded over `fade`). */
  gate?: readonly [number, number];
  fade?: number;
  /** svgOrigin for transform props (default "0 0", the joint). */
  origin?: string;
}

const TAU = Math.PI * 2;
const DEFAULT_FREQ: Record<Wave, number> = {
  sine: 0.35,
  tap: 0.6,
  scratch: 3.2,
  tremble: 1,
  beat: 0.9,
  flicker: 1,
};

function wave(kind: Wave, t: number): number {
  const c = t - Math.floor(t); // cycle position 0..1
  switch (kind) {
    case 'sine':
      return Math.sin(TAU * t);
    case 'tap': {
      // Typing bursts: ~6 quick taps in the first 55% of each cycle, then a pause.
      if (c > 0.55) return 0;
      return Math.max(0, Math.sin(TAU * (c / 0.55) * 6));
    }
    case 'scratch':
      return Math.sin(TAU * t);
    case 'tremble':
      return 0.6 * Math.sin(TAU * 11 * t) + 0.4 * Math.sin(TAU * 17.3 * t);
    case 'beat': {
      // Heartbeat: two soft pulses (lub-dub) per cycle.
      const pulse = (x: number) => Math.exp(-((x * 14) ** 2));
      return pulse(c) + 0.6 * pulse(c - 0.22);
    }
    case 'flicker':
      return Math.max(0, Math.sin(TAU * 7.3 * t) * Math.sin(TAU * 2.1 * t + 1.3));
  }
}

function gateWeight(p: number, gate: readonly [number, number] | undefined, fade: number): number {
  if (!gate) return 1;
  const [a, b] = gate;
  if (p <= a - fade || p >= b + fade) return 0;
  const up = Math.min(1, (p - (a - fade)) / fade);
  const down = Math.min(1, (b + fade - p) / fade);
  const w = Math.min(up, down);
  return w * w * (3 - 2 * w);
}

/** Starts the idle driver; returns a stop function. */
export function startIdle(channels: IdleChannel[], getProgress: () => number): () => void {
  const live = channels
    .filter((c) => document.querySelector(c.target))
    .map((c) => {
      if (c.prop !== 'opacity') gsap.set(c.target, { svgOrigin: c.origin ?? '0 0' });
      return { ...c, set: gsap.quickSetter(c.target, c.prop) as (v: number) => void };
    });
  const tick = (time: number) => {
    const p = getProgress();
    for (const c of live) {
      const w = gateWeight(p, c.gate, c.fade ?? 0.008);
      const kind = c.wave ?? 'sine';
      const v =
        (c.base ?? 0) + w * c.amp * wave(kind, time * (c.freq ?? DEFAULT_FREQ[kind]) + (c.phase ?? 0));
      c.set(v);
    }
  };
  gsap.ticker.add(tick);
  return () => gsap.ticker.remove(tick);
}
