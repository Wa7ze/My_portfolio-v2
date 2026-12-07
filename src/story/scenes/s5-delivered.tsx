import { gsap } from '../../lib/gsap';
import { PAK, pakIds } from '../pak/PakHead';
import { Glow } from '../parts/props';
import { FinishedProduct } from '../parts/product';
import { armSet, armTo } from '../lib/armSolver';
import { handInit, handTo, setPose } from '../parts/rig';
import {
  armIdle,
  breathe,
  CLIENT_BODY,
  CLIENT_DOCK,
  CLIENT_HIP,
  CLIENT_SCREEN,
  CLIENT_SCREEN_CENTRE,
  ClientBulb,
  ClientRoomBg,
  ClientRoomFg,
  ClientRoomMid,
  clientTargets,
  registerArms,
  CLIENT_DESK,
  ClientRoomNear,
} from '../parts/rooms';
import { STAGE_IDS } from '../world';
import type { StoryScene } from './types';

/**
 * Section 5, "Delivered" (0.80–1.00): tone 1, cyan neon, a check-heart sign, a pink ceiling strip.
 * The same client as Section 0. The head arrives along the line and lands; the glasses appear and the
 * hands go to the keyboard. The zip (launched in Section 4) glides in and lands on the screen with a
 * soft glow pop, unpacking into the finished product (the same component as on the dev's monitors). Pak is satisfied (happy "^^" + smile + a small bounce on the
 * inner groups, so the head stays on the line). Arms: a happy cheer, then a thumbs up. Holds at 1.0.
 */
const ID = 's5';
const RIG_ID = `${ID}-client`;
const SW = CLIENT_SCREEN.w;
const SH = CLIENT_SCREEN.h;

function DeliveryScreen() {
  return (
    <g>
      <g id={`${ID}-waiting`}>
        {[0, 1, 2].map((i) => (
          <circle
            key={i}
            id={`${ID}-dot-${i}`}
            cx={SW / 2 - 20 + i * 20}
            cy={SH / 2}
            r={5}
            className="fill-cyan"
            opacity={0.6}
          />
        ))}
      </g>
      {/* The finished product: the SAME shared component as on the developer's monitors (S4). */}
      <g id={`${ID}-page`} opacity={0}>
        <FinishedProduct w={SW} h={SH} uid={`${ID}-product`} />
      </g>
      <rect id={`${ID}-screen-flash`} width={SW} height={SH} className="fill-amber-soft" opacity={0} />
    </g>
  );
}

