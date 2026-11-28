import type { ReactNode } from 'react';
import type { Theme } from '../config';
import { DESK_Y, FLOOR_Y, H } from '../world';

/* Shared scene props. All coordinates are scene-local (1920×1080 stage). Colours are theme tokens. */

type GlowColor = 'amber' | 'cyan' | 'green' | 'red' | 'white' | Theme;

export function Glow({
  id,
  cx,
  cy,
  rx,
  ry = rx,
  color,
  opacity = 1,
}: {
  id?: string;
  cx: number;
  cy: number;
  rx: number;
  ry?: number;
  color: GlowColor;
  opacity?: number;
}) {
  return (
    <ellipse id={id} cx={cx} cy={cy} rx={rx} ry={ry} fill={`url(#story-glow-${color})`} opacity={opacity} />
  );
}

export function ContactShadow({
  cx,
  cy = FLOOR_Y + 4,
  rx,
  ry = rx * 0.14,
}: {
  cx: number;
  cy?: number;
  rx: number;
  ry?: number;
}) {
  return <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="url(#story-shadow)" />;
}

/** An open table: slab + two legs, a warm rim highlight and a floor shadow. */
export function Desk({ x1, x2, y = DESK_Y, id }: { x1: number; x2: number; y?: number; id?: string }) {
  const w = x2 - x1;
  return (
    <g id={id}>
      <ContactShadow cx={x1 + w / 2} rx={w / 2 + 60} ry={30} />
      {[x1 + 26, x2 - 44].map((lx) => (
        <g key={lx}>
          <rect x={lx} y={y + 14} width={18} height={FLOOR_Y - y - 14} rx={4} className="fill-navy-700" />
          <rect x={lx} y={y + 14} width={18} height={FLOOR_Y - y - 14} rx={4} fill="url(#story-shade-side)" />
        </g>
      ))}
      <rect x={x1} y={y} width={w} height={20} rx={6} className="fill-story-desk" />
      <rect x={x1} y={y} width={w} height={20} rx={6} fill="url(#story-shade)" />
      <rect
        x={x1 + 8}
        y={y}
        width={w - 16}
        height={2.5}
        rx={1.25}
        className="fill-amber"
        fillOpacity={0.35}
      />
    </g>
  );
}

/** A monitor on the desk. `children` draw in screen coordinates (0..w-16 × 0..h-16), clipped. */
export function Monitor({
  id,
  cx,
  top,
  w,
  h,
  children,
  light = 'cyan',
}: {
  id?: string;
  cx: number;
  top: number;
  w: number;
  h: number;
  children?: ReactNode;
  light?: GlowColor;
}) {
  const sx = cx - w / 2 + 8;
  const sy = top + 8;
  const sw = w - 16;
  const sh = h - 16;
  return (
    <g id={id}>
      {/* Screen light spilling onto the wall and desk. */}
      <Glow cx={cx} cy={top + h / 2} rx={w * 0.95} ry={h * 1.1} color={light} opacity={0.35} />
      <rect x={cx - 7} y={top + h} width={14} height={DESK_Y - top - h} className="fill-navy-600" />
      <rect x={cx - 48} y={DESK_Y - 7} width={96} height={8} rx={4} className="fill-navy-600" />
      <rect
        x={cx - w / 2}
        y={top}
        width={w}
        height={h}
        rx={12}
        className="fill-navy-800 stroke-cyan"
        strokeOpacity={0.25}
        strokeWidth={2}
      />
      <svg
        id={id ? `${id}-screen` : undefined}
        x={sx}
        y={sy}
        width={sw}
        height={sh}
        viewBox={`0 0 ${sw} ${sh}`}
      >
        <rect width={sw} height={sh} rx={6} fill="url(#story-screen)" />
        {children}
        <path
          d={`M${sw * 0.55} 0 L${sw * 0.75} 0 L${sw * 0.35} ${sh} L${sw * 0.15} ${sh} Z`}
          className="fill-ink"
          fillOpacity={0.035}
        />
      </svg>
    </g>
  );
}

