import type { ReactNode } from 'react';
import { gsap } from '../../lib/gsap';
import { type DeskSlab, headOf, registerArm, type TargetDef } from '../lib/armSolver';
import type { IdleChannel } from '../lib/idle';
import { DESK_Y, FLOOR_Y, HEAD_H, type Pt } from '../world';
import {
  Bulb,
  ChairSide,
  Desk,
  Glow,
  type GlowColor,
  NightWindow,
  PendantLamp,
  Plant,
  Poster,
  Shelf,
  Storey,
} from './props';
import { GamingKeyboard, GamingMouse, keyboardIdle, Monitor, PcTower, pcIdle, screenSize } from './devices';
import { headAt, idleOf, makePose, Rig, RigNear, type Pose, type Skin } from './rig';
import { NeonStrip, NeonTextSign, type Neon, type SignSpec } from './neon';

/*
 * Rooms reused by several scenes (Section 5 = Section 0's client room; Sections 3–4 = Section 2's
 * dev room) and each character's POSE LIBRARY (STORY.md "Arm expressions"). Poses inside one scene
 * keep the same torso lean (only the arms act), so the head point on the line never moves — except in
 * Section 4, whose leans follow the neck arc on the line.
 * `data-focal` marks main-point elements for the focal-coverage check.
 */

/** Seated hip height: shin + shoe above the floor. */
const SEAT_Y = FLOOR_Y - 126;

/* ---------------------------------------------------------------- Client (S0, S5) */

export const CLIENT_HIP = { x: 740, y: SEAT_Y } as const;
/** The client's desk slab (local x range; top at DESK_Y). Hands route around its front edge. */
export const CLIENT_DESK = { x1: 830, x2: 1330, y: DESK_Y } as const;
export const CLIENT_LEAN = 6;
export const CLIENT_MONITOR = { cx: 1150, top: 452, w: 230, h: 150 } as const;
/** The client's screen (content box): the same size as the dev's main screen (the product matches). */
export const CLIENT_SCREEN = screenSize(CLIENT_MONITOR.w, CLIENT_MONITOR.h);
export const CLIENT_SCREEN_CENTRE = {
  x: CLIENT_MONITOR.cx,
  y: CLIENT_MONITOR.top + CLIENT_MONITOR.h / 2,
} as const;
export const CLIENT_BULB = { x: 760, y: 320 } as const;
export const CLIENT_DOCK = headAt(CLIENT_HIP, { root: 0, lean: CLIENT_LEAN });

/** The client's body pose (torso + legs). Arms are placed by the arm solver from hand targets. */
export const CLIENT_BODY: Pose = makePose({
  hip: CLIENT_HIP,
  lean: CLIENT_LEAN,
  footN: { x: 860, y: FLOOR_Y - 12 },
  footF: { x: 836, y: FLOOR_Y - 12 },
  handN: { x: CLIENT_HIP.x + 76, y: CLIENT_HIP.y - 22 },
  handF: { x: CLIENT_HIP.x + 58, y: CLIENT_HIP.y - 26 },
  elbowN: -1,
  elbowF: -1,
});

/** Hand targets of a seated body (scene-local; `a` = hand direction, 90 = pointing down). */
const thighs = (hip: Pt): Record<'N' | 'F', TargetDef> => ({
  N: { at: () => ({ x: hip.x + 76, y: hip.y - 22, a: 14 }), contact: true },
  F: { at: () => ({ x: hip.x + 58, y: hip.y - 26, a: 14 }), contact: true },
});