export const s5Delivered: StoryScene = {
  id: ID,
  sections: ['contact', 'footer'],
  range: [0.8, 1],
  tone: 1,
  neon: 'cyan',
  role: 'client',
  dock: CLIENT_DOCK,
  head: { arrive: 0.836 },
  layers: {
    Bg: () => (
      <ClientRoomBg
        neon="cyan"
        sign={{
          id: `${ID}-sign`,
          lines: ['DELIVERED'],
          icon: 'check',
          neon: 'cyan',
          x: 1160,
          y: 392,
          scale: 0.72,
        }}
      />
    ),
    Mid: () => (
      <g>
        <ClientBulb prefix={ID} dim />
        <ClientRoomMid
          prefix={ID}
          pose={CLIENT_BODY}
          screen={<DeliveryScreen />}
          ceiling="pink"
          ceilingFlicker={83}
        >
          {/* Soft glow pop where the zip lands. */}
          <g id={`${ID}-pop`} opacity={0}>
            <Glow cx={CLIENT_SCREEN_CENTRE.x} cy={CLIENT_SCREEN_CENTRE.y} rx={260} ry={180} color="amber" />
          </g>
          <g id={`${ID}-joy`} opacity={0}>
            <Glow cx={CLIENT_DOCK.x} cy={CLIENT_DOCK.y} rx={220} ry={180} color="amber" />
          </g>
        </ClientRoomMid>
      </g>
    ),
    Near: () => <ClientRoomNear prefix={ID} pose={CLIENT_BODY} />,
    Fg: () => <ClientRoomFg />,
  },
  build: (tl, range, { reduced }) => {
    setPose(RIG_ID, CLIENT_BODY);
    registerArms(RIG_ID, CLIENT_HIP, clientTargets(), { N: 'thigh', F: 'thigh' }, CLIENT_DESK);
    handInit(RIG_ID, 'N', 'rest');
    handInit(RIG_ID, 'F', 'rest');
    const pak = pakIds(STAGE_IDS.head);
    gsap.set(pak.smile, { svgOrigin: PAK.origin.mouth });
    gsap.set(`#${ID}-page`, { svgOrigin: `${SW / 2} ${SH / 2}` });
    gsap.set(`#${ID}-pop`, { svgOrigin: `${CLIENT_SCREEN_CENTRE.x} ${CLIENT_SCREEN_CENTRE.y}`, scale: 0.4 });
    if (reduced) {
      const t = range[0];
      tl.set(`#${ID}-waiting`, { opacity: 0 }, t);
      tl.set(`#${ID}-page`, { opacity: 1 }, t);
      tl.set(pak.eyes, { opacity: 0 }, t);
      tl.set([pak.happy, pak.smile, `#${ID}-joy`], { opacity: 1 }, t);
      armSet(tl, RIG_ID, 'N', 'thumbScreen', t);
      armSet(tl, RIG_ID, 'F', 'desk', t);
      handTo(tl, RIG_ID, 'N', 'thumb', t);
      return;
    }
    // The head lands (0.836) -> both hands come to rest on the desk.
    armTo(tl, RIG_ID, 'F', 'desk', 0.838, 0.014, { lift: 10 });
    armTo(tl, RIG_ID, 'N', 'desk', 0.84, 0.014, { lift: 10 });

    // The zip lands at 0.858 (s4-ship): a soft glow pop, the screen flashes, the page appears.
    const z = 0.859;
    tl.to(`#${ID}-pop`, { opacity: 1, scale: 1, duration: 0.005, ease: 'sine.out' }, z);
    tl.to(`#${ID}-pop`, { opacity: 0.25, scale: 1.2, duration: 0.014, ease: 'sine.out' }, z + 0.005);
    tl.to(`#${ID}-screen-flash`, { opacity: 0.5, duration: 0.004, ease: 'sine.out' }, z + 0.003);
    tl.to(`#${ID}-screen-flash`, { opacity: 0, duration: 0.014, ease: 'sine.in' }, z + 0.007);
    tl.to(`#${ID}-waiting`, { opacity: 0, duration: 0.005 }, z + 0.003);
    // The zip unpacks: the product opens out from the centre of the screen.
    tl.fromTo(
      `#${ID}-page`,
      { opacity: 0, scale: 0.15 },
      { opacity: 1, scale: 1, duration: 0.012, ease: 'back.out(1.4)', immediateRender: false },
      z + 0.005,
    );

    // Satisfaction: happy face and a small happy bounce (inner groups only: the head stays on the line).
    const c0 = 0.862;
    tl.to(pak.eyes, { opacity: 0, duration: 0.004 }, c0);
    tl.to(pak.happy, { opacity: 1, duration: 0.004 }, c0);
    tl.fromTo(
      pak.smile,
      { opacity: 0, scale: 0.4 },
      { opacity: 1, scale: 1, duration: 0.01, ease: 'sine.out', immediateRender: false },
      c0,
    );
    tl.to(`#${ID}-joy`, { opacity: 1, duration: 0.024, ease: 'sine.out' }, c0);
    const hop = c0 + 0.006;
    tl.to(pak.squash, { scaleX: 1.08, scaleY: 0.9, duration: 0.004, ease: 'power2.out' }, hop);
    tl.to(pak.tilt, { y: -16, duration: 0.008, ease: 'power2.out' }, hop + 0.004);
    tl.to(pak.squash, { scaleX: 0.96, scaleY: 1.06, duration: 0.006, ease: 'power2.out' }, hop + 0.004);
    tl.to(pak.tilt, { y: 0, duration: 0.008, ease: 'power2.in' }, hop + 0.012);
    tl.to(pak.squash, { scaleX: 1.06, scaleY: 0.92, duration: 0.004, ease: 'power2.out' }, hop + 0.02);
    tl.to(pak.squash, { scaleX: 1, scaleY: 1, duration: 0.01, ease: 'sine.out' }, hop + 0.024);

    // Arms: a small, calm thumbs up at chest height; the other hand stays on the desk. Holds to 1.0.
    armTo(tl, RIG_ID, 'N', 'thumbScreen', 0.864, 0.018);
    handTo(tl, RIG_ID, 'N', 'thumb', 0.878);
  },
  idle: () => [
    breathe(RIG_ID, 2.2),
    gsap.to(
      [0, 1, 2].map((i) => `#${ID}-dot-${i}`),
      { opacity: 1, duration: 0.4, ease: 'sine.inOut', repeat: -1, yoyo: true, stagger: 0.15 },
    ),
    gsap.to(`#${ID}-bulb-glow`, {
      opacity: 0.75,
      duration: 0.08,
      ease: 'steps(1)',
      repeat: -1,
      yoyo: true,
      repeatDelay: 3.3,
    }),
  ],
  channels: () => [...armIdle(RIG_ID, 0.5)],
};
