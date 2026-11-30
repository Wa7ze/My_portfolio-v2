import { gsap } from '../../lib/gsap';
import { fly } from '../lib/flight';
import type { IdleChannel } from '../lib/idle';
import { mulberry32 } from '../lib/swervePath';
import { pakIds } from '../pak/PakHead';
import { Glow, ZipIcon } from '../parts/props';
import { FinishedProduct } from '../parts/product';
import { armSet, armTo, headOf, type TargetDef } from '../lib/armSolver';
import {
  handInit,
  handTo,
  headAt,
  idleOf,
  makePose,
  poseSet,
  poseTo,
  setPose,
  type Pose,
} from '../parts/rig';
import {
  armIdle,
  CLIENT_SCREEN_CENTRE,
  DEV_FEET,
  DEV_HIP,
  DEV_LEAN,
  DEV_MAIN_SCREEN,
  DEV_SIDE_SCREEN,
  devIdle,
  DevRoomBg,
  DevRoomFg,
  DevRoomMid,
  DevRoomNear,
  devTargets,
  EditorScreen,
  registerArms,
  DEV_DESK,
} from '../parts/rooms';
import { DESK_Y, FLOOR_Y, H, STAGE_IDS } from '../world';
import type { StoryScene } from './types';

/**
 * Section 4, "Ship it" (0.62–0.80), tone 0, amber neon, a lightning sign, a cyan floor strip (no red
 * neon anywhere: the SHIP word stays the brightest red on screen).
 * The emotional peak: "YES, I finally finished". The button IS the word SHIP, with 3D depth and a
 * heartbeat glow. Beats (all on the scrubbed timeline; only the idles are time-based):
 *   1 Tension 0.642–0.664  lean in a little, the hand lifts a short way above the word (elbow bent,
 *                          tense fingers, a very faint tremble), determined face, growing heartbeat,
 *                          crackle, the room dims slightly.
 *   2 Slam    0.664–0.670  short (≈ 2 wheel steps): small lift, down onto the word with speed lines;
 *                          white flash, letters sink + squish with a jelly ripple S→P, two shockwaves,
 *                          confetti + sparks, camera punch-in + shake; both monitors flip to the
 *                          FINISHED PRODUCT (parts/product.tsx), a "SHIPPED" check badge pops on the
 *                          main one and its light brightens.
 *   3 Release 0.670–0.684  letters spring back one by one; a puff; the zip launches (→ 0.858).
 *   4 Relief  0.686–0.735  THE LAST BEAT: relieved face, exhale, then slowly a deep recline (chair tips,
 *                          legs stretch) while both hands rise and settle behind the back of the head.
 *   Hold      0.735–0.772  nothing else happens; then the head moves on. The body keeps the pose.
 * The head stays ON the guiding line throughout: the line follows the neck arc of these leans
 * (`stops`), and the head slides along it with the torso.
 */
const ID = 's4';
/** Camera punch-in groups: the room (mid) and the near arm (near layer) move together. */
const PUNCH = [`#${ID}-punch`, `#${ID}-punch-n`];
const RIG_ID = `${ID}-dev`;
const SHIP = { cx: 918, baseline: DESK_Y - 4, size: 62 } as const;
const LETTERS = [
  { ch: 'S', dx: -54 },
  { ch: 'H', dx: -16 },
  { ch: 'I', dx: 16 },
  { ch: 'P', dx: 44 },
] as const;
const DEPTH = 6; // extrusion copies
const SINK = 10; // how far a face sinks into its depth
const WORD_TOP = SHIP.baseline - SHIP.size * 0.72;
const IMPACT = { x: SHIP.cx, y: WORD_TOP };
const ZIP_FROM = { x: SHIP.cx, y: WORD_TOP - 46 };
const ZIP_TO = { x: CLIENT_SCREEN_CENTRE.x, y: CLIENT_SCREEN_CENTRE.y + H };
const MONITOR_TOP = 420;

/* ---------------------------------------------------------------- poses (and their head points) */

/** Combined torso angle (hip shift + lean) per stop on the neck arc, in travel order. */
const LEANS = { relief: -31, r2: -20, r3: -9, mid: 0, dock: DEV_LEAN, tension: 12, slam: 16 } as const;
const RELIEF_ROOT = -7;
type Feet = Pick<Parameters<typeof makePose>[0], 'footN' | 'footF'>;
const body = (lean: number, root = 0, feet: Feet = DEV_FEET): Pose =>
  makePose({
    hip: DEV_HIP,
    root,
    lean: lean - root,
    ...feet,
    handN: { x: DEV_HIP.x + 76, y: DEV_HIP.y - 22 },
    handF: { x: DEV_HIP.x + 58, y: DEV_HIP.y - 26 },
  });
