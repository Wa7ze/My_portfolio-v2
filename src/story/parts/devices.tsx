import type { ReactNode } from 'react';
import { gsap } from '../../lib/gsap';
import type { Pt } from '../world';
import { DESK_Y } from '../world';
import { ContactShadow, Glow, type GlowColor } from './props';

/*
 * Desk equipment (STORY.md "Props and equipment detail"), in the bodies' cel-shaded flat style:
 * a base, a dark shadow strip, a highlight edge and contact shadows. Tokens only.
 * All coordinates are scene-local (1920×1080).
 */

/* ------------------------------------------------------------------ monitor */

const BEZEL = 7;
const CHIN = 9;

/** Screen size (content box) of a monitor of outer size w × h. */
export const screenSize = (w: number, h: number) => ({ w: w - BEZEL * 2, h: h - BEZEL - CHIN });

/**
 * A real monitor: slim bezel with a chin and a power LED, a neck + oval base, a cable from the back,
 * a diagonal glare, and the screen's light spilling onto the wall, the desk and the character.
 * `children` draw in screen coordinates (0..screenSize), clipped. `angled` turns it a little toward
 * the viewer's side (a slight perspective: the far edge is narrower).
 */
export function Monitor({
  id,
  cx,
  top,
  w,
  h,
  children,
  light = 'cyan',
  angled = false,
  glow = 0.35,
}: {
  id?: string;
  cx: number;
  top: number;
  w: number;
  h: number;
  children?: ReactNode;
  light?: GlowColor;
  angled?: boolean;
  /** Strength of the screen light on the wall / desk. */
  glow?: number;
}) {
  const x0 = cx - w / 2;
  const s = screenSize(w, h);
  const bottom = top + h;
  const persp = angled ? `matrix(0.93 -0.05 0 1 ${cx * 0.07} ${cx * 0.05})` : undefined;
  return (
    <g id={id}>
      {/* Screen light: on the wall behind, and a lit strip on the desk top. */}
      <g id={id ? `${id}-light` : undefined} opacity={glow / 0.65}>
        <Glow cx={cx} cy={top + h / 2} rx={w * 0.95} ry={h * 1.1} color={light} opacity={0.65} />
        <Glow cx={cx - w * 0.1} cy={DESK_Y + 2} rx={w * 0.75} ry={14} color={light} opacity={0.8} />
      </g>
      {/* Cable out of the back, down behind the desk. */}
      <path
        d={`M${cx + 6} ${bottom - 20} C${cx + 30} ${bottom + 4} ${cx + 22} ${DESK_Y - 20} ${cx + 40} ${DESK_Y - 2}`}
        className="stroke-story-black"
        strokeWidth={4}
        fill="none"
        strokeLinecap="round"
      />
      {/* Stand: neck + oval base. */}
      <path
        data-device
        d={`M${cx - 9} ${bottom - 4} L${cx + 9} ${bottom - 4} L${cx + 12} ${DESK_Y - 6} L${cx - 12} ${DESK_Y - 6} Z`}
        className="fill-story-charcoal"
      />
      <path
        d={`M${cx + 3} ${bottom - 4} L${cx + 9} ${bottom - 4} L${cx + 12} ${DESK_Y - 6} L${cx + 5} ${DESK_Y - 6} Z`}
        className="fill-story-shadow"
        fillOpacity={0.5}
      />
      <ContactShadow cx={cx} cy={DESK_Y} rx={w * 0.28} ry={5} />
      <ellipse data-device cx={cx} cy={DESK_Y - 4} rx={w * 0.22} ry={5} className="fill-story-charcoal" />
      <ellipse cx={cx} cy={DESK_Y - 5.5} rx={w * 0.2} ry={3} className="fill-story-charcoal-hi" />
      <g transform={persp}>
        {/* Frame: body, shadow strip, rim highlight, chin, power LED. */}
        <rect data-device x={x0} y={top} width={w} height={h} rx={7} className="fill-story-black" />
        {/* Neon edge (STORY.md "Neon city": monitor edges): halo + white-hot core. */}
        <rect
          x={x0}
          y={top}
          width={w}
          height={h}
          rx={7}
          fill="none"
          className="stroke-halo-cyan"
          strokeOpacity={0.22}
          strokeWidth={5}
        />
        <rect x={x0 + w - 6} y={top + 3} width={4} height={h - 6} rx={2} className="fill-story-shadow" />
        <rect
          x={x0 + 0.75}
          y={top + 0.75}
          width={w - 1.5}
          height={h - 1.5}
          rx={6.5}
          className="stroke-tube-cyan"
          strokeOpacity={0.7}
          strokeWidth={1.2}
          fill="none"
        />
        <rect
          x={x0 + w * 0.4}
          y={bottom - CHIN + 3}
          width={w * 0.2}
          height={2}
          rx={1}
          className="fill-story-charcoal-hi"
        />
        <circle
          id={id ? `${id}-led` : undefined}
          cx={x0 + w - 12}
          cy={bottom - CHIN / 2 - 0.5}
          r={1.8}
          className="fill-cyan"
        />
        <svg
          id={id ? `${id}-screen` : undefined}
          x={x0 + BEZEL}
          y={top + BEZEL}
          width={s.w}
          height={s.h}
          viewBox={`0 0 ${s.w} ${s.h}`}
        >
          <rect width={s.w} height={s.h} rx={2} fill="url(#story-screen)" />
          {children}
          {/* Glare: a soft diagonal band. */}
          <path
            d={`M${s.w * 0.52} 0 L${s.w * 0.7} 0 L${s.w * 0.36} ${s.h} L${s.w * 0.18} ${s.h} Z`}
            className="fill-ink"
            fillOpacity={0.045}
          />
          <path
            d={`M${s.w * 0.74} 0 L${s.w * 0.78} 0 L${s.w * 0.44} ${s.h} L${s.w * 0.4} ${s.h} Z`}
            className="fill-ink"
            fillOpacity={0.035}
          />
        </svg>
      </g>
    </g>
  );
}

