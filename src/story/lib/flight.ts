import { GLIDE } from './glide';
import { gsap, MotionPathPlugin } from '../../lib/gsap';
import type { Pt } from '../world';
import { flightRegistry, swerveCurve } from './swervePath';

/** Max bank angle of a gliding object (STORY.md: it "banks gently into each turn"). */
const MAX_BANK = 25;

/**
 * Adds a paper-plane glide to the timeline: `target` follows a wide swerve path (never rendered) from
 * `from` to `to`, easing out of the launch and into the landing, banking gently with each turn.
 * The bank is derived from the path angle relative to the overall direction, so it is exactly the
 * same on every replay (scrubbing back or forward).
 */
export function fly(
  tl: gsap.core.Timeline,
  name: string,
  target: string,
  from: Pt,
  to: Pt,
  seed: number,
  range: { min: number; max: number; amplitude: number; swerves?: number },
  at: number,
  duration: number,
) {
  const curve = swerveCurve(from, to, seed, {
    swerves: range.swerves ?? 3,
    amplitude: range.amplitude,
    min: range.min,
    max: range.max,
  });
  flightRegistry[name] = curve.d;
  const raw = MotionPathPlugin.getRawPath(curve.d);
  MotionPathPlugin.cacheRawPathMeasurements(raw);
  const setRot = gsap.quickSetter(target, 'rotation') as (v: number) => void;
  const angleAt = (r: number) =>
    (MotionPathPlugin.getPositionOnPath(raw, Math.min(1, Math.max(0, r)), true) as { angle: number }).angle;
  tl.to(
    target,
    {
      motionPath: { path: curve.d },
      duration,
      ease: GLIDE,
      onUpdate(this: gsap.core.Tween) {
        // Bank into the turn: proportional to how fast the heading is changing here.
        const r = this.ratio;
        let turn = angleAt(r + 0.015) - angleAt(r - 0.015);
        turn = ((turn + 540) % 360) - 180;
        setRot(Math.max(-MAX_BANK, Math.min(MAX_BANK, turn * 0.6)));
      },
    },
    at,
  );
}