/** Torso + legs per beat (the arms are placed by the solver from hand targets). */
const BODIES = {
  dock: body(DEV_LEAN),
  tension: body(LEANS.tension),
  slam: body(LEANS.slam),
  relief: body(LEANS.relief, RELIEF_ROOT, {
    footN: { x: DEV_HIP.x + 196, y: FLOOR_Y - 12 },
    footF: { x: DEV_HIP.x + 176, y: FLOOR_Y - 12 },
  }),
};

/** Section 4 hand targets (on top of the shared developer ones). */
const TARGETS = (() => {
  const t = devTargets();
  const back = (dx: number, dy: number, a = 182): TargetDef => ({
    // Behind the BACK of the head: follows the body's head point while he leans, and stays there
    // when the head itself moves on (the hands keep the pose).
    at: (b) => {
      const c = headOf(b);
      return { x: c.x + dx, y: c.y + dy, a };
    },
    contact: true,
  });
  return {
    N: {
      ...t.N,
      rest: { at: () => ({ x: 836, y: 627, a: 2 }), contact: true },
      hover: { at: () => ({ x: SHIP.cx - 4, y: WORD_TOP - 66, a: 72 }) },
      windup: { at: () => ({ x: SHIP.cx - 6, y: WORD_TOP - 82, a: 66 }) },
      word: { at: () => ({ x: SHIP.cx, y: WORD_TOP - 6, a: 88 }), contact: true },
      // The near (right) arm is drawn IN FRONT of the head: its hand sits high on the back of the
      // skull so the forearm crosses the top of the head (the header), never the face.
      headBack: back(-30, -30, 196),
    },
    F: {
      ...t.F,
      desk: { at: () => ({ x: 815, y: 626, a: 2 }), contact: true },
      headBack: back(-46, -4),
    },
  };
})();

/** Head points on the neck arc, in travel order (the line passes through all of them). */
const STOPS = (['relief', 'r2', 'r3', 'mid', 'dock', 'tension', 'slam'] as const).map((key) => ({
  key,
  at: headAt(DEV_HIP, { root: 0, lean: LEANS[key] }),
}));
const DOCK = headAt(DEV_HIP, { root: 0, lean: DEV_LEAN });

/* ---------------------------------------------------------------- bursts (fixed seeds) */

const CONFETTI = (() => {
  const rand = mulberry32(51);
  return Array.from({ length: 28 }, (_, i) => {
    const a = ((-165 + 150 * rand()) * Math.PI) / 180;
    const r = 90 + rand() * 170;
    return {
      x: Math.cos(a) * r,
      up: Math.sin(a) * r * 0.9,
      fall: 180 + rand() * 120,
      spin: (rand() < 0.5 ? -1 : 1) * (360 + rand() * 360),
      color: ['fill-story-ship', 'fill-ink', 'fill-story-gold'][i % 3] ?? 'fill-ink',
      w: 6 + rand() * 5,
    };
  });
})();
const SPARKS = (() => {
  const rand = mulberry32(52);
  return Array.from({ length: 10 }, (_, i) => {
    const a = ((-175 + (170 / 9) * i + (rand() - 0.5) * 10) * Math.PI) / 180;
    const r = 60 + rand() * 70;
    return { x: Math.cos(a) * r, y: Math.sin(a) * r, rot: (a * 180) / Math.PI + 90 };
  });
})();
const CRACKLE = [
  { x: -96, y: -40, r: -30 },
  { x: -70, y: -70, r: 20 },
  { x: -20, y: -78, r: -10 },
  { x: 40, y: -74, r: 25 },
  { x: 84, y: -56, r: -20 },
  { x: 104, y: -20, r: 35 },
];

/* ---------------------------------------------------------------- drawing */

type Side = 'l' | 'r';
const SCREEN: Record<Side, { w: number; h: number }> = { l: DEV_MAIN_SCREEN, r: DEV_SIDE_SCREEN };

/** The finished product, on a dev monitor (the same shared component the client receives in S5). */
function ShippedScreen({ id, side }: { id: string; side: Side }) {
  const { w, h } = SCREEN[side];
  return (
    <g id={id}>
      <FinishedProduct w={w} h={h} uid={id} />
    </g>
  );
}