/* ------------------------------------------------------------------ PC tower */

/** A fan seen face-on: frame, hub and 7 swept blades (the blade group spins on an idle loop). */
function Fan({
  id,
  cx,
  cy,
  r,
  rgb = true,
}: {
  id?: string;
  cx: number;
  cy: number;
  r: number;
  rgb?: boolean;
}) {
  return (
    <g>
      <rect
        x={cx - r - 2}
        y={cy - r - 2}
        width={2 * r + 4}
        height={2 * r + 4}
        rx={3}
        className="fill-story-pcb"
      />
      {rgb && (
        <circle cx={cx} cy={cy} r={r} className="stroke-story-rgb-violet" strokeWidth={1.6} fill="none" />
      )}
      <circle cx={cx} cy={cy} r={r - 1} className="fill-night-950" />
      <g id={id}>
        {Array.from({ length: 7 }, (_, i) => (
          <path
            key={i}
            transform={`rotate(${(360 / 7) * i} ${cx} ${cy})`}
            d={`M${cx} ${cy - r * 0.28} C${cx + r * 0.5} ${cy - r * 0.5} ${cx + r * 0.45} ${cy - r * 0.9} ${cx + r * 0.1} ${cy - r * 0.92} C${cx + r * 0.2} ${cy - r * 0.6} ${cx + r * 0.1} ${cy - r * 0.4} ${cx} ${cy - r * 0.28} Z`}
            className="fill-story-charcoal-hi"
          />
        ))}
      </g>
      <circle cx={cx} cy={cy} r={r * 0.28} className="fill-story-charcoal" />
      <circle cx={cx} cy={cy} r={r * 0.12} className="fill-story-metal" />
    </g>
  );
}

/**
 * The big white tower case on the desk (Sections 2–4), side view with a tempered-glass panel:
 * motherboard (VRM heatsinks, slots), CPU tower cooler + fan, 4 RAM sticks with RGB tops, a GPU with
 * 2 fans, 2 front + 1 rear case fans, a PSU shroud, braided cables. Fans spin, the RGB glow cycles
 * (opacity cross-fade of three tinted layers). Ids: `${id}-fan-*`, `${id}-rgb-{0,1,2}`, `${id}-led`.
 */