export function Keyboard({ cx, y = DESK_Y }: { cx: number; y?: number }) {
  return (
    <g>
      <rect x={cx - 80} y={y - 10} width={160} height={12} rx={4} className="fill-navy-600" />
      {Array.from({ length: 9 }, (_, i) => (
        <rect
          key={i}
          x={cx - 70 + i * 16}
          y={y - 8}
          width={11}
          height={4}
          rx={1.5}
          className="fill-cyan"
          fillOpacity={0.3}
        />
      ))}
    </g>
  );
}

/** Lines of "code" for screens. */
export function CodeLines({
  x = 14,
  y = 16,
  rows,
  step = 16,
}: {
  x?: number;
  y?: number;
  rows: [number, number, 'cyan' | 'amber' | 'ink' | 'ok'][];
  step?: number;
}) {
  return (
    <g>
      {rows.map(([indent, width, color], i) => (
        <rect
          key={i}
          x={x + indent}
          y={y + i * step}
          width={width}
          height={6}
          rx={3}
          className={`fill-${color}`}
          fillOpacity={color === 'ink' ? 0.35 : 0.6}
        />
      ))}
    </g>
  );
}

/** Placeholder landing page: navbar, hero block, button, cards. Drawn in a w×h box. */
export function MockupPage({ w, h }: { w: number; h: number }) {
  const pad = 12;
  const cardW = (w - pad * 2 - 16) / 3;
  return (
    <g>
      <rect x={0} y={0} width={w} height={22} className="fill-navy-950" fillOpacity={0.7} />
      <circle cx={pad + 5} cy={11} r={5} className="fill-amber" />
      {[0, 1, 2].map((i) => (
        <rect
          key={i}
          x={w - pad - 34 - i * 40}
          y={8}
          width={30}
          height={6}
          rx={3}
          className="fill-ink"
          fillOpacity={0.35}
        />
      ))}
      <rect
        x={pad}
        y={32}
        width={w - pad * 2}
        height={h * 0.36}
        rx={8}
        className="fill-cyan"
        fillOpacity={0.14}
      />
      <rect x={pad + 14} y={46} width={w * 0.45} height={10} rx={5} className="fill-ink" fillOpacity={0.75} />
      <rect x={pad + 14} y={63} width={w * 0.3} height={6} rx={3} className="fill-ink" fillOpacity={0.35} />
      <rect x={pad + 14} y={78} width={58} height={16} rx={8} className="fill-amber" />
      {[0, 1, 2].map((i) => (
        <rect
          key={i}
          x={pad + i * (cardW + 8)}
          y={32 + h * 0.36 + 10}
          width={cardW}
          height={h - (32 + h * 0.36 + 10) - pad}
          rx={6}
          className="fill-navy-600"
        />
      ))}
    </g>
  );
}

/** White PC case standing on the desk (Section 2–4). */
export function PcCase({ x, w = 50, h = 120, ledId }: { x: number; w?: number; h?: number; ledId?: string }) {
  const top = DESK_Y - h;
  return (
    <g>
      <Glow cx={x + w / 2} cy={top + h / 2} rx={w * 1.4} ry={h * 0.9} color="white" opacity={0.25} />
      <rect x={x} y={top} width={w} height={h} rx={10} className="fill-ink" />
      <rect x={x} y={top} width={w} height={h} rx={10} fill="url(#story-shade-side)" />
      <rect
        x={x + 12}
        y={top + 16}
        width={w - 24}
        height={h * 0.45}
        rx={6}
        className="fill-navy-800"
        fillOpacity={0.12}
      />
      {Array.from({ length: 5 }, (_, i) => (
        <rect
          key={i}
          x={x + 18}
          y={top + h * 0.62 + i * 9}
          width={w - 36}
          height={3}
          rx={1.5}
          className="fill-navy-700"
          fillOpacity={0.25}
        />
      ))}
      <circle id={ledId} cx={x + w / 2} cy={top + 30} r={4.5} className="fill-cyan" />
    </g>
  );
}

