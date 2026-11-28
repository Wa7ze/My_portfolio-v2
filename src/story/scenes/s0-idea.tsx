import { gsap } from '../../lib/gsap';
import { fly } from '../lib/flight';
import { Glow, Satellite } from '../parts/props';
import { armTo } from '../lib/armSolver';
import { handInit, setPose } from '../parts/rig';
import {
  armIdle,
  breathe,
  CLIENT_BODY,
  CLIENT_DOCK,
  CLIENT_HIP,
  clientTargets,
  registerArms,
  CLIENT_DESK,
  CLIENT_MONITOR,
  ClientBulb,
  ClientRoomBg,
  ClientRoomFg,
  ClientRoomMid,
  ClientRoomNear,
} from '../parts/rooms';
import type { StoryScene } from './types';

/**
 * Section 0, "The idea" (intro + 0.00–0.12), theme BLUE.
 * The client (shirt, tie; glasses on Pak's head) sits at a desk with one monitor under a bulb.
 * Intro (../intro.ts): hand on the chin while the bulb flickers, then the hand shoots up with the
 * index finger raised as it lights. On scroll the head accelerates off along the line, the arms drop
 * relaxed, and an electric shock glides from the monitor down to a satellite on the floor slab.
 */
const ID = 's0';
export const CLIENT_RIG = `${ID}-client`;
/** Satellite on the slab between this floor and the server room below. */
export const SATELLITE = { x: 1250, y: 950 } as const;
/** Receiver point of the dish (where the shock lands and the signal leaves). */
export const SATELLITE_RX = { x: SATELLITE.x - 15, y: SATELLITE.y - 33 } as const;
const SHOCK_FROM = { x: CLIENT_MONITOR.cx, y: CLIENT_MONITOR.top - 4 };

function IdeaScreen() {
  // The client's idea: a sketch with a bulb icon and a few lines.
  return (
    <g>
      <Glow cx={48} cy={64} rx={44} color="amber" opacity={0.7} />
      <circle cx={48} cy={60} r={17} className="fill-amber" fillOpacity={0.9} />
      <rect x={41} y={77} width={14} height={10} rx={3} className="fill-amber-soft" />
      {[0, 1, 2, 3].map((i) => (
        <rect
          key={i}
          x={86}
          y={34 + i * 18}
          width={i === 3 ? 60 : 110}
          height={6}
          rx={3}
          className="fill-ink"
          fillOpacity={0.4}
        />
      ))}
      <rect
        id={`${ID}-screen-flash`}
        width={CLIENT_MONITOR.w}
        height={CLIENT_MONITOR.h}
        className="fill-cyan"
        opacity={0}
      />
    </g>
  );
}

function Shock() {
  // A small bolt, pointing down the flight (it glides mostly downward and banks into turns).
  return (
    <g id={`${ID}-shock`} opacity={0}>
      <Glow cx={0} cy={0} rx={60} ry={70} color="cyan" />
      <g transform="rotate(90)">
        <path d="M-34 -6 L-6 -14 L-10 -2 L34 -8 L4 12 L8 0 Z" className="fill-cyan" />
        <path
          d="M-26 -5 L-4 -10 L-7 -1 L22 -6"
          className="stroke-ink"
          strokeWidth={2}
          fill="none"
          strokeLinejoin="round"
        />
      </g>
    </g>
  );
}

export const s0Idea: StoryScene = {
  id: ID,
  range: [0, 0.12],
  theme: 'blue',
  role: 'client',
  dock: CLIENT_DOCK,
  head: { depart: 0.034 },
  layers: {
    Bg: () => <ClientRoomBg theme="blue" />,
    Mid: () => (
      <ClientRoomMid prefix={ID} pose={CLIENT_BODY} screen={<IdeaScreen />}>
        <g data-focal="satellite">
          <Satellite x={SATELLITE.x} y={SATELLITE.y} lightId={`${ID}-sat-light`} />
        </g>
        <g id={`${ID}-sat-flash`} opacity={0}>
          <Glow cx={SATELLITE_RX.x} cy={SATELLITE_RX.y} rx={120} color="cyan" />
        </g>
      </ClientRoomMid>
    ),
    Near: () => <ClientRoomNear prefix={ID} pose={CLIENT_BODY} />,
    Fg: () => <ClientRoomFg />,
    Top: () => (
      <g>
        <g data-focal>
          <ClientBulb prefix={ID} />
        </g>
        <Shock />
      </g>
    ),
  },
  build: (tl, _range, { reduced, safe, flightAmp }) => {
    // Start = the end of the intro: both hands resting on the desk (after the small "aha").
    setPose(CLIENT_RIG, CLIENT_BODY);
    registerArms(CLIENT_RIG, CLIENT_HIP, clientTargets(), { N: 'desk', F: 'desk' }, CLIENT_DESK);
    handInit(CLIENT_RIG, 'N', 'rest');
    handInit(CLIENT_RIG, 'F', 'rest');
    if (reduced) return;

    // The head leaves (0.034) → the hands slide off the desk onto the thighs, calmly.
    armTo(tl, CLIENT_RIG, 'N', 'thigh', 0.037, 0.014, { lift: 6 });
    armTo(tl, CLIENT_RIG, 'F', 'thigh', 0.04, 0.014, { lift: 6 });

    // The shock glides from the monitor down to the satellite (≥ 1 vh of scroll; no trail).
    const shock = `#${ID}-shock`;
    const t0 = 0.04;
    const t1 = 0.1;
    gsap.set(shock, { x: SHOCK_FROM.x, y: SHOCK_FROM.y, svgOrigin: '0 0' });
    tl.to(`#${ID}-screen-flash`, { opacity: 0.55, duration: 0.003, ease: 'power2.out' }, t0);
    tl.to(`#${ID}-screen-flash`, { opacity: 0, duration: 0.01, ease: 'power2.in' }, t0 + 0.003);
    tl.fromTo(
      shock,
      { opacity: 0, scale: 0.2 },
      { opacity: 1, scale: 1, duration: 0.004, ease: 'back.out(3)', immediateRender: false },
      t0,
    );
    fly(
      tl,
      'shock',
      shock,
      SHOCK_FROM,
      SATELLITE_RX,
      11,
      { ...safe, amplitude: flightAmp, swerves: 3 },
      t0,
      t1 - t0,
    );
    tl.to(shock, { opacity: 0, scale: 0.2, duration: 0.004, ease: 'power2.in' }, t1);
    tl.to(`#${ID}-sat-flash`, { opacity: 1, duration: 0.003, ease: 'power2.out' }, t1);
    tl.to(`#${ID}-sat-flash`, { opacity: 0.25, duration: 0.012, ease: 'power2.in' }, t1 + 0.003);
  },
  idle: () => [
    breathe(CLIENT_RIG, 2.2),
    gsap.to(`#${ID}-sat-light`, { opacity: 0.15, duration: 0.6, ease: 'steps(1)', repeat: -1, yoyo: true }),
    gsap.to(`#${ID}-monitor-screen`, {
      opacity: 0.92,
      duration: 0.09,
      ease: 'steps(1)',
      repeat: -1,
      yoyo: true,
      repeatDelay: 2.7,
    }),
  ],
  channels: () => [...armIdle(CLIENT_RIG)],
};