export function PcTower({ id, x, w = 92, h = 200 }: { id: string; x: number; w?: number; h?: number }) {
  const top = DESK_Y - h;
  // Glass window (the inside), inset in the white shell.
  const gx = x + 7;
  const gy = top + 9;
  const gw = w - 24;
  const gh = h - 22;
  const fanR = 9;
  return (
    <g id={id}>
      <ContactShadow cx={x + w / 2} cy={DESK_Y} rx={w * 0.75} ry={8} />
      <Glow cx={x + w / 2} cy={top + h / 2} rx={w * 1.4} ry={h * 0.7} color="white" opacity={0.18} />
      {/* RGB spill around the case (cycles). */}
      {(['violet', 'cyan', 'pink'] as const).map((c, i) => (
        <ellipse
          key={c}
          id={`${id}-rgb-${i}`}
          cx={x + w / 2}
          cy={top + h / 2}
          rx={w * 0.95}
          ry={h * 0.62}
          fill={`url(#story-glow-${c})`}
          opacity={i === 0 ? 0.35 : 0}
        />
      ))}
      {/* Feet + shell (white, cel shaded: a shadow strip on the back edge, a highlight on the front). */}
      <rect x={x + 6} y={DESK_Y - 4} width={14} height={4} rx={2} className="fill-story-charcoal" />
      <rect x={x + w - 20} y={DESK_Y - 4} width={14} height={4} rx={2} className="fill-story-charcoal" />
      <rect data-device x={x} y={top} width={w} height={h - 3} rx={7} fill="url(#story-case)" />
      <rect x={x + w - 10} y={top + 4} width={7} height={h - 11} rx={3} className="fill-story-case-shade" />
      <rect x={x + 1.5} y={top + 2} width={2} height={h - 8} rx={1} className="fill-ink" fillOpacity={0.9} />
      {/* Top vents + front intake mesh (on the front edge strip). */}
      {Array.from({ length: 6 }, (_, i) => (
        <rect
          key={i}
          x={x + 14 + i * 10}
          y={top + 3}
          width={6}
          height={2}
          rx={1}
          className="fill-story-case-shade"
        />
      ))}
      {Array.from({ length: 14 }, (_, i) => (
        <circle key={i} cx={x + w - 6.5} cy={top + 22 + i * 11} r={1.2} className="fill-story-metal" />
      ))}
      <circle id={`${id}-led`} cx={x + w - 6.5} cy={top + 10} r={2.2} className="fill-cyan" />
      {/* Inside, through the glass. */}
      <svg x={gx} y={gy} width={gw} height={gh} viewBox={`0 0 ${gw} ${gh}`}>
        <rect width={gw} height={gh} className="fill-night-950" />
        <rect width={gw} height={gh} className="fill-story-rgb-violet" fillOpacity={0.08} />
        {/* Motherboard: PCB, VRM heatsinks, PCIe slots. */}
        <rect x={4} y={4} width={gw - 20} height={gh * 0.6} rx={2} className="fill-story-pcb" />
        <rect x={6} y={6} width={22} height={7} rx={1.5} className="fill-story-charcoal-hi" />
        <rect x={6} y={15} width={6} height={22} rx={1.5} className="fill-story-charcoal-hi" />
        {[0, 1].map((i) => (
          <rect
            key={i}
            x={6}
            y={gh * 0.44 + i * 9}
            width={gw - 30}
            height={2.5}
            rx={1}
            className="fill-story-charcoal"
          />
        ))}
        {/* CPU tower cooler: fin stack + fan. */}
        <rect x={18} y={16} width={20} height={28} rx={1.5} className="fill-story-metal" />
        {Array.from({ length: 6 }, (_, i) => (
          <rect key={i} x={18} y={18 + i * 4.4} width={20} height={1.2} className="fill-story-charcoal-hi" />
        ))}
        <Fan id={`${id}-fan-cpu`} cx={13} cy={30} r={7} rgb={false} />
        {/* RAM: 4 sticks with RGB tops. */}
        {[0, 1, 2, 3].map((i) => (
          <g key={i}>
            <rect x={42 + i * 3.4} y={14} width={2.4} height={26} className="fill-story-charcoal-hi" />
            <rect x={42 + i * 3.4} y={12} width={2.4} height={3} fill="url(#story-prod-accent)" />
          </g>
        ))}
        {/* GPU: shroud, 2 fans, backplate edge, RGB strip. */}
        <rect x={4} y={gh * 0.5} width={gw - 14} height={20} rx={3} className="fill-story-charcoal" />
        <rect x={4} y={gh * 0.5} width={gw - 14} height={2.5} rx={1} fill="url(#story-prod-accent)" />
        <Fan id={`${id}-fan-g0`} cx={17} cy={gh * 0.5 + 11.5} r={7} rgb={false} />
        <Fan id={`${id}-fan-g1`} cx={36} cy={gh * 0.5 + 11.5} r={7} rgb={false} />
        {/* Braided cables: 24-pin to the board, PCIe power to the GPU, through grommets. */}
        <rect x={gw - 15} y={16} width={3} height={22} rx={1.5} className="fill-story-charcoal" />
        <path
          d={`M${gw - 13.5} ${gh * 0.72} C${gw - 13.5} ${gh * 0.6} ${gw - 6} ${gh * 0.45} ${gw - 16} ${gh * 0.3}`}
          className="stroke-story-charcoal-hi"
          strokeWidth={4}
          fill="none"
          strokeDasharray="1.5 1"
        />
        <path
          d={`M${gw - 20} ${gh * 0.72} C${gw - 22} ${gh * 0.66} ${gw - 26} ${gh * 0.62} ${gw - 28} ${gh * 0.5 + 2}`}
          className="stroke-story-charcoal-hi"
          strokeWidth={3}
          fill="none"
          strokeDasharray="1.5 1"
        />
        {/* PSU shroud with a lit logo bar. */}
        <rect x={0} y={gh * 0.74} width={gw} height={gh * 0.26} className="fill-story-case" />
        <rect x={0} y={gh * 0.74} width={gw} height={2} className="fill-story-case-shade" />
        <rect
          x={8}
          y={gh * 0.74 + 12}
          width={22}
          height={2.5}
          rx={1.2}
          className="fill-cyan"
          fillOpacity={0.7}
        />
        {Array.from({ length: 5 }, (_, i) => (
          <rect
            key={i}
            x={gw - 26 + i * 4}
            y={gh * 0.86}
            width={2}
            height={10}
            rx={1}
            className="fill-story-case-shade"
          />
        ))}
        {/* Front fans (on the front edge, seen through the glass) + rear fan. */}
        <Fan id={`${id}-fan-f0`} cx={gw - fanR - 2} cy={gh * 0.33 + 6} r={fanR} />
        <Fan id={`${id}-fan-f1`} cx={gw - fanR - 2} cy={gh * 0.33 + 28} r={fanR} />
        <Fan id={`${id}-fan-r`} cx={fanR + 4} cy={fanR + 2} r={fanR - 2} />
        {/* RGB light inside (cycles with the outer spill). */}
        <rect
          id={`${id}-rgb-in`}
          width={gw}
          height={gh * 0.74}
          fill="url(#story-prod-accent)"
          fillOpacity={0.12}
        />
      </svg>
      {/* Tempered glass: frame, reflection streaks. */}
      <rect x={gx} y={gy} width={gw} height={gh} rx={2} fill="url(#story-glass)" />
      <rect
        x={gx}
        y={gy}
        width={gw}
        height={gh}
        rx={2}
        className="stroke-story-case-shade"
        strokeWidth={1.5}
        fill="none"
      />
      {[0, 1, 2, 3].map((i) => (
        <circle
          key={i}
          cx={gx + (i % 2 ? gw - 3 : 3)}
          cy={gy + (i < 2 ? 3 : gh - 3)}
          r={1.3}
          className="fill-story-metal"
        />
      ))}
    </g>
  );
}