/** "SHIPPED" check badge over the main monitor's screen (an overlay, not part of the product). */
function ShippedBadge() {
  const { w } = DEV_MAIN_SCREEN;
  const cx = w - 40;
  const cy = 26;
  return (
    <g id={`${ID}-badge`} opacity={0}>
      <rect
        x={cx - 32}
        y={cy - 11}
        width={70}
        height={22}
        rx={11}
        className="fill-night-950"
        fillOpacity={0.85}
      />
      <rect
        x={cx - 32}
        y={cy - 11}
        width={70}
        height={22}
        rx={11}
        className="stroke-ok"
        strokeWidth={1.5}
        fill="none"
      />
      <circle cx={cx - 21} cy={cy} r={8} className="fill-ok" />
      <path
        d={`M${cx - 25} ${cy} L${cx - 22} ${cy + 3} L${cx - 17} ${cy - 3}`}
        className="stroke-night-950"
        strokeWidth={2.2}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <g data-unmirror={cx + 9}>
        <text
          x={cx + 9}
          y={cy + 3.6}
          textAnchor="middle"
          fontSize={10}
          fontWeight={800}
          letterSpacing={1}
          className="fill-ok font-display"
        >
          SHIPPED
        </text>
      </g>
    </g>
  );
}

function BuildScreen() {
  const { w, h } = DEV_SIDE_SCREEN;
  return (
    <g>
      <rect width={w} height={h} className="fill-night-950" fillOpacity={0.7} />
      <rect x={10} y={12} width={70} height={5} rx={2.5} className="fill-ink" fillOpacity={0.6} />
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <circle cx={16} cy={32 + i * 15} r={4} className="fill-ok" opacity={0.85} />
          <rect
            x={26}
            y={30 + i * 15}
            width={60 + i * 14}
            height={4}
            rx={2}
            className="fill-ink"
            fillOpacity={0.35}
          />
        </g>
      ))}
      <rect x={10} y={h - 18} width={w - 20} height={8} rx={4} className="fill-night-700" />
      <rect x={10} y={h - 18} width={(w - 20) * 0.92} height={8} rx={4} className="fill-ok" />
    </g>
  );
}

/** Monitor content that flips to the finished product on impact. */
function Flipper({ side, children }: { side: Side; children: React.ReactNode }) {
  return (
    <g>
      <g id={`${ID}-scr-${side}`}>{children}</g>
      <ShippedScreen id={`${ID}-shp-${side}`} side={side} />
      {side === 'l' && <ShippedBadge />}
    </g>
  );
}

