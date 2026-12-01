import { gsap } from '../../lib/gsap';
import { PAK, PakHead, pakIds } from '../pak/PakHead';
import { TalkCloud } from '../parts/props';
import { DeskMic } from '../parts/devices';
import { ProductWireframe } from '../parts/product';
import { armSet, armTo } from '../lib/armSolver';
import { handInit, handTo, setPose } from '../parts/rig';
import {
  armIdle,
  DEV_BODY,
  DEV_DOCK,
  DEV_HIP,
  devTargets,
  registerArms,
  DEV_DESK,
  DEV_MAIN_SCREEN,
  DEV_MONITORS,
  DEV_SIDE_SCREEN,
  devIdle,
  DevRoomBg,
  DevRoomFg,
  DevRoomMid,
  typing,
  DevRoomNear,
} from '../parts/rooms';
import { STAGE_IDS } from '../world';
import type { StoryScene } from './types';

/**
 * Section 3, "The update" (0.44–0.62): tone 1, pink neon, a speech-bubble sign, a violet shelf strip.
 * The same room as Section 2 ("me"), with meeting gear: a headset on my head (journey `gear`) and a
 * desk microphone on a boom arm in front of me. Monitor 1: a video call with the client (Pak's head with glasses
 * + tie; this head stays on screen, off the line). Monitor 2: the landing-page mockup (the wireframe
 * of the finished product, parts/product.tsx). A large talking
 * cloud pops above the client's call, then a smaller one above my head.
 * Arms: while the client talks, my hand rests on the chin, listening; on my turn the open palm
 * gestures toward the mockup, then I count points on the fingers (1, 2, 3); then back to the chin.
 */
const ID = 's3';
const RIG_ID = `${ID}-dev`;
const MEET = 'meet';
const BIG_CLOUD = { x: DEV_MONITORS.main.cx - 30, y: 352, w: 190, h: 84 };
/** In front of my mouth (the head faces the viewer; the mic stands just to its right). */
const MOUTH = { x: DEV_DOCK.x + 60, y: DEV_DOCK.y + 24 };
const SMALL_CLOUD = { x: DEV_DOCK.x - 30, y: 366, w: 120, h: 62 };

function MeetingScreen() {
  const { w, h } = DEV_MAIN_SCREEN;
  return (
    <g>
      <rect width={w} height={h} className="fill-night-900" />
      <path
        d={`M${w / 2 - 46} ${h} C${w / 2 - 46} ${h - 30} ${w / 2 - 32} ${h - 34} ${w / 2 - 16} ${h - 34} L${w / 2 + 16} ${h - 34} C${w / 2 + 32} ${h - 34} ${w / 2 + 46} ${h - 30} ${w / 2 + 46} ${h} Z`}
        className="fill-story-shirt"
      />
      <path
        d={`M${w / 2 - 4} ${h - 32} L${w / 2 + 4} ${h - 32} L${w / 2 + 7} ${h} L${w / 2 - 7} ${h} Z`}
        className="fill-story-tie"
      />
      <g transform={`translate(${w / 2} ${h - 56})`}>
        <PakHead id={MEET} scale={0.44} glasses />
      </g>
      <circle id={`${ID}-live`} cx={12} cy={12} r={4} className="fill-err" />
      <rect x={20} y={9} width={24} height={5} rx={2.5} className="fill-ink" fillOpacity={0.4} />
      <rect
        x={w - 46}
        y={h - 36}
        width={38}
        height={28}
        rx={5}
        className="fill-night-700 stroke-cyan"
        strokeOpacity={0.3}
      />
      <rect x={w - 34} y={h - 28} width={14} height={12} rx={4} className="fill-cyan" fillOpacity={0.35} />
    </g>
  );
}