/** Idle loops for a PC tower: spinning fans + a slow RGB cycle (transforms and opacity only). */
/**
 * A fan's centre (its own static art, the same at every viewport): measured once while it is
 * rendered and cached, so a story rebuild never needs scenes outside the render window un-hidden.
 */
const fanCentres = new Map<string, { x: number; y: number }>();
function fanCentre(el: Element): { x: number; y: number } {
  const cached = fanCentres.get(el.id);
  if (cached) return cached;
  const b = (el as unknown as SVGGraphicsElement).getBBox();
  const c = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  if (b.width || b.height) fanCentres.set(el.id, c);
  return c;
}

export function pcIdle(id: string): gsap.core.Animation[] {
  const anims: gsap.core.Animation[] = [];
  const fans: [string, number][] = [
    ['cpu', 0.5],
    ['g0', 0.7],
    ['g1', 0.65],
    ['f0', 0.9],
    ['f1', 0.85],
    ['r', 0.8],
  ];
  for (const [f, d] of fans) {
    const el = document.getElementById(`${id}-fan-${f}`);
    if (!el) continue;
    const c = fanCentre(el);
    anims.push(
      gsap.to(el, {
        rotation: 360,
        svgOrigin: `${c.x} ${c.y}`,
        duration: d,
        ease: 'none',
        repeat: -1,
      }),
    );
  }
  const rgb = [0, 1, 2].map((i) => `#${id}-rgb-${i}`);
  const cycle = gsap.timeline({ repeat: -1 });
  rgb.forEach((r, i) => {
    const next = rgb[(i + 1) % rgb.length] ?? r;
    cycle.to(r, { opacity: 0, duration: 2.2, ease: 'sine.inOut' }, i * 2.2);
    cycle.to(next, { opacity: 0.35, duration: 2.2, ease: 'sine.inOut' }, i * 2.2);
  });
  anims.push(cycle);
  anims.push(
    gsap.to(`#${id}-rgb-in`, { opacity: 0.45, duration: 1.8, ease: 'sine.inOut', repeat: -1, yoyo: true }),
  );
  return anims;
}