/** Ceiling bulb on a cord. `idPrefix` exposes the lit parts for the intro / flicker. */
export function Bulb({
  x,
  y,
  idPrefix,
  dim = false,
}: {
  x: number;
  y: number;
  idPrefix: string;
  dim?: boolean;
}) {
  const k = dim ? 0.6 : 1;
  return (
    <g id={idPrefix}>
      <g id={`${idPrefix}-halo`}>
        <Glow cx={x} cy={y} rx={560} ry={460} color="amber" opacity={0.5 * k} />
      </g>
      <rect data-nofocal x={x - 1.5} y={-40} width={3} height={y - 28 + 40} className="fill-navy-600" />
      <rect x={x - 11} y={y - 36} width={22} height={18} rx={4} className="fill-navy-600" />
      <circle cx={x} cy={y} r={26} className="fill-navy-700" />
      <g id={`${idPrefix}-lit`}>
        <circle cx={x} cy={y} r={26} className="fill-amber" opacity={0.85 * k + 0.15} />
        <circle cx={x - 8} cy={y - 8} r={8} className="fill-ink" opacity={0.55} />
      </g>
      <path
        d={`M${x - 8} ${y + 4} Q${x - 4} ${y - 8} ${x} ${y + 4} Q${x + 4} ${y - 8} ${x + 8} ${y + 4}`}
        className="stroke-amber-soft"
        strokeWidth={2}
        fill="none"
      />
      <g id={`${idPrefix}-glow`}>
        <Glow cx={x} cy={y} rx={110} color="amber" opacity={0.9 * k} />
      </g>
    </g>
  );
}

/** Satellite dish on a short mast (mounted on the floor slab between storeys), dish facing up. */
export function Satellite({ x, y, lightId }: { x: number; y: number; lightId?: string }) {
  return (
    <g>
      <rect x={x - 5} y={y + 16} width={10} height={60} className="fill-navy-600" />
      <rect x={x - 30} y={y + 72} width={60} height={10} rx={4} className="fill-navy-600" />
      <g transform={`rotate(-24 ${x} ${y})`}>
        <path
          d={`M${x - 56} ${y - 6} Q${x} ${y + 52} ${x + 56} ${y - 6} Z`}
          className="fill-navy-600 stroke-cyan"
          strokeOpacity={0.35}
          strokeWidth={2}
        />
        <path d={`M${x - 56} ${y - 6} Q${x} ${y + 52} ${x + 56} ${y - 6} Z`} fill="url(#story-shade)" />
        <path d={`M${x} ${y + 16} L${x} ${y - 34}`} className="stroke-navy-600" strokeWidth={4} />
        <circle cx={x} cy={y - 36} r={7} className="fill-cyan" />
      </g>
      <Glow cx={x - 15} cy={y - 33} rx={44} color="cyan" opacity={0.6} />
      <circle id={lightId} cx={x + 10} cy={y + 30} r={4} className="fill-err" />
    </g>
  );
}