function ShipButton() {
  return (
    <g data-focal>
      {/* Heartbeat glow: timeline-driven outer group, idle-driven inner beat. */}
      <g id={`${ID}-ship-glow`}>
        <g id={`${ID}-heart`}>
          <Glow
            cx={SHIP.cx}
            cy={SHIP.baseline - SHIP.size * 0.35}
            rx={170}
            ry={74}
            color="red"
            opacity={0.6}
          />
        </g>
      </g>
      <g id={`${ID}-rings`}>
        {[0, 1].map((i) => (
          <ellipse
            key={i}
            id={`${ID}-ring-${i}`}
            cx={SHIP.cx}
            cy={DESK_Y + 2}
            rx={70}
            ry={12}
            fill="none"
            className={i === 0 ? 'stroke-story-ship' : 'stroke-story-gold'}
            strokeWidth={i === 0 ? 5 : 3}
            opacity={0}
          />
        ))}
      </g>
      {/* 3D letters: darker extrusion + bright face; a press sinks the face into its depth. */}
      <g data-unmirror={SHIP.cx}>
        {LETTERS.map(({ ch, dx }, i) => (
          <g key={ch} id={`${ID}-L${i}`}>
            {Array.from({ length: DEPTH }, (_, k) => (
              <text
                key={k}
                x={SHIP.cx + dx + (DEPTH - k) * 1.2}
                y={SHIP.baseline + (DEPTH - k) * 2}
                textAnchor="middle"
                fontSize={SHIP.size}
                fontWeight={800}
                className="fill-story-ship-deep font-display"
              >
                {ch}
              </text>
            ))}
            <g id={`${ID}-F${i}`}>
              <text
                x={SHIP.cx + dx}
                y={SHIP.baseline}
                textAnchor="middle"
                fontSize={SHIP.size}
                fontWeight={800}
                className="fill-story-ship font-display"
              >
                {ch}
              </text>
            </g>
          </g>
        ))}
      </g>
      {/* Tension crackle (container opacity is scrubbed; the sparks flicker on the idle driver). */}
      <g id={`${ID}-crackle`} opacity={0}>
        {CRACKLE.map((c, i) => (
          <g key={i} transform={`translate(${IMPACT.x + c.x} ${IMPACT.y + c.y}) rotate(${c.r})`}>
            <path
              id={`${ID}-ck-${i}`}
              d="M0 -9 L3 -2 L-2 1 L1 9"
              className="stroke-story-gold"
              strokeWidth={2.5}
              fill="none"
              strokeLinecap="round"
            />
          </g>
        ))}
      </g>
      {/* Speed lines during the downstroke. */}
      <g id={`${ID}-speed`} opacity={0}>
        {[-26, 0, 26].map((dx) => (
          <rect
            key={dx}
            x={IMPACT.x + dx - 2}
            y={IMPACT.y - 190}
            width={4}
            height={90}
            rx={2}
            className="fill-ink"
            fillOpacity={0.7}
          />
        ))}
      </g>
      {/* Puff from the top of the button (release). */}
      {[-26, 0, 26].map((dx, i) => (
        <circle
          key={dx}
          id={`${ID}-puff-${i}`}
          cx={IMPACT.x + dx}
          cy={IMPACT.y - 16 - (i === 1 ? 10 : 0)}
          r={16}
          className="fill-ink"
          opacity={0}
        />
      ))}
      {SPARKS.map((p, i) => (
        <g key={i} transform={`translate(${IMPACT.x} ${IMPACT.y}) rotate(${p.rot})`}>
          <g id={`${ID}-spark-${i}`} opacity={0}>
            <rect
              x={-2}
              y={-9}
              width={4}
              height={18}
              rx={2}
              className={i % 2 ? 'fill-story-gold' : 'fill-ink'}
            />
          </g>
        </g>
      ))}
      {CONFETTI.map((c, i) => (
        <g key={i} transform={`translate(${IMPACT.x} ${IMPACT.y})`}>
          <g id={`${ID}-cf-${i}`} opacity={0}>
            <rect x={-c.w / 2} y={-7} width={c.w} height={14} rx={2} className={c.color} />
          </g>
        </g>
      ))}
    </g>
  );
}

/** Spotlight: dims everything except the button during the tension beat. */
function Spotlight() {
  return (
    <g id={`${ID}-spot`} opacity={0}>
      <defs>
        <radialGradient
          id={`${ID}-spot-grad`}
          gradientUnits="userSpaceOnUse"
          cx={IMPACT.x}
          cy={IMPACT.y}
          r={760}
        >
          <stop offset="0" style={{ stopColor: 'var(--color-env-vignette)', stopOpacity: 0 }} />
          <stop offset="0.18" style={{ stopColor: 'var(--color-env-vignette)', stopOpacity: 0 }} />
          {/* Dims the room round the button (deep in dark, a soft shade on the light theme). */}
          <stop
            offset="0.6"
            style={{ stopColor: 'var(--color-env-vignette)', stopOpacity: 'var(--spot-mid)' }}
          />
          <stop
            offset="1"
            style={{ stopColor: 'var(--color-env-vignette)', stopOpacity: 'var(--spot-edge)' }}
          />
        </radialGradient>
      </defs>
      <rect x={-1500} y={0} width={4800} height={FLOOR_Y + 40} fill={`url(#${ID}-spot-grad)`} />
    </g>
  );
}