/* ------------------------------------------------------------------ keyboard + mouse */

const KB = { w: 176, depth: 22, rows: 4, cols: 15 } as const;

/**
 * A mechanical gaming keyboard in a slight top-down view: a tilted frame, 4 rows of individual
 * keycaps (body + a lighter top) and per-key RGB: a rainbow under the caps showing in the gaps and on
 * the cap edges, slid sideways on a slow idle loop (`${id}-rgb`), so a rainbow wave runs across.
 */
export function GamingKeyboard({
  id,
  cx,
  y = DESK_Y,
  rgb = true,
}: {
  id: string;
  cx: number;
  y?: number;
  /** Per-key RGB (off for the client's plain office keyboard). */
  rgb?: boolean;
}) {
  const x0 = cx - KB.w / 2;
  const top = y - KB.depth - 6;
  // Rows recede (narrower, shifted) to give the top-down tilt.
  const row = (r: number) => {
    const t = r / KB.rows;
    const inset = (1 - t) * 8;
    return { x: x0 + 6 + inset, y: top + 3 + r * 5.2, w: KB.w - 12 - inset * 2 };
  };
  const plate = `M${x0 + 10} ${top} L${x0 + KB.w - 10} ${top} L${x0 + KB.w} ${y - 6} L${x0} ${y - 6} Z`;
  const keys: { x: number; y: number; w: number }[] = [];
  for (let r = 0; r < KB.rows; r++) {
    const R = row(r);
    const n = KB.cols - (r === KB.rows - 1 ? 6 : 0);
    const gap = 1.3;
    const kw = (R.w - gap * (n - 1)) / n;
    for (let c = 0; c < n; c++) {
      // Last row: a long space bar in the middle.
      const wide = r === KB.rows - 1 && c === Math.floor(n / 2);
      keys.push({ x: R.x + c * (kw + gap), y: R.y, w: wide ? kw * 2 + gap : kw });
      if (wide) c++;
    }
  }
  return (
    <g id={id}>
      <ContactShadow cx={cx} cy={y} rx={KB.w * 0.58} ry={6} />
      {/* Case: top plate, front edge (darker), rim highlight. */}
      <path d={plate} className="fill-story-black" />
      <rect x={x0} y={y - 7} width={KB.w} height={7} rx={2.5} className="fill-story-charcoal" />
      <rect x={x0 + 2} y={y - 2} width={KB.w - 4} height={2} rx={1} className="fill-story-shadow" />
      <clipPath id={`${id}-clip`}>
        <path d={plate} />
      </clipPath>
      <g clipPath={`url(#${id}-clip)`} opacity={rgb ? 1 : 0}>
        <g id={`${id}-rgb`}>
          <rect
            x={x0}
            y={top}
            width={KB.w * 2}
            height={KB.depth + 6}
            fill="url(#story-rainbow)"
            opacity={0.85}
          />
        </g>
      </g>
      {/* Keycaps. */}
      {keys.map((k, i) => (
        <g key={i}>
          <rect x={k.x} y={k.y} width={k.w} height={4.6} rx={1} className="fill-story-black" />
          <rect
            x={k.x + 0.6}
            y={k.y + 0.4}
            width={k.w - 1.2}
            height={2.8}
            rx={0.8}
            className="fill-story-charcoal-hi"
          />
        </g>
      ))}
      {/* Legends lit by the RGB (a faint rainbow on the caps, slid with the wave). */}
      <g clipPath={`url(#${id}-clip)`} opacity={rgb ? 0.3 : 0}>
        <g id={`${id}-rgb2`}>
          <rect x={x0} y={top} width={KB.w * 2} height={KB.depth + 6} fill="url(#story-rainbow)" />
        </g>
      </g>
      <rect x={x0 + 1} y={y - 7} width={KB.w - 2} height={1} className="fill-ink" fillOpacity={0.15} />
    </g>
  );
}