/** Server rack with 4 port modules and green LEDs. Ids: `${id}-led-{i}`, `${id}-flash-{i}`. */
export function ServerRack({ id, x, top, w = 230 }: { id: string; x: number; top: number; w?: number }) {
  const h = FLOOR_Y - top;
  const portY = (i: number) => top + 90 + i * 64;
  return (
    <g id={id}>
      <ContactShadow cx={x + w / 2} rx={w * 0.8} ry={22} />
      <Glow cx={x + w / 2} cy={top + h * 0.4} rx={w * 1.3} ry={h * 0.7} color="green" opacity={0.18} />
      <rect
        x={x}
        y={top}
        width={w}
        height={h}
        rx={14}
        className="fill-navy-800 stroke-cyan"
        strokeOpacity={0.2}
        strokeWidth={2}
      />
      <rect x={x} y={top} width={w} height={h} rx={14} fill="url(#story-shade)" />
      <rect x={x + 16} y={top + 18} width={w - 32} height={40} rx={6} className="fill-navy-900" />
      {Array.from({ length: 6 }, (_, i) => (
        <rect
          key={i}
          x={x + 26 + i * 30}
          y={top + 34}
          width={18}
          height={8}
          rx={2}
          className="fill-cyan"
          fillOpacity={0.15}
        />
      ))}
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <rect x={x + 16} y={portY(i)} width={w - 32} height={46} rx={8} className="fill-navy-900" />
          <rect
            x={x + 32}
            y={portY(i) + 13}
            width={34}
            height={20}
            rx={3}
            className="fill-navy-950 stroke-cyan"
            strokeOpacity={0.3}
          />
          <rect
            x={x + 76}
            y={portY(i) + 20}
            width={70}
            height={6}
            rx={3}
            className="fill-ink"
            fillOpacity={0.12}
          />
          <g id={`${id}-flash-${i}`} opacity={0}>
            <Glow cx={x + w - 38} cy={portY(i) + 23} rx={46} color="green" />
            <rect
              x={x + 16}
              y={portY(i)}
              width={w - 32}
              height={46}
              rx={8}
              className="fill-ok"
              fillOpacity={0.12}
            />
          </g>
          <circle id={`${id}-led-${i}`} cx={x + w - 38} cy={portY(i) + 23} r={6} className="fill-ok" />
        </g>
      ))}
      {Array.from({ length: 4 }, (_, i) => (
        <rect
          key={i}
          x={x + 16}
          y={portY(4) + 6 + i * 22}
          width={w - 32}
          height={10}
          rx={5}
          className="fill-navy-900"
        />
      ))}
    </g>
  );
}

/** A .zip file icon (centred on 0,0; ~64×80). */
export function ZipIcon() {
  return (
    <g>
      <Glow cx={0} cy={0} rx={70} color="amber" opacity={0.7} />
      <path d="M-30 -40 L14 -40 L32 -22 L32 40 L-30 40 Z" className="fill-ink" />
      <path d="M14 -40 L14 -22 L32 -22 Z" className="fill-ink-3" />
      {Array.from({ length: 5 }, (_, i) => (
        <rect
          key={i}
          x={i % 2 === 0 ? -6 : -1}
          y={-36 + i * 9}
          width={7}
          height={6}
          rx={1}
          className="fill-amber"
        />
      ))}
      <rect x={-9} y={10} width={18} height={18} rx={3} className="fill-amber" />
      <rect x={-4} y={16} width={8} height={6} rx={1.5} className="fill-navy-950" />
    </g>
  );
}

/** Speech cloud, tail at the bottom; drawn centred on (0,0) of a w×h box. */
export function TalkCloud({ w, h, tail = 'left' }: { w: number; h: number; tail?: 'left' | 'right' }) {
  const tx = tail === 'left' ? -w * 0.22 : w * 0.22;
  const dir = tail === 'left' ? -1 : 1;
  return (
    <g>
      <Glow cx={0} cy={0} rx={w * 0.8} ry={h * 0.9} color="white" opacity={0.35} />
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={h * 0.42} className="fill-ink" />
      <path
        d={`M${tx - 14} ${h / 2 - 4} L${tx + dir * 6} ${h / 2 + 26} L${tx + 18} ${h / 2 - 4} Z`}
        className="fill-ink"
      />
      {[0, 1, 2].map((i) => (
        <rect
          key={i}
          x={-w / 2 + w * 0.16}
          y={-h / 2 + h * (0.26 + i * 0.2)}
          width={w * (i === 2 ? 0.4 : 0.68)}
          height={h * 0.09}
          rx={h * 0.045}
          className="fill-navy-700"
          fillOpacity={0.55}
        />
      ))}
    </g>
  );
}

