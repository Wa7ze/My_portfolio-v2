import { gsap } from '../../lib/gsap';
import { getTier, IDLE_INTERVAL, subscribeTier } from '../../lib/quality';
import { isSceneLive, onSceneWindow } from './sceneWindow';

/*
 * One clock for the looping idle tweens (fans, RGB, blinks, LEDs, neon flicker, breathing). STORY.md
 * "Performance budget":
 *  - the idle loops of scenes outside the render window are PAUSED (their clock is not advanced);
 *  - MEDIUM / LOW advance the loops at a lower rate (IDLE_INTERVAL);
 *  - LOW keeps only the breathing (tweens tagged `data: 'breathe'`); every other loop is rewound to
 *    its rest state (a flicker never freezes dimmed) and paused.
 * The loops stay time-based (never scroll-locked); the scrubbed master timeline is not involved.
 */
export interface IdleGroup {
  /** Scene id (null = not tied to a scene, e.g. the travelling head's blink). */
  scene: string | null;
  anims: gsap.core.Animation[];
}

const isBreath = (a: gsap.core.Animation) =>
  (a as gsap.core.Animation & { data?: unknown }).data === 'breathe';

export function startIdleClock(groups: IdleGroup[]): () => void {
  const clocks = groups.map((g) => {
    const tl = gsap.timeline({ paused: true });
    g.anims.forEach((a) => tl.add(a, 0));
    return { scene: g.scene, tl, anims: g.anims };
  });
  const t0 = gsap.ticker.time;
  let lastT = -Infinity;

  const applyTier = () => {
    const low = getTier() === 'low';
    for (const c of clocks) {
      for (const a of c.anims) {
        const off = low && !isBreath(a);
        if (off && !a.paused()) a.totalTime(0).paused(true);
        else if (!off && a.paused()) a.paused(false);
      }
    }
    lastT = -Infinity;
  };

  const tick = () => {
    const t = gsap.ticker.time - t0;
    if (t - lastT < IDLE_INTERVAL[getTier()]) return;
    lastT = t;
    for (const c of clocks) if (isSceneLive(c.scene)) c.tl.totalTime(t);
  };

  applyTier();
  tick();
  const offTier = subscribeTier(applyTier);
  // A scene coming back into the window catches up on the next tick.
  const offWindow = onSceneWindow(() => (lastT = -Infinity));
  gsap.ticker.add(tick);
  return () => {
    gsap.ticker.remove(tick);
    offTier();
    offWindow();
    clocks.forEach((c) => c.tl.kill());
    groups.forEach((g) => g.anims.forEach((a) => a.kill()));
  };
}
