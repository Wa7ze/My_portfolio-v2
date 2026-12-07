import { gsap } from '../../lib/gsap';
import { fly } from '../lib/flight';
import type { IdleChannel } from '../lib/idle';
import { pakIds } from '../pak/PakHead';
import { Glow, ZipIcon } from '../parts/props';
import { FinishedProduct } from '../parts/product';
import { armSet, armTo, headOf, type TargetDef } from '../lib/armSolver';
import { handInit, handTo, headAt, makePose, poseSet, poseTo, setPose, type Pose } from '../parts/rig';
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
 * Section 4, "Ship it" (0.62–0.80), tone 0, amber neon, a "SHIP IT" sign, a cyan floor strip (no red
 * neon anywhere: the SHIP word stays the brightest red on screen).
 * The button IS the word SHIP, with 3D depth (an extruded darker-red side) and a STEADY red neon glow.
 * The press is SIMPLE (STORY.md): no flash, confetti, sparks, rings, speed lines, shake, punch-in,
 * heartbeat or ripple. Beats (all on the scrubbed timeline; soft eases, no bounce):
 *   1 Reach   0.642–0.660  lean in a little, the hand lifts a short way above the word (elbow bent);
 *                          focused, determined face.
 *   2 Press   0.660–0.666  the hand presses down; the letters sink into their depth and squish
 *                          (scaleY 0.8, scaleX 1.08) and the SHIP light dims to a low, soft level.
 *   3 Release 0.668–0.684  the hand lifts off, the letters ease back into shape, the light stays dim;
 *                          both monitors switch to the FINISHED PRODUCT (parts/product.tsx) with a
 *                          "SHIPPED" check badge; the zip glides off (0.672 → 0.858).
 *   4 Relief  0.686–0.735  THE LAST BEAT: relieved face, exhale, then slowly a deep recline (chair tips,
 *                          legs stretch) while both hands rise and settle behind the back of the head.
 *   Hold      0.735–0.772  nothing else happens; then the head moves on. The body keeps the pose.
 * The head stays ON the guiding line throughout: the line follows the neck arc of these leans
 * (`stops`), and the head slides along it with the torso.
 */
const ID = 's4';
const RIG_ID = `${ID}-dev`;
const SHIP = { cx: 918, baseline: DESK_Y - 4, size: 62 } as const;
const LETTERS = [
  { ch: 'S', dx: -66 },
  { ch: 'H', dx: -18 },
  { ch: 'I', dx: 20 },
  { ch: 'P', dx: 56 },
] as const;
const DEPTH = 12; // extrusion copies
const SINK = 10; // how far a face sinks into its depth
const WORD_TOP = SHIP.baseline - SHIP.size * 0.72;
const ZIP_FROM = { x: SHIP.cx, y: WORD_TOP - 46 };
const ZIP_TO = { x: CLIENT_SCREEN_CENTRE.x, y: CLIENT_SCREEN_CENTRE.y + H };
const MONITOR_TOP = 420;
/** The SHIP light after the press: a low, soft glow (it stays dimmed). */
const SHIP_DIM = 0.2;

/* ---------------------------------------------------------------- poses (and their head points) */

/** Combined torso angle (hip shift + lean) per stop on the neck arc, in travel order. */
const LEANS = { relief: -31, r2: -20, r3: -9, mid: 0, dock: DEV_LEAN, tension: 12, slam: 15 } as const;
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
      // Reach: a short distance above the word.
      hover: { at: () => ({ x: SHIP.cx - 2, y: WORD_TOP - 46, a: 80 }) },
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

/* ---------------------------------------------------------------- the SHIP word
 * A solid 3D word (user decision 2026-12-06, replacing the Phase 3 concepts): bright red faces on a
 * deep extrusion that shades from dark red into near-black, standing on a soft black contact
 * shadow. The press (build) squishes `s4-L{i}`, sinks `s4-F{i}` into its depth and dims
 * `s4-ship-glow`; nothing else.
 */