/** Client hand targets (S0, S5). Head-relative ones follow the BODY's head point. */
export const clientTargets = (): Record<'N' | 'F', Record<string, TargetDef>> => {
  const t = thighs(CLIENT_HIP);
  return {
    N: {
      thigh: t.N,
      desk: { at: () => ({ x: 905, y: 628, a: 4 }), contact: true },
      chin: {
        at: (b) => {
          const c = headOf(b);
          return { x: c.x + 24, y: c.y + 72, a: -84 };
        },
        contact: true,
      },
      aha: {
        at: (b) => {
          const c = headOf(b);
          return { x: c.x + 72, y: c.y + 36, a: -78 };
        },
      },
      // TRUE thumbs up at chest height: elbow forward-down, forearm near vertical, the hand (and so
      // the thumb, which points along it) straight up (a = −90).
      thumb: { at: () => ({ x: CLIENT_HIP.x + 86, y: CLIENT_HIP.y - 160, a: -90 }) },
      thumbScreen: { at: () => ({ x: CLIENT_HIP.x + 196, y: CLIENT_HIP.y - 186, a: -74 }) },
    },
    F: {
      thigh: t.F,
      desk: { at: () => ({ x: 884, y: 626, a: 4 }), contact: true },
    },
  };
};

/** The client's room (S0, S5) with the scene's neon text sign (STORY.md "Neon signs"). */
export function ClientRoomBg({ neon, sign }: { neon: Neon; sign: SignSpec }) {
  return (
    <g>
      <Glow cx={CLIENT_BULB.x} cy={CLIENT_BULB.y} rx={900} ry={560} color="amber" opacity={0.26} />
      <Glow cx={1150} cy={560} rx={520} ry={320} color={neon} opacity={0.3} />
      <NightWindow x={240} y={230} w={260} h={250} />
      <Poster x={960} y={250} w={110} h={82} accent="amber" />
      <NeonTextSign {...sign} />
    </g>
  );
}

export function ClientRoomMid({
  prefix,
  screen,
  pose,
  behindDesk,
  children,
  ceiling,
  ceilingFlicker,
}: {
  prefix: string;
  screen: ReactNode;
  pose: Pose;
  /** Neon strip along the ceiling edge. */
  ceiling?: Neon;
  /** Seed: the ceiling strip flickers now and then. */
  ceilingFlicker?: number;
  /** Drawn before the desk (S0: the cable runs, which pass behind the desk top). */
  behindDesk?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Storey ceiling={ceiling} ceilingFlicker={ceilingFlicker}>
      <ChairSide x={CLIENT_HIP.x} seatY={CLIENT_HIP.y} />
      <g data-focal>
        <Rig id={`${prefix}-client`} skin="client" hip={CLIENT_HIP} pose={pose} seated />
      </g>
      {behindDesk}
      <Desk x1={CLIENT_DESK.x1} x2={CLIENT_DESK.x2} />
      <GamingKeyboard id={`${prefix}-kb`} cx={930} rgb={false} />
      <g data-focal>
        <Monitor id={`${prefix}-monitor`} {...CLIENT_MONITOR}>
          {screen}
        </Monitor>
      </g>
      {children}
    </Storey>
  );
}

/** The client's near (right) arm, drawn in front of Pak's head (scene `Near` layer). */
export function ClientRoomNear({ prefix, pose }: { prefix: string; pose: Pose }) {
  return <RigNear id={`${prefix}-client`} skin="client" hip={CLIENT_HIP} pose={pose} />;
}

export function ClientRoomFg() {
  return <Plant x={420} scale={1.05} />;
}

export function ClientBulb({ prefix, dim = false }: { prefix: string; dim?: boolean }) {
  return <Bulb x={CLIENT_BULB.x} y={CLIENT_BULB.y} idPrefix={`${prefix}-bulb`} dim={dim} />;
}

/* ---------------------------------------------------------------- shared idles */

/** Idle breathing on a rig's torso (origin = hip, the torso group's 0,0). */
export function breathe(rigId: string, period: number) {
  return gsap.to(`#${rigId}-breath`, {
    scaleY: 1.014,
    svgOrigin: '0 0',
    duration: period,
    ease: 'sine.inOut',
    repeat: -1,
    yoyo: true,
    // Tagged: the LOW quality tier keeps only the breathing (lib/quality.ts).
    data: 'breathe',
  });
}

/**
 * Always-on, SUBTLE arm idles (STORY.md "Arms and limbs"): only the hands move (a slow wrist turn of a
 * couple of degrees) so hands stay in contact; shoulders / elbows follow the breathing torso via IK.
 */