/** Night window (background). */
export function NightWindow({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  const stars: [number, number, number][] = [
    [0.18, 0.2, 2],
    [0.42, 0.12, 1.5],
    [0.7, 0.28, 2.2],
    [0.3, 0.45, 1.4],
    [0.82, 0.55, 1.6],
    [0.55, 0.62, 1.2],
  ];
  return (
    <g>
      <rect x={x - 10} y={y - 10} width={w + 20} height={h + 20} rx={10} className="fill-navy-700" />
      <rect x={x} y={y} width={w} height={h} rx={4} fill="url(#story-night)" />
      {stars.map(([sx, sy, r], i) => (
        <circle key={i} cx={x + sx * w} cy={y + sy * h} r={r} className="fill-ink" opacity={0.7} />
      ))}
      <circle cx={x + w * 0.74} cy={y + h * 0.24} r={18} className="fill-amber-soft" opacity={0.85} />
      <circle cx={x + w * 0.74 + 8} cy={y + h * 0.24 - 5} r={15} className="fill-navy-950" opacity={0.85} />
      <rect x={x + w / 2 - 4} y={y} width={8} height={h} className="fill-navy-700" />
      <rect x={x} y={y + h / 2 - 4} width={w} height={8} className="fill-navy-700" />
      <rect x={x - 22} y={y + h + 8} width={w + 44} height={12} rx={6} className="fill-navy-600" />
    </g>
  );
}

/** Wall frame / poster (background). */
export function Poster({
  x,
  y,
  w,
  h,
  accent = 'cyan',
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  accent?: 'cyan' | 'amber';
}) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={8} className="fill-navy-700" />
      <rect x={x + 10} y={y + 10} width={w - 20} height={h - 20} rx={4} className="fill-navy-900" />
      <circle
        cx={x + w * 0.35}
        cy={y + h * 0.42}
        r={Math.min(w, h) * 0.16}
        className={`fill-${accent}`}
        fillOpacity={0.45}
      />
      <path
        d={`M${x + 16} ${y + h - 18} L${x + w * 0.45} ${y + h * 0.55} L${x + w * 0.65} ${y + h * 0.72} L${x + w - 16} ${y + h * 0.5} L${x + w - 16} ${y + h - 18} Z`}
        className={`fill-${accent}`}
        fillOpacity={0.25}
      />
    </g>
  );
}

/** Shelf with a few boxes and a plant (background). */
export function Shelf({ x, y, w }: { x: number; y: number; w: number }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={10} rx={5} className="fill-navy-600" />
      <rect x={x + 16} y={y - 64} width={22} height={64} rx={3} className="fill-cyan" fillOpacity={0.3} />
      <rect x={x + 42} y={y - 54} width={18} height={54} rx={3} className="fill-amber" fillOpacity={0.35} />
      <rect x={x + 64} y={y - 70} width={24} height={70} rx={3} className="fill-navy-600" />
      <rect x={x + w - 70} y={y - 34} width={36} height={34} rx={6} className="fill-navy-600" />
      <path
        d={`M${x + w - 52} ${y - 34} C${x + w - 80} ${y - 70} ${x + w - 66} ${y - 92} ${x + w - 52} ${y - 58} C${x + w - 44} ${y - 96} ${x + w - 20} ${y - 80} ${x + w - 50} ${y - 34} Z`}
        className="fill-ok"
        fillOpacity={0.55}
      />
    </g>
  );
}