export const s3Update: StoryScene = {
  id: ID,
  sections: ['projects', 'approach'],
  range: [0.44, 0.62],
  tone: 1,
  neon: 'pink',
  role: 'dev',
  gear: 'headset',
  dock: DEV_DOCK,
  head: { arrive: 0.462, depart: 0.572 },
  layers: {
    Bg: () => (
      <DevRoomBg
        neon="pink"
        strip="violet"
        sign={{ id: `${ID}-sign`, lines: ['ON AIR'], box: true, neon: 'pink', x: 1000, y: 262, scale: 0.8 }}
      />
    ),
    Mid: () => (
      <g>
        <DevRoomMid
          prefix={ID}
          neon="pink"
          skin="devMeeting"
          pose={DEV_BODY}
          main={<MeetingScreen />}
          side={<ProductWireframe w={DEV_SIDE_SCREEN.w} h={DEV_SIDE_SCREEN.h} />}
          mainLight="violet"
          onDesk={<DeskMic id={`${ID}-mic`} clampX={DEV_DOCK.x + 76} mouth={MOUTH} />}
        />
        <g data-focal transform={`translate(${BIG_CLOUD.x} ${BIG_CLOUD.y})`}>
          <g id={`${ID}-cloud-big-pop`} opacity={0}>
            <TalkCloud w={BIG_CLOUD.w} h={BIG_CLOUD.h} tail="right" />
          </g>
        </g>
        <g data-focal transform={`translate(${SMALL_CLOUD.x} ${SMALL_CLOUD.y})`}>
          <g id={`${ID}-cloud-small-pop`} opacity={0}>
            <TalkCloud w={SMALL_CLOUD.w} h={SMALL_CLOUD.h} tail="right" />
          </g>
        </g>
      </g>
    ),
    Near: () => <DevRoomNear prefix={ID} pose={DEV_BODY} skin="devMeeting" />,
    Fg: () => <DevRoomFg />,
  },
  build: (tl, range, { reduced }) => {
    setPose(RIG_ID, DEV_BODY);
    registerArms(RIG_ID, DEV_HIP, devTargets(), { N: 'thigh', F: 'thigh' }, DEV_DESK);
    handInit(RIG_ID, 'N', 'rest');
    handInit(RIG_ID, 'F', 'rest');
    const me = pakIds(STAGE_IDS.head);
    const meet = pakIds(MEET);
    const big = `#${ID}-cloud-big-pop`;
    const small = `#${ID}-cloud-small-pop`;
    gsap.set(big, { svgOrigin: `${BIG_CLOUD.w * 0.22} ${BIG_CLOUD.h / 2 + 20}`, scale: 0 });
    gsap.set(small, { svgOrigin: `${SMALL_CLOUD.w * 0.22} ${SMALL_CLOUD.h / 2 + 20}`, scale: 0 });
    gsap.set([meet.talk, me.talk], { svgOrigin: PAK.origin.mouth });
    if (reduced) {
      tl.set([big, small], { opacity: 1, scale: 1 }, range[0]);
      tl.set([big, small], { opacity: 0 }, range[1]);
      armSet(tl, RIG_ID, 'N', 'palm', range[0]);
      armSet(tl, RIG_ID, 'F', 'desk', range[0]);
      handTo(tl, RIG_ID, 'N', 'open', range[0]);
      armSet(tl, RIG_ID, 'N', 'thigh', range[1]);
      armSet(tl, RIG_ID, 'F', 'thigh', range[1]);
      handTo(tl, RIG_ID, 'N', 'rest', range[1]);
      return;
    }
    const talk = (mouth: string, t: number, beats: number) => {
      tl.to(mouth, { opacity: 1, duration: 0.002 }, t);
      tl.fromTo(
        mouth,
        { scaleY: 1 },
        {
          scaleY: 0.3,
          duration: 0.004,
          ease: 'sine.inOut',
          repeat: beats,
          yoyo: true,
          immediateRender: false,
        },
        t,
      );
      tl.to(mouth, { opacity: 0, duration: 0.002 }, t + 0.004 * (beats + 1));
    };

    // The head lands (0.462) → both forearms come to rest on the desk.
    armTo(tl, RIG_ID, 'F', 'desk', 0.464, 0.014, { lift: 10 });
    armTo(tl, RIG_ID, 'N', 'desk', 0.466, 0.014, { lift: 10 });

    // The client talks first (big cloud) …
    const c1 = 0.478;
    tl.to(big, { opacity: 1, scale: 1, duration: 0.01, ease: 'back.out(2)' }, c1);
    talk(meet.talk, c1, 7);
    // … then I answer (small cloud): one small explaining gesture, palm up toward the mockup.
    const c2 = 0.505;
    tl.to(small, { opacity: 1, scale: 1, duration: 0.01, ease: 'back.out(2)' }, c2);
    talk(me.talk, c2, 9);
    armTo(tl, RIG_ID, 'N', 'palm', 0.508, 0.014);
    handTo(tl, RIG_ID, 'N', 'open', 0.514);
    armTo(tl, RIG_ID, 'N', 'desk', 0.535, 0.014);
    handTo(tl, RIG_ID, 'N', 'rest', 0.54);
    // … and the client answers briefly (the call goes on while Projects is read).
    talk(meet.talk, 0.541, 4);
    // My cloud goes before my head leaves; the call (and its cloud) stays on screen.
    tl.to(small, { opacity: 0, scale: 0.6, duration: 0.008, ease: 'power2.in' }, 0.562);
    // The head leaves (0.572) → hands back to the thighs.
    armTo(tl, RIG_ID, 'N', 'thigh', 0.576, 0.016, { lift: 8 });
    armTo(tl, RIG_ID, 'F', 'thigh', 0.579, 0.016, { lift: 8 });
  },
  idle: () => {
    const meet = pakIds(MEET);
    gsap.set(meet.blink, { svgOrigin: PAK.origin.eyes });
    const blink = gsap.timeline({ repeat: -1, repeatDelay: 2.6, delay: 0.8 });
    blink.to(meet.blink, { scaleY: 0.12, duration: 0.07 }).to(meet.blink, { scaleY: 1, duration: 0.1 });
    return [
      ...devIdle(ID),
      blink,
      gsap.to(`#${ID}-live`, { opacity: 0.3, duration: 0.8, ease: 'sine.inOut', repeat: -1, yoyo: true }),
    ];
  },
  channels: () => [...armIdle(RIG_ID, 0.6), ...typing(RIG_ID, 'F', [0.47, 0.57], 0.3)],
};
