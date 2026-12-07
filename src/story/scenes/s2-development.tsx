import { gsap } from '../../lib/gsap';
import { armSet, armTo } from '../lib/armSolver';
import { handInit, idleOf, setPose } from '../parts/rig';
import {
  armIdle,
  DEV_BODY,
  DEV_DOCK,
  DEV_HIP,
  devIdle,
  DevRoomBg,
  DevRoomFg,
  DevRoomMid,
  devTargets,
  EditorScreen,
  registerArms,
  DEV_DESK,
  DEV_MAIN_SCREEN,
  TerminalScreen,
  typing,
  DevRoomNear,
} from '../parts/rooms';
import type { StoryScene } from './types';

/**
 * Section 2, "Development" (0.28–0.44): tone 0, violet neon, a `</>` sign, a cyan strip under the desk.
 * A desk with a main monitor (code editor) and a smaller, angled secondary one (terminal), a big white
 * glass-panel PC tower, an RGB mechanical keyboard and a gaming mouse. The developer (t-shirt, shorts) waits
 * relaxed; when the head lands, the RIGHT (near) hand goes to the top of the head, thinking, in front of
 * it, with a slow, small scratch of the fingers (the elbow stays still), and the LEFT (far) hand to the
 * keyboard (small, occasional finger taps). Then the head moves on along the line and the hands go back to the thighs.
 */
const ID = 's2';
const RIG_ID = `${ID}-dev`;
const DOCKED: readonly [number, number] = [0.318, 0.396];
/** Editor lines written and terminal rows printed during the scene; the caret's line step. */
const WRITTEN = [6, 7, 8, 9, 10] as const;
const PRINTED = [4, 5, 6] as const;
const CARET_STEP = (DEV_MAIN_SCREEN.h - 28) / 11;

export const s2Development: StoryScene = {
  id: ID,
  sections: ['skills'],
  range: [0.28, 0.44],
  tone: 0,
  neon: 'violet',
  role: 'dev',
  dock: DEV_DOCK,
  head: { arrive: 0.3, depart: 0.398 },
  layers: {
    Bg: () => (
      <DevRoomBg
        neon="violet"
        sign={{
          id: `${ID}-sign`,
          lines: ['BUILDING...'],
          icon: 'code',
          neon: 'violet',
          x: 1090,
          y: 360,
          scale: 0.8,
          flicker: { line: 0, index: 3, seed: 29 },
        }}
      />
    ),
    Mid: () => (
      <DevRoomMid
        prefix={ID}
        neon="violet"
        deskStrip="cyan"
        pose={DEV_BODY}
        main={<EditorScreen caretId={`${ID}-caret`} lineId={`${ID}-code`} />}
        side={<TerminalScreen cursorId={`${ID}-cursor`} rowId={`${ID}-out`} />}
        mainLight="cyan"
      />
    ),
    Near: () => <DevRoomNear prefix={ID} pose={DEV_BODY} />,
    Fg: () => <DevRoomFg />,
  },
  build: (tl, range, { reduced }) => {
    setPose(RIG_ID, DEV_BODY);
    registerArms(RIG_ID, DEV_HIP, devTargets(), { N: 'thigh', F: 'thigh' }, DEV_DESK);
    handInit(RIG_ID, 'N', 'rest');
    handInit(RIG_ID, 'F', 'rest');
    if (!reduced) {
      WRITTEN.forEach((line) => gsap.set(`#${ID}-code-${line}`, { scaleX: 0, transformOrigin: '0% 50%' }));
      PRINTED.forEach((row) => gsap.set(`#${ID}-out-${row}`, { opacity: 0 }));
      // The caret waits at the start of the first line to be written.
      gsap.set(`#${ID}-caret`, { y: -CARET_STEP });
    }
    if (reduced) {
      armSet(tl, RIG_ID, 'N', 'headTop', range[0]);
      armSet(tl, RIG_ID, 'F', 'keys', range[0]);
      armSet(tl, RIG_ID, 'F', 'thigh', range[1]);
      armSet(tl, RIG_ID, 'N', 'thigh', range[1]);
      return;
    }
    // The head lands (0.300) → the far (left) hand to the keys, then the near (right) hand up onto the
    // top of the head (drawn in front of it: the near arm lives in the Near layer).
    armTo(tl, RIG_ID, 'F', 'keys', 0.302, 0.014, { lift: 10 });
    armTo(tl, RIG_ID, 'N', 'headTop', 0.305, 0.018);
    // While the Skills section is read, the code gets written: the last lines of the editor type out
    // one by one (the caret follows) and the terminal prints its last rows (scrubbed, so the stretch
    // between the gestures is never still).
    WRITTEN.forEach((line, k) => {
      const at = 0.312 + k * 0.016;
      tl.to(`#${ID}-code-${line}`, { scaleX: 1, duration: 0.012, ease: 'sine.inOut' }, at);
      tl.to(`#${ID}-caret`, { y: k * CARET_STEP, duration: 0.002, ease: 'sine.inOut' }, at + 0.012);
    });
    PRINTED.forEach((row, k) =>
      tl.to(`#${ID}-out-${row}`, { opacity: 1, duration: 0.004, ease: 'sine.out' }, 0.33 + k * 0.022),
    );
    // The head leaves (0.398) → both hands back to the thighs.
    armTo(tl, RIG_ID, 'N', 'thigh', 0.401, 0.018);
    armTo(tl, RIG_ID, 'F', 'thigh', 0.404, 0.016, { lift: 8 });
  },
  idle: () => devIdle(ID),
  channels: () => [
    ...armIdle(RIG_ID, 0.1),
    ...typing(RIG_ID, 'F', DOCKED),
    // The scratch: a slow, small back-and-forth of the fingers only (the elbow stays still).
    { target: idleOf(RIG_ID, 'armN-h'), prop: 'rotation', amp: 5, wave: 'scratch', freq: 1.1, gate: DOCKED },
  ],
};