export function armIdle(rigId: string, phase = 0): IdleChannel[] {
  return [
    { target: idleOf(rigId, 'armN-h'), prop: 'rotation', amp: 1.6, wave: 'sine', freq: 0.17, phase },
    {
      target: idleOf(rigId, 'armF-h'),
      prop: 'rotation',
      amp: 1.2,
      wave: 'sine',
      freq: 0.13,
      phase: phase + 0.4,
    },
    { target: idleOf(rigId, 'root'), prop: 'rotation', amp: 0.25, wave: 'sine', freq: 0.11, phase },
  ];
}

/** Small, occasional finger taps on a hand resting on keys (the hand only; the arm stays put). */
export function typing(
  rigId: string,
  side: 'N' | 'F',
  gate: readonly [number, number],
  phase = 0,
): IdleChannel[] {
  return [
    {
      target: idleOf(rigId, `arm${side}-h`),
      prop: 'rotation',
      amp: 3.5,
      wave: 'tap',
      freq: 0.32,
      phase,
      gate,
    },
  ];
}

/* ---------------------------------------------------------------- Developer (S2, S3, S4) */

export const DEV_HIP = { x: 720, y: SEAT_Y } as const;
/** The dev's desk slab (local x range; top at DESK_Y). */
export const DEV_DESK = { x1: 790, x2: 1345, y: DESK_Y } as const;
export const DEV_LEAN = 8;
/** MAIN monitor (larger, centred in front of the developer) + SECONDARY (smaller, angled, to the side). */
export const DEV_MONITORS = {
  // STORY.md: PC, a small gap, the MAIN monitor right next to it, a clear gap, the SECONDARY one.
  // PC 800–888 | 16 | main 904–1134 | 28 | side 1162–1338. Nothing touches (check: devicesClear).
  main: { cx: 1019, top: 452, w: 230, h: 150 },
  side: { cx: 1250, top: 472, w: 176, h: 120 },
} as const;
export const DEV_MAIN_SCREEN = screenSize(DEV_MONITORS.main.w, DEV_MONITORS.main.h);
export const DEV_SIDE_SCREEN = screenSize(DEV_MONITORS.side.w, DEV_MONITORS.side.h);
export const KEYBOARD_X = 905;
/** The big white tower at the back-left corner of the desk (the keyboard and arms pass in front of it). */
export const DEV_PC = { x: 800, w: 88, h: 200 } as const;
export const DEV_DOCK = headAt(DEV_HIP, { root: 0, lean: DEV_LEAN });

export const DEV_FEET = {
  footN: { x: 842, y: FLOOR_Y - 12 },
  footF: { x: 818, y: FLOOR_Y - 12 },
} as const;

/** The developer's body pose (torso + legs). Arms are placed by the arm solver. */
export const DEV_BODY: Pose = makePose({
  hip: DEV_HIP,
  lean: DEV_LEAN,
  ...DEV_FEET,
  handN: { x: DEV_HIP.x + 76, y: DEV_HIP.y - 22 },
  handF: { x: DEV_HIP.x + 58, y: DEV_HIP.y - 26 },
  elbowN: -1,
  elbowF: -1,
});

/** Developer hand targets shared by S2–S4. */
export const devTargets = (): Record<'N' | 'F', Record<string, TargetDef>> => {
  const t = thighs(DEV_HIP);
  return {
    N: {
      thigh: t.N,
      keys: { at: () => ({ x: KEYBOARD_X + 6, y: 626, a: 2 }), contact: true },
      desk: { at: () => ({ x: 903, y: 627, a: 2 }), contact: true },
      // On the side of the head (S2 scratch); follows the body's head point.
      head: {
        at: (b) => {
          const c = headOf(b);
          return { x: c.x - 44, y: c.y - 2, a: -112 };
        },
        contact: true,
      },
      // S2 thinking (STORY.md): the near (right) hand resting ON TOP of the head, in front of it (the
      // near arm is drawn above the head), fingers lying back over the cap; follows the head point.
      headTop: {
        at: (b) => {
          const c = headOf(b);
          return { x: c.x - 2, y: c.y - HEAD_H / 2 - 7, a: 176 };
        },
        contact: true,
      },
      // A small explaining gesture: palm up, toward the mockup monitor (S3).
      palm: { at: () => ({ x: 938, y: 615, a: -24 }) },
    },
    F: {
      thigh: t.F,
      keys: { at: () => ({ x: KEYBOARD_X - 15, y: 622, a: 2 }), contact: true },
      desk: { at: () => ({ x: 882, y: 624, a: 2 }), contact: true },
      // S2 scratch: the far (left) hand on the side of the head, BEHIND it (STORY.md layering): the
      // wrist below the back of the skull, the fingers reaching up so only they peek out past it.
      head: {
        at: (b) => {
          const c = headOf(b);
          return { x: c.x - 38, y: c.y + 16, a: -118 };
        },
        contact: true,
      },
    },
  };
};

