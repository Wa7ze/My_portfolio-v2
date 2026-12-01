import { gsap, MotionPathPlugin } from '../../lib/gsap';
import { Glow } from '../parts/props';
import { armTo } from '../lib/armSolver';
import { fractionAt, routedPath, surgeEase } from '../lib/wire';
import { flightRegistry } from '../lib/swervePath';
import { handInit, setPose } from '../parts/rig';
import { SAT, Satellite, satelliteIdle, satellitePowered, satellitePowerUp } from '../parts/satellite';
import {
  armIdle,
  breathe,
  CLIENT_BODY,
  CLIENT_DOCK,
  CLIENT_HIP,
  clientTargets,
  registerArms,
  CLIENT_DESK,
  CLIENT_SCREEN,
  ClientBulb,
  ClientRoomBg,
  ClientRoomFg,
  ClientRoomMid,
  ClientRoomNear,
} from '../parts/rooms';
import type { Pt } from '../world';
import type { StoryScene } from './types';

/**
 * Section 0, "The idea" (intro + 0.00–0.12): tone 0 (black / sugar white), cyan neon, a `{ }` sign.
 * The client (shirt, tie; glasses on Pak's head) sits at a desk with one monitor under a bulb.
 * Intro (../intro.ts): hand on the chin while the bulb flickers, then the "aha" as it lights.
 * On scroll the head accelerates off along the line, the arms drop relaxed, and an electric shock
 * races out of the back of the monitor THROUGH the already-placed wires (down the desk leg, through
 * the floor, along the slab and up into the floating satellite), which powers up.
 */
const ID = 's0';
export const CLIENT_RIG = `${ID}-client`;
const SAT_ID = `${ID}-sat`;
/** The satellite floats in the slab gap between this floor and the server room below. */
export const SATELLITE = { x: 1150, y: 950 } as const;
/** The dish focus (where the signal leaves, Section 1). */
export const SATELLITE_RX = { x: SATELLITE.x + SAT.dish.x, y: SATELLITE.y + SAT.dish.y } as const;
const PORT = { x: SATELLITE.x + SAT.port.x, y: SATELLITE.y + SAT.port.y };

/* ---------------------------------------------------------------- the cable runs */

/** Wire A (data): out of the monitor's back, down the rear desk leg, through the floor, along the
 *  bottom of the slab, then UP into the satellite's tether port. Wire B (power) runs beside it down
 *  the leg, then turns into a power strip under the desk. Straight runs, rounded corners. */
const A_X = 1279;
const B_X = 1272;
const SLAB_RUN_Y = 1046;
const A_POINTS: Pt[] = [
  { x: 1266, y: 566 },
  { x: A_X, y: 566 },
  { x: A_X, y: SLAB_RUN_Y },
  { x: PORT.x, y: SLAB_RUN_Y },
  { x: PORT.x, y: PORT.y },
];
const WIRE_A = routedPath(A_POINTS, 14);
/** The drawn cable also runs on behind the monitor (hidden), so it really comes out of its back. */
const WIRE_A_DRAWN = routedPath([{ x: 1200, y: 566 }, ...A_POINTS], 14);
const WIRE_B = routedPath(
  [
    { x: 1200, y: 575 },
    { x: B_X, y: 575 },
    { x: B_X, y: 832 },
    { x: 1214, y: 832 },
  ],
  14,
);
const CLIPS: Pt[] = [
  { x: A_X - 3, y: 700 },
  { x: A_X - 3, y: 782 },
  { x: 1215, y: SLAB_RUN_Y },
];
const GROMMET = { x: A_X, y: 840 };
/** Where the shock throws small arcs: every corner and clip it passes, and the floor grommet. */
const SPARKS = [
  ...WIRE_A.corners.map((c) => ({ pt: c.pt, f: c.f })),
  ...[...CLIPS, GROMMET].map((pt) => ({ pt: { x: pt.x === A_X - 3 ? A_X : pt.x, y: pt.y }, f: 0 })),
]
  .map((s) => ({ pt: s.pt, f: s.f || fractionAt(WIRE_A, s.pt) }))
  .sort((a, b) => a.f - b.f);
