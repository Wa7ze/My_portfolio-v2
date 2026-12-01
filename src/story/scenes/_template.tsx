import { Glow } from '../parts/props';
import { at, type StoryScene } from './types';

/**
 * TEMPLATE — not registered. Copy to `<name>.tsx`, rename the id, and add it to `scenes` in
 * index.ts. Coordinates are LOCAL to the scene's 1920×1080 frame; the stage places scene i at
 * world y = i × 1080 (one floor each) and the camera pans DOWN between them. Keep the
 * main point inside FOCAL (world.ts) and mark it with `data-focal`. See docs/STORY_DEV.md.
 */
const ID = 'template';

export const templateScene: StoryScene = {
  id: ID,
  sections: ['home'], // content sections this scene is tied to (STORY.md "Section mapping")
  range: [0, 0.2],
  tone: 0,
  neon: 'cyan',
  role: 'dev',
  dock: { x: 960, y: 420 }, // head point on this body (the guiding line passes exactly through it)
  head: { arrive: 0.04, depart: 0.17 }, // story time: the head rests here between these
  layers: {
    Bg: () => <Glow cx={960} cy={300} rx={600} color="amber" opacity={0.3} />,
    Mid: () => <circle id={`${ID}-dot`} cx={960} cy={600} r={18} className="fill-cyan" />,
  },
  build: (tl, range, { reduced }) => {
    if (reduced) return; // add static key frames with tl.set(...) instead
    // Real eases inside a section (STORY.md, art direction); positions are page progress.
    tl.to(
      `#${ID}-dot`,
      { y: -40, duration: at(range, 0.5) - at(range, 0.4), ease: 'back.out(2)' },
      at(range, 0.4),
    );
  },
};