/** A gaming mouse on a mouse pad, with an RGB strip and a cable. */
export function GamingMouse({ id, cx, y = DESK_Y }: { id: string; cx: number; y?: number }) {
  return (
    <g id={id}>
      <path
        d={`M${cx - 34} ${y - 1} L${cx + 34} ${y - 1} L${cx + 30} ${y - 7} L${cx - 30} ${y - 7} Z`}
        className="fill-night-950"
      />
      <path
        d={`M${cx - 34} ${y - 1} L${cx + 34} ${y - 1}`}
        className="stroke-violet"
        strokeOpacity={0.6}
        strokeWidth={1.2}
      />
      <path
        d={`M${cx - 4} ${y - 18} C${cx - 18} ${y - 30} ${cx - 50} ${y - 24} ${cx - 60} ${y - 34}`}
        className="stroke-story-black"
        strokeWidth={2}
        fill="none"
      />
      <path
        d={`M${cx - 12} ${y - 7} C${cx - 13} ${y - 18} ${cx - 2} ${y - 22} ${cx + 8} ${y - 18} C${cx + 15} ${y - 15} ${cx + 15} ${y - 9} ${cx + 13} ${y - 7} Z`}
        className="fill-story-black"
      />
      <path
        d={`M${cx - 11} ${y - 8} C${cx - 10} ${y - 15} ${cx - 3} ${y - 18} ${cx + 4} ${y - 17}`}
        className="stroke-story-charcoal-hi"
        strokeWidth={1.4}
        fill="none"
      />
      <path
        id={`${id}-rgb`}
        d={`M${cx - 10} ${y - 8.5} L${cx + 12} ${y - 8.5}`}
        stroke="url(#story-prod-accent)"
        strokeWidth={1.6}
      />
      <circle cx={cx + 2} cy={y - 17.5} r={1.4} className="fill-story-ship" />
    </g>
  );
}

/** Idle: the keyboard's rainbow wave slides by one cycle (KB.w) forever. */
export function keyboardIdle(id: string): gsap.core.Animation[] {
  return [
    gsap.fromTo([`#${id}-rgb`, `#${id}-rgb2`], { x: -KB.w }, { x: 0, duration: 4, ease: 'none', repeat: -1 }),
  ];
}

/* ------------------------------------------------------------------ desk microphone (S3) */

/**
 * A desk microphone on a small boom arm clamped to the desk edge: riser, spring, knob, a boom
 * reaching up toward the developer's mouth, a cylinder mic in a shock mount and a round mesh pop
 * filter (seen at an angle) between the mic and the mouth.
 */