/** Registers both arms of a rig with the solver. */
export function registerArms(
  rigId: string,
  hip: Pt,
  targets: Record<'N' | 'F', Record<string, TargetDef>>,
  start: { N: string; F: string },
  desk?: DeskSlab,
) {
  registerArm(rigId, 'N', hip, targets.N, start.N, desk);
  registerArm(rigId, 'F', hip, targets.F, start.F, desk);
}

export function DevRoomBg({ neon, sign, strip }: { neon: Neon; sign: SignSpec; strip?: Neon }) {
  return (
    <g>
      <Glow cx={1040} cy={520} rx={760} ry={420} color={neon} opacity={0.22} />
      <Shelf x={250} y={360} w={260} />
      {strip && <NeonStrip x1={256} x2={504} y={372} neon={strip} width={2.4} />}
      <Poster x={300} y={470} w={150} h={110} accent="cyan" />
      <NeonTextSign {...sign} />
    </g>
  );
}

export function DevRoomMid({
  prefix,
  main,
  side,
  pose,
  neon,
  deskStrip,
  floorStrip,
  ceiling,
  monitorTop = DEV_MONITORS.main.top,
  mainLight = 'cyan',
  sideLight = 'cyan',
  onDesk,
  keyboardX = KEYBOARD_X,
  skin = 'dev',
}: {
  prefix: string;
  /** Outfit: black on black at the desk (S2, S4); suit + heart shorts in the meeting (S3). */
  skin?: Extract<Skin, 'dev' | 'devMeeting'>;
  /** Screen content of the MAIN monitor (DEV_MAIN_SCREEN) and the SECONDARY one (DEV_SIDE_SCREEN). */
  main: ReactNode;
  side: ReactNode;
  pose: Pose;
  /** The room's neon (pendant light tint). */
  neon: Neon;
  /** Optional neon strips: under the desk top, along the floor. */
  deskStrip?: Neon;
  floorStrip?: Neon;
  ceiling?: Neon;
  /** Top of the main monitor (the secondary keeps its offset). */
  monitorTop?: number;
  mainLight?: GlowColor;
  sideLight?: GlowColor;
  /** Extra objects on the desk (in front of the monitors). */
  onDesk?: ReactNode;
  /** Keyboard centre (Section 4 slides it right, out of the SHIP word's way). */
  keyboardX?: number;
}) {
  const dy = monitorTop - DEV_MONITORS.main.top;
  return (
    <Storey ceiling={ceiling}>
      <PendantLamp x={1250} y={250} light={neon} />
      {floorStrip && <NeonStrip x1={-300} x2={2200} y={FLOOR_Y - 3} neon={floorStrip} width={2.4} />}
      <g id={`${prefix}-chair`}>
        <ChairSide x={DEV_HIP.x} seatY={DEV_HIP.y} />
      </g>
      <g>
        <Desk x1={DEV_DESK.x1} x2={DEV_DESK.x2} />
        {deskStrip && (
          <NeonStrip
            x1={DEV_DESK.x1 + 14}
            x2={DEV_DESK.x2 - 14}
            y={DEV_DESK.y + 22}
            neon={deskStrip}
            width={2}
          />
        )}
        <g data-focal>
          <Monitor
            id={`${prefix}-mon-r`}
            {...DEV_MONITORS.side}
            top={DEV_MONITORS.side.top + dy}
            light={sideLight}
            angled
          >
            {side}
          </Monitor>
        </g>
        <g data-focal>
          <PcTower id={`${prefix}-pc`} {...DEV_PC} />
        </g>
        <g data-focal>
          <Monitor id={`${prefix}-mon-l`} {...DEV_MONITORS.main} top={monitorTop} light={mainLight}>
            {main}
          </Monitor>
        </g>
        <GamingKeyboard id={`${prefix}-kb`} cx={keyboardX} />
        <GamingMouse id={`${prefix}-mouse`} cx={keyboardX + 128} />
      </g>
      <g data-focal>
        <Rig id={`${prefix}-dev`} skin={skin} hip={DEV_HIP} pose={pose} seated />
      </g>
      {onDesk}
    </Storey>
  );
}

