import { gsap } from '../../lib/gsap';

/**
 * PACING: the speed profile of everything that travels (the head's trips, the camera, the flights).
 * Velocity ramps up over the first 22%, glides at a constant speed, then ramps down over the last 22%
 * (a trapezoid: peak 1.28× the average speed; power2.inOut peaks at 2×, sine.inOut at 1.57×). So
 * nothing rushes mid-way: every wheel step moves it a small, even distance.
 */
const RAMP = 0.22;
export const glide = (t: number) => {
  const a = RAMP;
  const k = 1 / (1 - a);
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  if (t < a) return (k * t * t) / (2 * a);
  if (t > 1 - a) return 1 - (k * (1 - t) * (1 - t)) / (2 * a);
  return k * (t - a / 2);
};

/** Registered ease name (usable in any tween's `ease`). */
export const GLIDE = 'story.glide';
gsap.registerEase(GLIDE, glide);
