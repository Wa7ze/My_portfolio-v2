import type { ReactNode } from 'react';
import { gsap } from '../../lib/gsap';
import type { Theme } from '../config';
import { type DeskSlab, headOf, registerArm, type TargetDef } from '../lib/armSolver';
import type { IdleChannel } from '../lib/idle';
import { DESK_Y, FLOOR_Y, type Pt } from '../world';
import {
  Bulb,
  ChairSide,
  CodeLines,
  Desk,
  Glow,
  Keyboard,
  Monitor,
  NightWindow,
  PcCase,
  PendantLamp,
  Plant,
  Poster,
  Shelf,
  Storey,
} from './props';
import { headAt, idleOf, makePose, Rig, RigNear, type Pose, type Skin } from './rig';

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
    },
    F: {
      thigh: t.F,
      desk: { at: () => ({ x: 884, y: 626, a: 4 }), contact: true },
    },
  };
};

export function ClientRoomBg({ theme }: { theme: Theme }) {
  return (
    <g>
      <Glow cx={CLIENT_BULB.x} cy={CLIENT_BULB.y} rx={900} ry={560} color="amber" opacity={0.26} />
      <Glow cx={1150} cy={560} rx={520} ry={320} color={theme} opacity={0.4} />
      <NightWindow x={240} y={230} w={260} h={250} />
      <Poster x={960} y={230} w={130} h={96} accent="amber" />
    </g>
  );
}

export function ClientRoomMid({
  prefix,
  screen,
  pose,
  children,
}: {
  prefix: string;
  screen: ReactNode;
  pose: Pose;
  children?: ReactNode;
}) {
  return (
    <Storey>
      <ChairSide x={CLIENT_HIP.x} seatY={CLIENT_HIP.y} />
      <g data-focal>
        <Rig id={`${prefix}-client`} skin="client" hip={CLIENT_HIP} pose={pose} seated />
      </g>
      <Desk x1={CLIENT_DESK.x1} x2={CLIENT_DESK.x2} />
      <Keyboard cx={930} />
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
export const DEV_DESK = { x1: 800, x2: 1335, y: DESK_Y } as const;
export const DEV_LEAN = 8;
export const DEV_MONITORS = {
  left: { cx: 965, top: 470, w: 180, h: 126 },
  right: { cx: 1162, top: 470, w: 180, h: 126 },
} as const;
export const DEV_SCREEN = { w: DEV_MONITORS.left.w - 16, h: DEV_MONITORS.left.h - 16 } as const;
export const KEYBOARD_X = 905;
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

export function DevRoomBg({ theme }: { theme: Theme }) {
  return (
    <g>
      <Glow cx={980} cy={520} rx={760} ry={420} color={theme} opacity={0.3} />
      <Shelf x={250} y={360} w={260} />
      <Poster x={300} y={470} w={150} h={110} accent="cyan" />
    </g>
  );
}

export function DevRoomMid({
  prefix,
  left,
  right,
  pose,
  theme,
  monitorTop = DEV_MONITORS.left.top,
  onDesk,
  deskId,
  keyboard = true,
  overlay,
  skin = 'dev',
}: {
  prefix: string;
  /** Outfit: black on black at the desk (S2, S4); suit + heart shorts in the meeting (S3). */
  skin?: Extract<Skin, 'dev' | 'devMeeting'>;
  left: ReactNode;
  right: ReactNode;
  pose: Pose;
  theme: Theme;
  monitorTop?: number;
  /** Extra objects on the desk (in front of the monitors). */
  onDesk?: ReactNode;
  /** Id of the group holding desk + monitors + PC (Section 4 shakes it). */
  deskId?: string;
  keyboard?: boolean;
  /** Drawn on top of the whole room (e.g. a spotlight vignette). */
  overlay?: ReactNode;
}) {
  return (
    <Storey>
      <PendantLamp x={1235} y={250} light={theme} />
      <g id={`${prefix}-chair`}>
        <ChairSide x={DEV_HIP.x} seatY={DEV_HIP.y} />
      </g>
      <g id={deskId}>
        <Desk x1={DEV_DESK.x1} x2={DEV_DESK.x2} />
        {keyboard && <Keyboard cx={KEYBOARD_X} />}
        <g data-focal>
          <Monitor id={`${prefix}-mon-l`} {...DEV_MONITORS.left} top={monitorTop}>
            {left}
          </Monitor>
          <Monitor id={`${prefix}-mon-r`} {...DEV_MONITORS.right} top={monitorTop}>
            {right}
          </Monitor>
        </g>
        <PcCase x={1272} ledId={`${prefix}-pc-led`} />
      </g>
      <g data-focal>
        <Rig id={`${prefix}-dev`} skin={skin} hip={DEV_HIP} pose={pose} seated />
      </g>
      {onDesk}
      {overlay}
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

/** Code editor screen content. */
export function EditorScreen() {
  return (
    <g>
      <rect width={DEV_SCREEN.w} height={16} className="fill-navy-950" fillOpacity={0.6} />
      {[0, 1, 2].map((i) => (
        <circle
          key={i}
          cx={10 + i * 11}
          cy={8}
          r={3}
          className={i === 0 ? 'fill-err' : i === 1 ? 'fill-amber' : 'fill-ok'}
        />
      ))}
      <CodeLines
        x={10}
        y={26}
        step={13}
        rows={[
          [0, 60, 'cyan'],
          [12, 100, 'ink'],
          [12, 80, 'amber'],
          [24, 90, 'ink'],
          [24, 50, 'cyan'],
          [12, 110, 'ink'],
          [0, 30, 'cyan'],
        ]}
      />
    </g>
  );
}

/** Terminal screen content; `cursorId` is the blinking cursor. */
export function TerminalScreen({ cursorId }: { cursorId: string }) {
  return (
    <g>
      <CodeLines
        x={10}
        y={16}
        step={13}
        rows={[
          [0, 50, 'ok'],
          [0, 110, 'ink'],
          [0, 90, 'ink'],
          [0, 70, 'cyan'],
          [0, 120, 'ink'],
        ]}
      />
      <rect x={10} y={16 + 5 * 13} width={8} height={10} rx={2} id={cursorId} className="fill-cyan" />
    </g>
  );
}

/** Idle tweens shared by dev rooms: breathing, PC LED, terminal cursor. */
export function devIdle(prefix: string): gsap.core.Animation[] {
  const anims: gsap.core.Animation[] = [
    breathe(`${prefix}-dev`, 2),
    gsap.to(`#${prefix}-pc-led`, { opacity: 0.3, duration: 1.4, ease: 'sine.inOut', repeat: -1, yoyo: true }),
  ];
  const cursor = document.getElementById(`${prefix}-cursor`);
  if (cursor)
    anims.push(gsap.to(cursor, { opacity: 0, duration: 0.5, ease: 'steps(1)', repeat: -1, yoyo: true }));
  return anims;
}