/** The developer's near (right) arm, drawn in front of Pak's head (scene `Near` layer). */
export function DevRoomNear({
  prefix,
  pose,
  skin = 'dev',
}: {
  prefix: string;
  pose: Pose;
  skin?: Extract<Skin, 'dev' | 'devMeeting'>;
}) {
  return <RigNear id={`${prefix}-dev`} skin={skin} hip={DEV_HIP} pose={pose} />;
}

export function DevRoomFg() {
  return <Plant x={360} scale={0.95} />;
}

type Tok = 'cyan' | 'amber' | 'ink' | 'ok' | 'violet' | 'err';
/** Syntax-coloured code: per line an indent and a list of [width, colour] tokens. */
const CODE: [number, [number, Tok][]][] = [
  [
    0,
    [
      [22, 'violet'],
      [30, 'cyan'],
      [10, 'ink'],
      [26, 'amber'],
    ],
  ],
  [
    0,
    [
      [22, 'violet'],
      [40, 'cyan'],
      [14, 'ink'],
    ],
  ],
  [0, []],
  [
    0,
    [
      [30, 'violet'],
      [36, 'cyan'],
      [24, 'ink'],
    ],
  ],
  [
    10,
    [
      [22, 'violet'],
      [22, 'ink'],
      [8, 'ink'],
      [40, 'amber'],
    ],
  ],
  [
    10,
    [
      [18, 'cyan'],
      [30, 'ink'],
      [20, 'ok'],
    ],
  ],
  [
    20,
    [
      [24, 'violet'],
      [44, 'cyan'],
      [16, 'ink'],
    ],
  ],
  [
    20,
    [
      [30, 'ink'],
      [26, 'amber'],
    ],
  ],
  [10, [[8, 'ink']]],
  [
    10,
    [
      [22, 'violet'],
      [34, 'ink'],
      [12, 'err'],
    ],
  ],
  [0, [[8, 'ink']]],
];

/** Code editor (S2 / S4 main): tab bar, line-number gutter, syntax-coloured lines, a caret. */
export function EditorScreen({
  w = DEV_MAIN_SCREEN.w,
  h = DEV_MAIN_SCREEN.h,
  caretId,
  lineId,
}: {
  w?: number;
  h?: number;
  caretId?: string;
  /** Ids `${lineId}-${i}` on the code lines (S2 writes them on the scrubbed timeline). */
  lineId?: string;
}) {
  const step = (h - 28) / CODE.length;
  return (
    <g>
      <rect width={w} height={h} className="fill-night-950" fillOpacity={0.55} />
      {/* Tab bar + window dots. */}
      <rect width={w} height={14} className="fill-night-950" fillOpacity={0.8} />
      {[0, 1, 2].map((i) => (
        <circle
          key={i}
          cx={8 + i * 8}
          cy={7}
          r={2.4}
          className={i === 0 ? 'fill-err' : i === 1 ? 'fill-amber' : 'fill-ok'}
        />
      ))}
      <rect x={36} y={2} width={46} height={12} rx={2} className="fill-night-700" />
      <rect x={41} y={6.5} width={30} height={2.5} rx={1.2} className="fill-ink" fillOpacity={0.75} />
      <rect x={86} y={6.5} width={26} height={2.5} rx={1.2} className="fill-ink" fillOpacity={0.3} />
      {/* Gutter with line numbers. */}
      <rect y={14} width={16} height={h - 14} className="fill-night-950" fillOpacity={0.4} />
      {CODE.map(([indent, toks], i) => {
        let x = 22 + indent;
        const y = 20 + i * step;
        return (
          <g key={i} id={lineId ? `${lineId}-${i}` : undefined}>
            <rect
              x={5}
              y={y}
              width={i + 1 > 9 ? 7 : 4}
              height={2.6}
              rx={1}
              className="fill-ink-3"
              fillOpacity={0.5}
            />
            {toks.map(([tw, c], k) => {
              const el = (
                <rect
                  key={k}
                  x={x}
                  y={y}
                  width={tw}
                  height={2.8}
                  rx={1.2}
                  className={`fill-${c}`}
                  fillOpacity={c === 'ink' ? 0.55 : 0.85}
                />
              );
              x += tw + 3;
              return el;
            })}
          </g>
        );
      })}
      <rect id={caretId} x={22 + 20 + 33} y={20 + 7 * step - 1} width={1.6} height={5} className="fill-ink" />
      {/* Status bar. */}
      <rect y={h - 6} width={w} height={6} className="fill-violet" fillOpacity={0.55} />
    </g>
  );
}