/** Wake windows behind the shock head: [length, opacity]. */
const WAKE: [number, number][] = [
  [260, 0.18],
  [120, 0.45],
  [40, 0.95],
];
const SURGE = surgeEase(19);

function Cable({ d, kind }: { d: string; kind: 'data' | 'power' }) {
  return (
    <g>
      <path d={d} className="stroke-story-shadow" strokeWidth={7} fill="none" strokeOpacity={0.6} />
      <path d={d} className="stroke-story-wire" strokeWidth={5} fill="none" strokeLinejoin="round" />
      <path
        d={d}
        className={kind === 'data' ? 'stroke-cyan' : 'stroke-story-wire-hi'}
        strokeOpacity={kind === 'data' ? 0.35 : 0.6}
        strokeWidth={1.2}
        fill="none"
        transform="translate(-1 -1)"
      />
    </g>
  );
}

/** The cable runs, the floor channel and the power strip: drawn behind the desk top. */
function Wires() {
  return (
    <g>
      {/* Channel cut through the floor and slab for the data cable. */}
      <rect x={A_X - 7} y={836} width={14} height={SLAB_RUN_Y - 836 + 4} rx={4} className="fill-night-950" />
      <rect x={A_X - 7} y={836} width={3} height={SLAB_RUN_Y - 836} className="fill-story-shadow" />
      {/* Power strip under the desk: body, sockets, a lit switch. */}
      <rect x={1128} y={824} width={88} height={14} rx={4} className="fill-story-charcoal" />
      <rect x={1128} y={824} width={88} height={3} rx={1.5} className="fill-story-charcoal-hi" />
      {[0, 1, 2].map((i) => (
        <rect key={i} x={1138 + i * 18} y={829} width={10} height={6} rx={2} className="fill-story-black" />
      ))}
      <rect x={1194} y={828} width={10} height={7} rx={2} className="fill-story-ship" fillOpacity={0.85} />
      <Cable d={WIRE_B.d} kind="power" />
      <Cable d={WIRE_A_DRAWN.d} kind="data" />
      {/* The glowing wake (dash windows trailing the shock head). */}
      <g id={`${ID}-wake`} opacity={0}>
        {WAKE.map(([len, op], i) => (
          <path
            key={i}
            id={`${ID}-wake-${i}`}
            d={WIRE_A.d}
            className={i === 2 ? 'stroke-ink' : 'stroke-cyan'}
            strokeOpacity={op}
            strokeWidth={i === 0 ? 9 : i === 1 ? 6 : 3}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${len} ${WIRE_A.length * 2}`}
            strokeDashoffset={len}
          />
        ))}
      </g>
    </g>
  );
}

/** Clips (screwed brackets) and the floor grommet: drawn over the cables and the desk leg. */
function Fixings() {
  return (
    <g>
      {CLIPS.map((c, i) => {
        const vertical = i < 2;
        return (
          <g key={i} transform={`translate(${c.x} ${c.y})${vertical ? '' : ' rotate(90)'}`}>
            <rect x={-11} y={-3.5} width={22} height={7} rx={2.5} className="fill-story-metal" />
            <rect
              x={-11}
              y={1.5}
              width={22}
              height={2}
              rx={1}
              className="fill-story-shadow"
              fillOpacity={0.5}
            />
            <circle cx={vertical ? 13 : -13} cy={0} r={2.2} className="fill-story-charcoal-hi" />
          </g>
        );
      })}
      <ellipse cx={GROMMET.x} cy={GROMMET.y} rx={11} ry={3.5} className="fill-story-charcoal" />
      <ellipse
        cx={GROMMET.x}
        cy={GROMMET.y}
        rx={11}
        ry={3.5}
        className="stroke-story-metal"
        strokeWidth={1.2}
        fill="none"
      />
    </g>
  );
}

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
        width={CLIENT_SCREEN.w}
        height={CLIENT_SCREEN.h}
        className="fill-cyan"
        opacity={0}
      />
    </g>
  );
}

/** A small jagged arc (a crackle), from (0,0) outward along +x, ~len long. */
const jag = (len: number, seed: number) => {
  const k = [0.3, -0.45, 0.35, -0.25];
  const pts = k.map((j, i) => `L${((i + 1) * len) / 5} ${j * len * 0.35 * (seed % 2 ? 1 : -1)}`);
  return `M0 0 ${pts.join(' ')} L${len} 0`;
};

function Shock() {
  // Hot white core, electric-cyan glow, a short streak behind it (aligned with the travel), crackles.
  return (
    <g id={`${ID}-shock`} opacity={0}>
      <Glow cx={0} cy={0} rx={56} ry={56} color="cyan" />
      <Glow cx={0} cy={0} rx={26} color="cyan" />
      <ellipse cx={-14} cy={0} rx={18} ry={3.5} className="fill-cyan" fillOpacity={0.55} />
      <circle r={7.5} className="fill-cyan" fillOpacity={0.7} />
      <circle r={4.2} className="fill-ink" />
      {[0, 1, 2].map((i) => (
        <g key={i} id={`${ID}-crackle-${i}`} transform={`rotate(${i * 120 + 30})`} opacity={i === 0 ? 1 : 0}>
          <path
            d={jag(22, i)}
            className="stroke-cyan-soft"
            strokeWidth={1.6}
            fill="none"
            strokeLinejoin="round"
          />
          <path
            d={jag(15, i + 1)}
            transform="rotate(50)"
            className="stroke-ink"
            strokeWidth={1.1}
            fill="none"
          />
        </g>
      ))}
    </g>
  );
}

/** Small arcs thrown off the wire at a corner / clip (scrubbed pops). */
function Sparks() {
  return (
    <g>
      {SPARKS.map((s, i) => (
        <g key={i} transform={`translate(${s.pt.x} ${s.pt.y})`}>
          <g id={`${ID}-arc-${i}`} opacity={0}>
            <Glow cx={0} cy={0} rx={22} color="cyan" />
            {[0, 1, 2].map((k) => (
              <path
                key={k}
                d={jag(14 + k * 4, i + k)}
                transform={`rotate(${(i * 67 + k * 115) % 360})`}
                className={k === 1 ? 'stroke-ink' : 'stroke-cyan-soft'}
                strokeWidth={1.4}
                fill="none"
                strokeLinejoin="round"
              />
            ))}
          </g>
        </g>
      ))}
    </g>
  );
}

export const s0Idea: StoryScene = {
  id: ID,
  sections: ['home'],
  range: [0, 0.12],
  tone: 0,
  neon: 'cyan',
  role: 'client',
  dock: CLIENT_DOCK,
  head: { depart: 0.034 },
  layers: {
    Bg: () => (
      <ClientRoomBg
        neon="cyan"
        sign={{ id: `${ID}-sign`, lines: ['IDEA'], icon: 'bulb', neon: 'amber', x: 1180, y: 300, scale: 0.9 }}
      />
    ),
    Mid: () => (
      <ClientRoomMid
        prefix={ID}
        pose={CLIENT_BODY}
        screen={<IdeaScreen />}
        behindDesk={<Wires />}
        ceiling="pink"
      >
        <Fixings />
        <g data-focal="satellite">
          <Satellite id={SAT_ID} x={SATELLITE.x} y={SATELLITE.y} />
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
        <Sparks />
        <Shock />
      </g>
    ),
  },
  build: (tl, _range, { reduced }) => {
    // Start = the end of the intro: both hands resting on the desk (after the small "aha").
    setPose(CLIENT_RIG, CLIENT_BODY);
    registerArms(CLIENT_RIG, CLIENT_HIP, clientTargets(), { N: 'desk', F: 'desk' }, CLIENT_DESK);
    handInit(CLIENT_RIG, 'N', 'rest');
    handInit(CLIENT_RIG, 'F', 'rest');
    flightRegistry.shock = WIRE_A.d;
    if (reduced) {
      satellitePowered(tl, SAT_ID, 0);
      return;
    }

    // The head leaves (0.034) → the hands slide off the desk onto the thighs, calmly.
    armTo(tl, CLIENT_RIG, 'N', 'thigh', 0.037, 0.014, { lift: 6 });
    armTo(tl, CLIENT_RIG, 'F', 'thigh', 0.04, 0.014, { lift: 6 });

    // The shock races through wire A (≥ 1 vh of scroll), fast and uneven (seeded surges).
    const shock = `#${ID}-shock`;
    const t0 = 0.04;
    const t1 = 0.1;
    const T = t1 - t0;
    const L = WIRE_A.length;
    const start = WIRE_A.at(0);
    gsap.set(shock, { x: start.x, y: start.y, rotation: start.angle, svgOrigin: '0 0' });
    tl.to(`#${ID}-screen-flash`, { opacity: 0.55, duration: 0.003, ease: 'power2.out' }, t0);
    tl.to(`#${ID}-screen-flash`, { opacity: 0, duration: 0.01, ease: 'power2.in' }, t0 + 0.003);
    tl.fromTo(
      shock,
      { opacity: 0, scale: 0.2 },
      { opacity: 1, scale: 1, duration: 0.003, ease: 'back.out(3)', immediateRender: false },
      t0,
    );
    tl.to(`#${ID}-wake`, { opacity: 1, duration: 0.002 }, t0);
    const wake = WAKE.map((_, i) => document.getElementById(`${ID}-wake-${i}`));
    const raw = MotionPathPlugin.getRawPath(WIRE_A.d);
    MotionPathPlugin.cacheRawPathMeasurements(raw);
    tl.to(
      shock,
      {
        motionPath: { path: WIRE_A.d, autoRotate: true },
        duration: T,
        ease: SURGE.ease,
        onUpdate(this: gsap.core.Tween) {
          // The lit wake trails the head: dash window [d − len, d] along the wire.
          const d = this.ratio * L;
          wake.forEach((el, i) => {
            const len = WAKE[i]?.[0] ?? 0;
            el?.setAttribute('stroke-dashoffset', String(len - d));
          });
        },
      },
      t0,
    );
    // Small arcs jump off the wire at each corner, clip and the floor grommet as the head passes.
    SPARKS.forEach((s, i) => {
      const at = t0 + T * SURGE.inverse(s.f);
      const id = `#${ID}-arc-${i}`;
      gsap.set(id, { svgOrigin: '0 0' });
      tl.fromTo(
        id,
        { opacity: 0, scale: 0.5 },
        { opacity: 1, scale: 1, duration: 0.0012, ease: 'power2.out', immediateRender: false },
        at - 0.0006,
      );
      tl.to(id, { opacity: 0, scale: 1.25, duration: 0.004, ease: 'power2.in' }, at + 0.0006);
    });
    // Arrival: the head flares into the port; the wake fades back to a dark wire; power-up.
    tl.to(shock, { opacity: 0, scale: 1.8, duration: 0.004, ease: 'power2.in' }, t1);
    tl.to(`#${ID}-wake`, { opacity: 0, duration: 0.012, ease: 'sine.in' }, t1);
    satellitePowerUp(tl, SAT_ID, t1);
  },
  idle: () => [
    breathe(CLIENT_RIG, 2.2),
    ...satelliteIdle(SAT_ID),
    // The crackling head: three jagged arc sets flicker (time-based; the position is scrubbed).
    gsap
      .timeline({ repeat: -1 })
      .set(`#${ID}-crackle-0`, { opacity: 1 }, 0)
      .set(`#${ID}-crackle-1`, { opacity: 0 }, 0)
      .set(`#${ID}-crackle-0`, { opacity: 0 }, 0.06)
      .set(`#${ID}-crackle-2`, { opacity: 1 }, 0.06)
      .set(`#${ID}-crackle-2`, { opacity: 0 }, 0.11)
      .set(`#${ID}-crackle-1`, { opacity: 1 }, 0.11)
      .set({}, {}, 0.17),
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