function Word({ dx, ch, dy = 0, className }: { dx: number; ch: string; dy?: number; className: string }) {
  return (
    <text
      x={SHIP.cx + dx}
      y={SHIP.baseline + dy}
      textAnchor="middle"
      fontSize={SHIP.size}
      fontWeight={800}
      className={`${className} font-display`}
    >
      {ch}
    </text>
  );
}

/** Extrusion copy k (0 = the back) shades from near-black at the back to deep red behind the face. */
const depthShade = (k: number) => (k < DEPTH * 0.55 ? 'fill-night-950' : 'fill-story-ship-deep');

function ShipButton() {
  return (
    <g data-focal>
      {/* Contact shadow: the word stands on the desk. */}
      <ellipse
        cx={SHIP.cx + DEPTH * 0.6}
        cy={SHIP.baseline + DEPTH * 1.6 + 2}
        rx={128}
        ry={7}
        className="fill-night-950"
        fillOpacity={0.55}
      />
      {/* Steady red light (dims on the press): a soft bloom behind the word. */}
      <g id={`${ID}-ship-glow`}>
        <Glow cx={SHIP.cx} cy={SHIP.baseline - SHIP.size * 0.35} rx={170} ry={74} color="red" opacity={0.6} />
      </g>
      <g data-unmirror={SHIP.cx}>
        {LETTERS.map(({ ch, dx }, i) => (
          <g key={ch} id={`${ID}-L${i}`}>
            {Array.from({ length: DEPTH }, (_, k) => (
              <Word
                key={k}
                ch={ch}
                dx={dx + (DEPTH - k) * 1}
                dy={(DEPTH - k) * 1.6}
                className={depthShade(k)}
              />
            ))}
            <g id={`${ID}-F${i}`}>
              <Word ch={ch} dx={dx} className="fill-story-ship" />
              {/* A dark lip on the lower right of each face: the edge turning into the depth. */}
              <text
                x={SHIP.cx + dx + 0.9}
                y={SHIP.baseline + 0.9}
                textAnchor="middle"
                fontSize={SHIP.size}
                fontWeight={800}
                className="fill-none stroke-night-950 font-display"
                strokeWidth={1.1}
                strokeOpacity={0.45}
              >
                {ch}
              </text>
            </g>
          </g>
        ))}
      </g>
    </g>
  );
}