/** Terminal (S2 secondary): prompt lines, output, a blinking cursor (`cursorId`). */
export function TerminalScreen({
  cursorId,
  rowId,
  w = DEV_SIDE_SCREEN.w,
  h = DEV_SIDE_SCREEN.h,
}: {
  cursorId: string;
  /** Ids `${rowId}-${i}` on the output rows (S2 prints them on the scrubbed timeline). */
  rowId?: string;
  w?: number;
  h?: number;
}) {
  const rows: [Tok, number, Tok, number][] = [
    ['ok', 10, 'ink', 60],
    ['ink', 0, 'ink', 90],
    ['ink', 0, 'cyan', 70],
    ['ok', 10, 'ink', 48],
    ['ink', 0, 'ok', 100],
    ['ink', 0, 'ink', 76],
    ['ok', 10, 'amber', 54],
  ];
  return (
    <g>
      <rect width={w} height={h} className="fill-night-950" fillOpacity={0.75} />
      <rect width={w} height={11} className="fill-night-700" fillOpacity={0.8} />
      <rect x={w / 2 - 18} y={4} width={36} height={2.5} rx={1.2} className="fill-ink" fillOpacity={0.4} />
      {rows.map(([pc, pw, c, cw], i) => (
        <g key={i} id={rowId ? `${rowId}-${i}` : undefined}>
          {pw > 0 && <rect x={8} y={18 + i * 11} width={pw} height={3} rx={1.5} className={`fill-${pc}`} />}
          <rect
            x={8 + (pw ? pw + 4 : 0)}
            y={18 + i * 11}
            width={cw}
            height={3}
            rx={1.5}
            className={`fill-${c}`}
            fillOpacity={c === 'ink' ? 0.5 : 0.8}
          />
        </g>
      ))}
      <rect x={8} y={18 + rows.length * 11 - 1} width={10} height={3} rx={1.5} className="fill-ok" />
      <rect
        x={22}
        y={18 + rows.length * 11 - 3}
        width={5}
        height={7}
        rx={1}
        id={cursorId}
        className="fill-cyan"
      />
    </g>
  );
}

/** Idle tweens shared by dev rooms: breathing, PC LED, terminal cursor. */
export function devIdle(prefix: string): gsap.core.Animation[] {
  const anims: gsap.core.Animation[] = [
    breathe(`${prefix}-dev`, 2),
    gsap.to(`#${prefix}-pc-led`, { opacity: 0.3, duration: 1.4, ease: 'sine.inOut', repeat: -1, yoyo: true }),
    ...pcIdle(`${prefix}-pc`),
    ...keyboardIdle(`${prefix}-kb`),
  ];
  for (const blink of [`${prefix}-cursor`, `${prefix}-caret`]) {
    const el = document.getElementById(blink);
    if (el) anims.push(gsap.to(el, { opacity: 0, duration: 0.5, ease: 'steps(1)', repeat: -1, yoyo: true }));
  }
  return anims;
}
