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
  TerminalScreen,
  typing,
  DevRoomNear,
} from '../parts/rooms';
import type { StoryScene } from './types';

/**
 * Section 2, "Development" (0.28–0.44): tone 0, violet neon, a `</>` sign, a cyan strip under the desk.
 * A desk with a main monitor (code editor) and a smaller, angled secondary one (terminal), a big white
 * glass-panel PC tower, an RGB mechanical keyboard and a gaming mouse. The developer (t-shirt, shorts) waits
 * relaxed; when the head lands, one hand goes to the keyboard (small, occasional finger taps) and the
 * other to the side of the head, scratching with a slow, small back-and-forth of the fingers (the
 * elbow stays still). Then the head moves on along the line and the hands go back to the thighs.
 */
const ID = 's2';
const RIG_ID = `${ID}-dev`;
const DOCKED: readonly [number, number] = [0.318, 0.396];

export const s2Development: StoryScene = {
  id: ID,
  range: [0.28, 0.44],
  tone: 0,
  neon: 'violet',
  role: 'dev',
  dock: DEV_DOCK,
  head: { arrive: 0.3, depart: 0.398 },
  layers: {
    Bg: () => <DevRoomBg neon="violet" sign={{ id: `${ID}-sign`, shape: 'code', neon: 'violet' }} />,
    Mid: () => (
      <DevRoomMid
        prefix={ID}
        neon="violet"
        deskStrip="cyan"
        pose={DEV_BODY}
        main={<EditorScreen caretId={`${ID}-caret`} />}
        side={<TerminalScreen cursorId={`${ID}-cursor`} />}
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
    if (reduced) {
      armSet(tl, RIG_ID, 'N', 'keys', range[0]);
      armSet(tl, RIG_ID, 'F', 'head', range[0]);
      armSet(tl, RIG_ID, 'F', 'thigh', range[1]);
      armSet(tl, RIG_ID, 'N', 'thigh', range[1]);
      return;
    }
    // The head lands (0.300) → the near (right) hand to the keys, then the far (left) hand to the
    // side of the head: it is BEHIND the head, only the fingers peek out past the back of the skull.
    armTo(tl, RIG_ID, 'N', 'keys', 0.302, 0.014, { lift: 10 });
    armTo(tl, RIG_ID, 'F', 'head', 0.305, 0.018);
    // The head leaves (0.398) → both hands back to the thighs.
    armTo(tl, RIG_ID, 'F', 'thigh', 0.401, 0.018);
    armTo(tl, RIG_ID, 'N', 'thigh', 0.404, 0.016, { lift: 8 });
  },
  idle: () => devIdle(ID),
  channels: () => [
    ...armIdle(RIG_ID, 0.1),
    ...typing(RIG_ID, 'N', DOCKED),
    // The scratch: a slow, small back-and-forth of the fingers only (the elbow stays still).
    { target: idleOf(RIG_ID, 'armF-h'), prop: 'rotation', amp: 5, wave: 'scratch', freq: 1.1, gate: DOCKED },
  ],
};