/** Potted plant (foreground decoration). */
export function Plant({ x, scale = 1 }: { x: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${FLOOR_Y}) scale(${scale})`}>
      <ellipse cx={0} cy={6} rx={70} ry={12} fill="url(#story-shadow)" />
      <path d="M-34 0 L-42 -70 L42 -70 L34 0 Z" className="fill-navy-600" />
      <path d="M-34 0 L-42 -70 L42 -70 L34 0 Z" fill="url(#story-shade-side)" />
      {[
        'M0 -70 C-60 -120 -80 -190 -30 -230 C-30 -170 -10 -120 0 -70 Z',
        'M0 -70 C40 -130 90 -170 70 -240 C30 -200 10 -140 0 -70 Z',
        'M0 -70 C-10 -150 10 -220 20 -280 C40 -210 30 -140 0 -70 Z',
      ].map((d) => (
        <path key={d} d={d} className="fill-ok" fillOpacity={0.35} />
      ))}
    </g>
  );
}

/** Floor of a storey + the slab down to the next one + this storey's ceiling strip. Wide enough
 *  to fill the frame at any zoom. */
export function Storey({ children }: { children?: ReactNode }) {
  const x = -1400;
  const w = 4700;
  return (
    <g>
      <rect x={x} y={0} width={w} height={14} className="fill-navy-700" />
      <rect x={x} y={14} width={w} height={3} className="fill-cyan" fillOpacity={0.08} />
      <rect x={x} y={FLOOR_Y} width={w} height={40} fill="url(#story-floor)" />
      <rect x={x} y={FLOOR_Y - 1} width={w} height={2} className="fill-cyan" fillOpacity={0.12} />
      <rect x={x} y={FLOOR_Y + 40} width={w} height={H - FLOOR_Y - 40} className="fill-navy-950" />
      {Array.from({ length: 24 }, (_, i) => (
        <rect
          key={i}
          x={x + i * 200}
          y={FLOOR_Y + 70}
          width={120}
          height={6}
          rx={3}
          className="fill-navy-800"
        />
      ))}
      {children}
    </g>
  );
}

/** Office chair in side view (facing +x): backrest behind the sitter, cushion squashed by the hips. */
export function ChairSide({ x, seatY }: { x: number; seatY: number }) {
  return (
    <g>
      <ContactShadow cx={x} rx={110} ry={14} />
      <rect x={x - 74} y={seatY - 190} width={30} height={196} rx={14} className="fill-navy-600" />
      <rect x={x - 74} y={seatY - 190} width={30} height={196} rx={14} fill="url(#story-shade)" />
      <rect x={x - 6} y={seatY + 24} width={12} height={FLOOR_Y - seatY - 44} className="fill-navy-600" />
      <path
        d={`M${x - 80} ${FLOOR_Y - 8} L${x} ${FLOOR_Y - 22} L${x + 80} ${FLOOR_Y - 8}`}
        className="stroke-navy-600"
        strokeWidth={8}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      {/* Cushion, compressed under the hips */}
      <path
        d={`M${x - 66} ${seatY + 16} Q${x - 70} ${seatY + 2} ${x - 50} ${seatY + 6} Q${x} ${seatY + 16} ${x + 56} ${seatY + 6} Q${x + 74} ${seatY + 4} ${x + 70} ${seatY + 18} Q${x + 70} ${seatY + 30} ${x + 50} ${seatY + 30} L${x - 50} ${seatY + 30} Q${x - 66} ${seatY + 30} ${x - 66} ${seatY + 16} Z`}
        className="fill-navy-700"
      />
    </g>
  );
}

/** Pendant lamp hanging from the ceiling: warm key light with a cone. */
export function PendantLamp({
  x,
  y,
  id,
  light = 'amber',
}: {
  x: number;
  y: number;
  id?: string;
  light?: GlowColor;
}) {
  return (
    <g id={id}>
      <Glow cx={x} cy={y + 160} rx={420} ry={330} color={light} opacity={0.45} />
      <path
        d={`M${x - 26} ${y + 20} L${x - 220} ${DESK_Y} L${x + 220} ${DESK_Y} L${x + 26} ${y + 20} Z`}
        className="fill-amber"
        fillOpacity={0.04}
      />
      <rect x={x - 1.5} y={0} width={3} height={y} className="fill-navy-600" />
      <path
        d={`M${x - 34} ${y + 24} L${x - 14} ${y} L${x + 14} ${y} L${x + 34} ${y + 24} Z`}
        className="fill-navy-600"
      />
      <ellipse cx={x} cy={y + 24} rx={26} ry={6} className="fill-amber-soft" />
    </g>
  );
}