export const s4Ship: StoryScene = {
  id: ID,
  range: [0.62, 0.8],
  tone: 0,
  neon: 'amber',
  role: 'dev',
  dock: DOCK,
  stops: STOPS,
  depart: 'relief',
  head: { arrive: 0.632, depart: 0.772 },
  layers: {
    Bg: () => <DevRoomBg neon="amber" sign={{ id: `${ID}-sign`, shape: 'bolt', neon: 'amber' }} />,
    Mid: () => (
      <g id={`${ID}-punch`}>
        <DevRoomMid
          prefix={ID}
          neon="amber"
          floorStrip="cyan"
          pose={BODIES.dock}
          main={<Flipper side="l">{<EditorScreen />}</Flipper>}
          side={<Flipper side="r">{<BuildScreen />}</Flipper>}
          monitorTop={MONITOR_TOP}
          deskId={`${ID}-desk`}
          keyboardX={1062}
          onDesk={<ShipButton />}
          overlay={<Spotlight />}
        />
      </g>
    ),
    // The near arm shares the camera punch-in (its own punch group, tweened with the mid one).
    Near: () => (
      <g id={`${ID}-punch-n`}>
        <DevRoomNear prefix={ID} pose={BODIES.dock} />
      </g>
    ),
    Fg: () => <DevRoomFg />,
    Top: () => (
      <g>
        <g id={`${ID}-zip`} opacity={0}>
          <ZipIcon />
        </g>
        <rect
          id={`${ID}-flash`}
          x={-3000}
          y={-1000}
          width={8000}
          height={3000}
          className="fill-ink"
          opacity={0}
        />
      </g>
    ),
  },
  build: (tl, range, { reduced, safe, flightAmp, slideHead }) => {
    const pak = pakIds(STAGE_IDS.head);
    const L = LETTERS.map((_, i) => `#${ID}-L${i}`);
    const F = LETTERS.map((_, i) => `#${ID}-F${i}`);
    const zip = `#${ID}-zip`;
    setPose(RIG_ID, BODIES.dock);
    registerArms(RIG_ID, DEV_HIP, TARGETS, { N: 'thigh', F: 'thigh' }, DEV_DESK);
    handInit(RIG_ID, 'N', 'rest');
    handInit(RIG_ID, 'F', 'rest');
    L.forEach((l, i) =>
      gsap.set(l, { svgOrigin: `${SHIP.cx + (LETTERS[i]?.dx ?? 0)} ${SHIP.baseline + DEPTH * 2}` }),
    );
    gsap.set([`#${ID}-ring-0`, `#${ID}-ring-1`], { svgOrigin: `${SHIP.cx} ${DESK_Y + 2}`, scale: 0.2 });
    gsap.set([`#${ID}-ship-glow`, `#${ID}-heart`], { svgOrigin: `${SHIP.cx} ${SHIP.baseline - 20}` });
    gsap.set(PUNCH, { svgOrigin: `${IMPACT.x} ${IMPACT.y}` });
    gsap.set(`#${ID}-chair`, { svgOrigin: `${DEV_HIP.x} ${FLOOR_Y - 10}` });
    (['l', 'r'] as const).forEach((sd) =>
      gsap.set([`#${ID}-scr-${sd}`, `#${ID}-shp-${sd}`], {
        svgOrigin: `${SCREEN[sd].w / 2} ${SCREEN[sd].h / 2}`,
      }),
    );
    gsap.set(`#${ID}-badge`, { svgOrigin: `${DEV_MAIN_SCREEN.w - 40} 26`, scale: 0.3 });
    gsap.set([`#${ID}-shp-l`, `#${ID}-shp-r`], { scaleX: 0 });
    [0, 1, 2].forEach((i) =>
      gsap.set(`#${ID}-puff-${i}`, { svgOrigin: `${IMPACT.x + (i - 1) * 26} ${IMPACT.y - 16}`, scale: 0.2 }),
    );
    gsap.set(zip, { x: ZIP_FROM.x, y: ZIP_FROM.y, svgOrigin: '0 0', scale: 0.3 });

    if (reduced) {
      // Key frame: shipped and relaxed (no bursts, flashes or shakes).
      const t = range[0];
      poseSet(tl, RIG_ID, BODIES.relief, t);
      tl.set(`#${ID}-chair`, { rotation: RELIEF_ROOT }, t);
      armSet(tl, RIG_ID, 'N', 'headBack', t);
      armSet(tl, RIG_ID, 'F', 'headBack', t);
      handTo(tl, RIG_ID, 'N', 'interlace', t);
      handTo(tl, RIG_ID, 'F', 'interlace', t);
      tl.set([`#${ID}-scr-l`, `#${ID}-scr-r`], { scaleX: 0 }, t);
      tl.set([`#${ID}-shp-l`, `#${ID}-shp-r`], { scaleX: 1 }, t);
      tl.set(`#${ID}-badge`, { opacity: 1, scale: 1 }, t);
      tl.set(`#${ID}-mon-l-light`, { opacity: 1 }, t);
      slideHead('dock', 'relief', t, 0, 'none');
      tl.set(pak.eyes, { opacity: 0 }, t);
      tl.set([pak.relieved, pak.smile], { opacity: 1 }, t);
      tl.set(pak.eyes, { opacity: 1 }, range[1]);
      tl.set([pak.relieved, pak.smile], { opacity: 0 }, range[1]);
      return;
    }

    /** Torso + legs and the head on the neck arc move together (same timing, same ease). */
    const lean = (p: Pose, from: string | null, to: string | null, t: number, d: number, ease: string) => {
      poseTo(tl, RIG_ID, p, { duration: d, ease, overlap: 0 }, t);
      if (from && to) slideHead(from, to, t, d, ease);
    };

    // The head lands (0.632) → the hands come to rest on the desk, left of the word.
    armTo(tl, RIG_ID, 'N', 'rest', 0.634, 0.014, { lift: 10 });
    armTo(tl, RIG_ID, 'F', 'desk', 0.636, 0.014, { lift: 10 });
    // The build finishes.
    tl.to(`#${ID}-progress`, { scaleX: 1, duration: 0.022, ease: 'sine.inOut' }, 0.636);
    tl.to(`#${ID}-ready`, { opacity: 1, duration: 0.004, ease: 'power2.out' }, 0.658);

    // 1. Tension ----------------------------------------------------------------------------------
    const t1 = 0.642;
    lean(BODIES.tension, 'dock', 'tension', t1, 0.016, 'sine.inOut');
    armTo(tl, RIG_ID, 'N', 'hover', t1 + 0.002, 0.016);
    handTo(tl, RIG_ID, 'N', 'claw', t1 + 0.012);
    tl.to(pak.brows, { opacity: 1, duration: 0.006, ease: 'sine.out' }, t1 + 0.004);
    tl.to(pak.eyes, { scaleY: 0.78, duration: 0.006, ease: 'sine.out' }, t1 + 0.004);
    tl.to(pak.pupils, { x: 3, y: 4, duration: 0.006, ease: 'sine.out' }, t1 + 0.004);
    tl.to(`#${ID}-spot`, { opacity: 0.6, duration: 0.014, ease: 'sine.inOut' }, t1 + 0.002);
    tl.to(`#${ID}-crackle`, { opacity: 1, duration: 0.006, ease: 'sine.out' }, t1 + 0.008);
    // Growing heartbeat (lub-dub x3, each stronger).
    [0, 1, 2].forEach((k) => {
      const b = t1 + 0.006 + k * 0.005;
      const sc = 1.1 + k * 0.1;
      tl.to(`#${ID}-ship-glow`, { scale: sc, opacity: 1, duration: 0.001, ease: 'power2.out' }, b);
      tl.to(`#${ID}-ship-glow`, { scale: 1 + k * 0.05, duration: 0.0014, ease: 'power2.in' }, b + 0.001);
      tl.to(`#${ID}-ship-glow`, { scale: sc - 0.04, duration: 0.0009, ease: 'power2.out' }, b + 0.0025);
      tl.to(`#${ID}-ship-glow`, { scale: 1 + k * 0.06, duration: 0.0014, ease: 'power2.in' }, b + 0.0034);
    });

    // 2. Slam (short, about 2 wheel steps; the only snappy limb motion) ----------------------------
    const t2 = 0.664;
    armTo(tl, RIG_ID, 'N', 'windup', t2, 0.0016, { ease: 'power2.out' });
    armTo(tl, RIG_ID, 'N', 'word', t2 + 0.0016, 0.0016, { ease: 'power4.in' });
    lean(BODIES.slam, 'tension', 'slam', t2 + 0.0016, 0.0016, 'power4.in');
    handTo(tl, RIG_ID, 'N', 'fist', t2 + 0.0016);
    tl.to(`#${ID}-speed`, { opacity: 1, duration: 0.0003 }, t2 + 0.0017);
    tl.to(`#${ID}-speed`, { opacity: 0, duration: 0.0006 }, t2 + 0.0031);
    const hit = t2 + 0.0032;
    tl.to(`#${ID}-flash`, { opacity: 0.85, duration: 0.0001 }, hit);
    tl.to(`#${ID}-flash`, { opacity: 0, duration: 0.0006, ease: 'power2.out' }, hit + 0.0001);
    tl.to([`#${ID}-spot`, `#${ID}-crackle`], { opacity: 0, duration: 0.003, ease: 'power2.out' }, hit);
    // Letters sink into their depth and squish, rippling S → P (jelly).
    L.forEach((l, i) => {
      const s = hit + i * 0.0003;
      const f = F[i] ?? '';
      tl.to(f, { y: SINK, duration: 0.0005, ease: 'power2.out' }, s);
      tl.to(
        l,
        { scaleY: 0.7, scaleX: 1.15, rotation: i % 2 ? 4 : -4, duration: 0.0005, ease: 'power2.out' },
        s,
      );
      tl.to(l, { scaleY: 0.86, scaleX: 1.06, duration: 0.0008, ease: 'sine.inOut' }, s + 0.0005);
    });
    // Shockwaves.
    [0, 1].forEach((i) => {
      const ring = `#${ID}-ring-${i}`;
      const s = hit + i * 0.0008;
      tl.to(ring, { opacity: 1, duration: 0.0002 }, s);
      tl.to(ring, { scale: 3 + i, duration: 0.004, ease: 'power2.out' }, s);
      tl.to(ring, { opacity: 0, duration: 0.003, ease: 'power1.in' }, s + 0.0012);
    });
    // Confetti and sparks.
    CONFETTI.forEach((c, i) => {
      const id = `#${ID}-cf-${i}`;
      tl.to(id, { opacity: 1, duration: 0.0002 }, hit);
      tl.to(id, { x: c.x, duration: 0.009, ease: 'power2.out' }, hit);
      tl.to(id, { y: c.up, duration: 0.0035, ease: 'power2.out' }, hit);
      tl.to(id, { y: c.up + c.fall, duration: 0.006, ease: 'power2.in' }, hit + 0.0035);
      tl.to(id, { rotation: c.spin, duration: 0.0095, ease: 'power1.out' }, hit);
      tl.to(id, { opacity: 0, duration: 0.003, ease: 'power1.in' }, hit + 0.0068);
    });
    SPARKS.forEach((p, i) => {
      const id = `#${ID}-spark-${i}`;
      gsap.set(id, { svgOrigin: '0 0' });
      tl.to(id, { opacity: 1, duration: 0.0002 }, hit);
      tl.to(id, { y: -Math.hypot(p.x, p.y), duration: 0.004, ease: 'power3.out' }, hit);
      tl.to(id, { opacity: 0, scale: 0.4, duration: 0.0025, ease: 'power1.in' }, hit + 0.0022);
    });
    // Camera punch-in + desk / monitor shake.
    tl.to(PUNCH, { scale: 1.045, duration: 0.0006, ease: 'power2.out' }, hit);
    tl.to(PUNCH, { scale: 1, duration: 0.004, ease: 'power3.out' }, hit + 0.0006);
    [8, -7, 5, -3, 1, 0].forEach((x, i) => {
      tl.to(`#${ID}-desk`, { x, duration: 0.0004, ease: 'sine.inOut' }, hit + i * 0.0004);
    });
    // Both monitors flip to the finished product.
    tl.to([`#${ID}-scr-l`, `#${ID}-scr-r`], { scaleX: 0, duration: 0.0007, ease: 'power2.in' }, hit + 0.0006);
    tl.to(
      [`#${ID}-shp-l`, `#${ID}-shp-r`],
      { scaleX: 1, duration: 0.0012, ease: 'back.out(2)' },
      hit + 0.0013,
    );
    // The main monitor becomes the focus: its light brightens, the SHIPPED badge pops on.
    tl.to(`#${ID}-mon-l-light`, { opacity: 1, duration: 0.004, ease: 'power2.out' }, hit + 0.0013);
    tl.to(`#${ID}-badge`, { opacity: 1, duration: 0.001 }, hit + 0.003);
    tl.to(`#${ID}-badge`, { scale: 1, duration: 0.003, ease: 'back.out(3)' }, hit + 0.003);

    // 3. Release --------------------------------------------------------------------------------
    const t3 = 0.67;
    tl.to(pak.brows, { opacity: 0, duration: 0.004 }, t3);
    tl.to(pak.eyes, { scaleY: 1, duration: 0.004, ease: 'sine.out' }, t3);
    L.forEach((l, i) => {
      const st = t3 + i * 0.0016;
      tl.to(F[i] ?? '', { y: 0, duration: 0.006, ease: 'elastic.out(1.1, 0.35)' }, st);
      tl.to(l, { scaleY: 1, scaleX: 1, duration: 0.008, ease: 'elastic.out(1.2, 0.3)' }, st);
      // A playful little wave.
      tl.to(l, { rotation: i % 2 ? -6 : 6, y: -6, duration: 0.0018, ease: 'power2.out' }, st + 0.001);
      tl.to(l, { rotation: 0, y: 0, duration: 0.006, ease: 'elastic.out(1, 0.4)' }, st + 0.0028);
    });
    // The hand lifts off the word and comes back to rest on the desk; the torso settles.
    armTo(tl, RIG_ID, 'N', 'rest', t3 + 0.001, 0.012, { ease: 'sine.inOut', lift: 40 });
    handTo(tl, RIG_ID, 'N', 'rest', t3 + 0.004);
    lean(BODIES.dock, 'slam', 'dock', t3 + 0.001, 0.012, 'sine.inOut');
    [0, 1, 2].forEach((i) => {
      const id = `#${ID}-puff-${i}`;
      tl.to(id, { opacity: 0.9, scale: 1, duration: 0.002, ease: 'power2.out' }, t3 + 0.0005 + i * 0.0003);
      tl.to(
        id,
        { opacity: 0, scale: 1.5, y: -14, duration: 0.005, ease: 'power1.out' },
        t3 + 0.0025 + i * 0.0003,
      );
    });
    const z0 = 0.672;
    const z1 = 0.858;
    tl.to(zip, { opacity: 1, scale: 1, duration: 0.004, ease: 'back.out(3)' }, z0);
    fly(tl, 'zip', zip, ZIP_FROM, ZIP_TO, 37, { ...safe, amplitude: flightAmp, swerves: 3 }, z0, z1 - z0);
    tl.to(zip, { scale: 0.55, duration: 0.004, ease: 'power2.out' }, z1);
    tl.to(zip, { scale: 0.7, duration: 0.004, ease: 'sine.out' }, z1 + 0.004);
    tl.to(zip, { scale: 0, opacity: 0, duration: 0.006, ease: 'power2.in' }, z1 + 0.01);

    // 4. Relief: the LAST beat --------------------------------------------------------------------
    const t4 = 0.686;
    tl.to(pak.pupils, { x: 0, y: 0, duration: 0.006, ease: 'sine.inOut' }, t4);
    tl.to(pak.eyes, { opacity: 0, duration: 0.004 }, t4);
    tl.to(pak.relieved, { opacity: 1, duration: 0.004 }, t4);
    tl.fromTo(
      pak.smile,
      { opacity: 0, scale: 0.5 },
      { opacity: 1, scale: 0.85, duration: 0.008, ease: 'sine.out', immediateRender: false },
      t4 + 0.002,
    );
    // Exhale: the head dips slightly, then rises.
    tl.to(pak.tilt, { y: 9, scaleY: 0.95, duration: 0.007, ease: 'sine.inOut' }, t4 + 0.003);
    tl.to(pak.tilt, { y: 0, scaleY: 1, duration: 0.009, ease: 'sine.inOut' }, t4 + 0.01);
    tl.to(`#${ID}-ship-glow`, { scale: 1, opacity: 0.7, duration: 0.014, ease: 'sine.out' }, t4);
    // Slowly and calmly: lean WAY back, the chair tips, the legs stretch out ...
    const r0 = 0.7;
    const rD = 0.035;
    lean(BODIES.relief, 'dock', 'relief', r0, rD, 'sine.inOut');
    tl.to(`#${ID}-chair`, { rotation: RELIEF_ROOT, duration: rD, ease: 'sine.inOut' }, r0);
    // ... while both hands rise and settle behind the back of the head, fingers interlaced.
    armTo(tl, RIG_ID, 'N', 'headBack', r0 + 0.002, rD - 0.002);
    armTo(tl, RIG_ID, 'F', 'headBack', r0 + 0.005, rD - 0.005);
    handTo(tl, RIG_ID, 'N', 'interlace', r0 + rD * 0.7);
    handTo(tl, RIG_ID, 'F', 'interlace', r0 + rD * 0.7);
    // Hold 0.735 -> 0.772 on the relaxed pose and the relieved face. Nothing else happens.
    // The head moves on at 0.772 (journey); its face resets as it leaves. The body keeps the pose.
    tl.to([pak.relieved, pak.smile], { opacity: 0, duration: 0.004 }, 0.774);
    tl.to(pak.eyes, { opacity: 1, duration: 0.004 }, 0.774);
  },
  idle: () => devIdle(ID),
  channels: (): IdleChannel[] => [
    ...armIdle(RIG_ID, 0.8),
    // Soft heartbeat on the button glow, always.
    {
      target: `#${ID}-heart`,
      prop: 'scale',
      base: 1,
      amp: 0.07,
      wave: 'beat',
      origin: `${SHIP.cx} ${SHIP.baseline - 20}`,
    },
    // Tense fingers: tremble while hovering.
    {
      target: idleOf(RIG_ID, 'armN-h'),
      prop: 'rotation',
      amp: 1.2,
      wave: 'tremble',
      gate: [0.654, 0.6645],
      fade: 0.002,
    },
    // Crackling sparks around the letters.
    ...CRACKLE.map((_, i) => ({
      target: `#${ID}-ck-${i}`,
      prop: 'opacity' as const,
      amp: 1,
      wave: 'flicker' as const,
      phase: i * 0.37,
    })),
  ],
};