export const s4Ship: StoryScene = {
  id: ID,
  sections: ['experience'],
  range: [0.62, 0.8],
  tone: 0,
  neon: 'amber',
  role: 'dev',
  dock: DOCK,
  stops: STOPS,
  depart: 'relief',
  head: { arrive: 0.632, depart: 0.772 },
  layers: {
    Bg: () => (
      <DevRoomBg
        neon="amber"
        sign={{
          id: `${ID}-sign`,
          lines: ['SHIP IT'],
          neon: 'amber',
          x: 1090,
          y: 360,
          scale: 0.8,
          flicker: { line: 0, index: 5, seed: 47 },
        }}
      />
    ),
    Mid: () => (
      <DevRoomMid
        prefix={ID}
        neon="amber"
        floorStrip="cyan"
        pose={BODIES.dock}
        main={<Flipper side="l">{<EditorScreen />}</Flipper>}
        side={<Flipper side="r">{<BuildScreen />}</Flipper>}
        monitorTop={MONITOR_TOP}
        keyboardX={1062}
        onDesk={<ShipButton />}
      />
    ),
    Near: () => <DevRoomNear prefix={ID} pose={BODIES.dock} />,
    Fg: () => <DevRoomFg />,
    Top: () => (
      <g id={`${ID}-zip`} opacity={0}>
        <ZipIcon />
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
    gsap.set(`#${ID}-chair`, { svgOrigin: `${DEV_HIP.x} ${FLOOR_Y - 10}` });
    (['l', 'r'] as const).forEach((sd) =>
      gsap.set([`#${ID}-scr-${sd}`, `#${ID}-shp-${sd}`], {
        svgOrigin: `${SCREEN[sd].w / 2} ${SCREEN[sd].h / 2}`,
      }),
    );
    gsap.set(`#${ID}-badge`, { svgOrigin: `${DEV_MAIN_SCREEN.w - 40} 26`, scale: 0.3 });
    gsap.set([`#${ID}-shp-l`, `#${ID}-shp-r`], { scaleX: 0 });
    gsap.set(zip, { x: ZIP_FROM.x, y: ZIP_FROM.y, svgOrigin: '0 0', scale: 0.3 });

    if (reduced) {
      // Key frame: shipped and relaxed (the SHIP light dimmed).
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
      tl.set(`#${ID}-ship-glow`, { opacity: SHIP_DIM }, t);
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

    // 1. Reach --------------------------------------------------------------------------------------
    // Lean forward a little; the near hand lifts a short way above the word; focused, determined.
    const t1 = 0.642;
    lean(BODIES.tension, 'dock', 'tension', t1, 0.016, 'sine.inOut');
    armTo(tl, RIG_ID, 'N', 'hover', t1 + 0.002, 0.016);
    tl.to(pak.brows, { opacity: 1, duration: 0.006, ease: 'sine.out' }, t1 + 0.004);
    tl.to(pak.eyes, { scaleY: 0.78, duration: 0.006, ease: 'sine.out' }, t1 + 0.004);
    tl.to(pak.pupils, { x: 3, y: 4, duration: 0.006, ease: 'sine.out' }, t1 + 0.004);

    // 2. Press: the hand pushes the word down; the letters sink + squish and the light dims. That's all.
    const t2 = 0.66;
    const press = 0.005;
    armTo(tl, RIG_ID, 'N', 'word', t2, press, { ease: 'power2.inOut' });
    lean(BODIES.slam, 'tension', 'slam', t2, press, 'power2.inOut');
    const down = t2 + press * 0.6;
    L.forEach((l, i) => {
      tl.to(F[i] ?? '', { y: SINK, duration: 0.003, ease: 'power2.out' }, down);
      tl.to(l, { scaleY: 0.8, scaleX: 1.08, duration: 0.003, ease: 'power2.out' }, down);
    });
    tl.to(`#${ID}-ship-glow`, { opacity: SHIP_DIM, duration: 0.004, ease: 'sine.out' }, down);

    // 3. Release: the hand lifts off, the letters ease back (no bounce), the light stays dim; both
    // monitors switch to the finished product with the SHIPPED badge; the zip glides off.
    const t3 = 0.668;
    armTo(tl, RIG_ID, 'N', 'rest', t3, 0.012, { ease: 'sine.inOut', lift: 30 });
    lean(BODIES.dock, 'slam', 'dock', t3, 0.012, 'sine.inOut');
    L.forEach((l, i) => {
      tl.to(F[i] ?? '', { y: 0, duration: 0.006, ease: 'sine.out' }, t3);
      tl.to(l, { scaleY: 1, scaleX: 1, duration: 0.006, ease: 'sine.out' }, t3);
    });
    tl.to(pak.brows, { opacity: 0, duration: 0.004 }, t3);
    tl.to(pak.eyes, { scaleY: 1, duration: 0.004, ease: 'sine.out' }, t3);
    tl.to([`#${ID}-scr-l`, `#${ID}-scr-r`], { scaleX: 0, duration: 0.0015, ease: 'power2.in' }, t3 + 0.001);
    tl.to([`#${ID}-shp-l`, `#${ID}-shp-r`], { scaleX: 1, duration: 0.002, ease: 'power2.out' }, t3 + 0.0025);
    // The main monitor becomes the focus: its light brightens, the SHIPPED badge comes on.
    tl.to(`#${ID}-mon-l-light`, { opacity: 1, duration: 0.004, ease: 'power2.out' }, t3 + 0.0025);
    tl.to(`#${ID}-badge`, { opacity: 1, scale: 1, duration: 0.003, ease: 'power2.out' }, t3 + 0.004);
    const z0 = 0.672;
    const z1 = 0.858;
    tl.to(zip, { opacity: 1, scale: 1, duration: 0.004, ease: 'power2.out' }, z0);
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
  channels: (): IdleChannel[] => armIdle(RIG_ID, 0.8),
};