export function DeskMic({ id, clampX, mouth }: { id: string; clampX: number; mouth: Pt }) {
  const elbow = { x: clampX + 10, y: mouth.y + 64 };
  const mic = { x: mouth.x + 44, y: mouth.y + 14 };
  const pop = { x: mouth.x + 22, y: mouth.y + 6 };
  const ang = (Math.atan2(mouth.y - mic.y, mouth.x - mic.x) * 180) / Math.PI;
  return (
    <g id={id}>
      {/* Clamp on the desk edge. */}
      <rect x={clampX - 8} y={DESK_Y - 6} width={16} height={30} rx={3} className="fill-story-charcoal" />
      <rect x={clampX - 3} y={DESK_Y + 24} width={6} height={8} rx={2} className="fill-story-metal" />
      {/* Riser + boom (two bars each, with a spring along the boom). */}
      {[
        [{ x: clampX, y: DESK_Y - 6 }, elbow],
        [elbow, mic],
      ].map(([a, b], i) => (
        <g key={i}>
          <path
            d={`M${a?.x} ${a?.y} L${b?.x} ${b?.y}`}
            className="stroke-story-black"
            strokeWidth={5}
            strokeLinecap="round"
          />
          <path
            d={`M${a?.x} ${a?.y} L${b?.x} ${b?.y}`}
            className="stroke-story-charcoal-hi"
            strokeWidth={1.4}
            strokeLinecap="round"
          />
        </g>
      ))}
      <path
        d={`M${clampX + 2} ${DESK_Y - 30} L${elbow.x + 2} ${elbow.y + 16}`}
        className="stroke-story-metal"
        strokeWidth={3}
        strokeDasharray="1.2 1.2"
      />
      <circle cx={elbow.x} cy={elbow.y} r={4.5} className="fill-story-charcoal" />
      <circle cx={elbow.x} cy={elbow.y} r={2} className="fill-story-metal" />
      {/* Pop filter: a gooseneck from the boom, a ring with mesh, seen at an angle. */}
      <path
        d={`M${mic.x + 10} ${mic.y + 12} C${mic.x - 4} ${mic.y + 30} ${pop.x} ${pop.y + 26} ${pop.x} ${pop.y + 13}`}
        className="stroke-story-charcoal"
        strokeWidth={2}
        fill="none"
      />
      {/* Mic in its shock mount, pointing at the mouth. */}
      <g transform={`rotate(${ang} ${mic.x} ${mic.y})`}>
        <rect
          x={mic.x - 4}
          y={mic.y - 11}
          width={16}
          height={22}
          rx={3}
          className="stroke-story-charcoal-hi"
          strokeWidth={1.5}
          fill="none"
        />
        <rect x={mic.x - 16} y={mic.y - 7} width={36} height={14} rx={7} className="fill-story-black" />
        <rect
          x={mic.x - 16}
          y={mic.y + 2}
          width={36}
          height={5}
          rx={2.5}
          className="fill-story-shadow"
          fillOpacity={0.6}
        />
        <rect x={mic.x - 16} y={mic.y - 7} width={13} height={14} rx={6} className="fill-story-charcoal-hi" />
        {Array.from({ length: 4 }, (_, i) => (
          <rect
            key={i}
            x={mic.x - 14 + i * 2.6}
            y={mic.y - 5}
            width={1}
            height={10}
            className="fill-story-black"
            fillOpacity={0.6}
          />
        ))}
        <circle cx={mic.x + 8} cy={mic.y - 3} r={1.3} className="fill-violet" />
      </g>
      <ellipse cx={pop.x} cy={pop.y} rx={5} ry={13} className="fill-story-charcoal" fillOpacity={0.35} />
      <ellipse
        cx={pop.x}
        cy={pop.y}
        rx={5}
        ry={13}
        className="stroke-story-black"
        strokeWidth={2}
        fill="none"
      />
      <path
        d={`M${pop.x - 3} ${pop.y - 9} L${pop.x + 3} ${pop.y + 9} M${pop.x + 3} ${pop.y - 9} L${pop.x - 3} ${pop.y + 9}`}
        className="stroke-story-charcoal-hi"
        strokeWidth={0.6}
        strokeOpacity={0.5}
      />
    </g>
  );
}
