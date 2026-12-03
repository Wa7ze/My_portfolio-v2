import { gsap } from '../../lib/gsap';
import { mulberry32 } from '../lib/swervePath';
import { Glow } from './props';

/**
 * Neon city (STORY.md "Color system: monochrome base, neon city" and "Neon signs").
 *
 * WHITE-HOT NEON: every tube is a thin near-white core (`tube-*`: the core in dark, a deeper-tinted
 * outline in light) inside a faint coloured halo (`halo-*`) and a wider, fainter bloom. No SVG
 * filters: the glow is stacked, pre-softened strokes.
 */
export type Neon = 'cyan' | 'pink' | 'violet' | 'lime' | 'amber';

export function NeonStroke({
  d,
  neon,
  width = 3,
  id,
  bloom = 1,
}: {
  d: string;
  neon: Neon;
  width?: number;
  id?: string;
  /** Halo strength multiplier. */
  bloom?: number;
}) {
  const common = { d, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <g id={id}>
      <path
        {...common}
        className={`neon-bloom stroke-halo-${neon}`}
        strokeOpacity={0.1 * bloom}
        strokeWidth={width * 8}
      />
      <path
        {...common}
        className={`neon-halo stroke-halo-${neon}`}
        strokeOpacity={0.28 * bloom}
        strokeWidth={width * 3}
      />
      <path {...common} className={`stroke-tube-${neon}`} strokeWidth={width} />
    </g>
  );
}

/**
 * A straight neon strip from (x1, y) to (x2, y). With `flicker` (a seed) it is one of the few
 * background lights that fail now and then (see neonIdles).
 */
export function NeonStrip({
  x1,
  x2,
  y,
  neon,
  width = 3,
  id,
  flicker,
}: {
  x1: number;
  x2: number;
  y: number;
  neon: Neon;
  width?: number;
  id?: string;
  flicker?: number;
}) {
  return (
    <g data-flicker={flicker}>
      <NeonStroke id={id} d={`M${x1} ${y} L${x2} ${y}`} neon={neon} width={width} />
    </g>
  );
}

/* ------------------------------------------------------------------ signs
 * One clearly visible text sign per scene (STORY.md "Neon signs"), in English in both languages
 * (counter-mirrored in RTL), mounted on the wall with two brackets and a cable. Icons are drawn in a
 * ~120-unit box centred on 0,0 and scaled down next to the text. */
const ICONS = {
  /** A light bulb (S0, the idea). */
  bulb: [
    'M-22 14 C-40 0 -40 -30 -22 -44 C-10 -54 10 -54 22 -44 C40 -30 40 0 22 14 L18 30 L-18 30 Z',
    'M-14 40 L14 40',
    'M-10 50 L10 50',
    'M-8 6 L-2 -12 L4 2 L8 -10',
  ],
  /** A transmitter with signal arcs (S1, received). */
  signal: [
    'M0 50 L0 4',
    'M-18 50 L18 50',
    'M-22 -14 A26 26 0 0 1 22 -14',
    'M-38 -30 A48 48 0 0 1 38 -30',
    'M-54 -46 A70 70 0 0 1 54 -46',
  ],
  /** </> (S2, development). */
  code: ['M-30 -30 L-58 0 L-30 30', 'M30 -30 L58 0 L30 30', 'M12 -44 L-12 44'],
  /** A check mark (S5, delivered). */
  check: ['M-46 2 L-14 34 L48 -32'],
} as const;

export type SignIcon = keyof typeof ICONS;

export interface SignSpec {
  /** Group id; the light itself is `${id}-lit` (power-on), the plate `${id}-plate`. */
  id: string;
  /** Text lines (upper case, English). */
  lines: readonly string[];
  icon?: SignIcon;
  neon: Neon;
  /** Centre of the sign (scene-local). */
  x: number;
  y: number;
  scale?: number;
  /** A studio "ON AIR" light: the text inside a rounded neon box, no icon. */
  box?: boolean;
  /** One letter that flickers now and then: [line, index] + a seed. */
  flicker?: { line: number; index: number; seed: number };
}

const FONT = 34;
const LINE = 40;
/** Advance per character (the text is set with an exact textLength, so the layout is predictable). */
const ADV = 0.64 * FONT;
const ICON_W = 58;
const PAD = 18;

function signLayout(s: SignSpec) {
  const chars = Math.max(...s.lines.map((l) => l.length));
  const textW = chars * ADV;
  const iconW = s.icon && !s.box ? ICON_W + 16 : 0;
  const w = iconW + textW + PAD * 2 + (s.box ? 24 : 0);
  const h = s.lines.length * LINE + PAD * 2 - 6 + (s.box ? 12 : 0);
  return { w, h, textW, iconW, textX: -w / 2 + PAD + iconW + (s.box ? 12 : 0) };
}

/** The tube layers of one text line: bloom, halo, core (or the unlit glass tube with `off`). */
function SignText({
  s,
  line,
  li,
  x,
  y,
  off,
}: {
  s: SignSpec;
  line: string;
  li: number;
  x: number;
  y: number;
  off?: boolean;
}) {
  const f = s.flicker && s.flicker.line === li ? s.flicker.index : -1;
  const chars = (cls?: string) =>
    f < 0
      ? line
      : [
          line.slice(0, f),
          <tspan key="f" className={cls}>
            {line[f]}
          </tspan>,
          line.slice(f + 1),
        ];
  const common = {
    x,
    y,
    fontSize: FONT,
    fontWeight: 700,
    textLength: line.length * ADV,
    lengthAdjust: 'spacing' as const,
    className: 'font-display',
    strokeLinejoin: 'round' as const,
  };
  if (off)
    return (
      <text {...common} className="fill-none stroke-night-600 font-display" strokeWidth={2.4}>
        {line}
      </text>
    );
  const fl = `${s.id}-fl`;
  return (
    <>
      <text
        {...common}
        className={`fill-none font-display stroke-halo-${s.neon}`}
        strokeWidth={14}
        opacity={0.12}
      >
        {chars(fl)}
      </text>
      <text
        {...common}
        className={`fill-none font-display stroke-halo-${s.neon}`}
        strokeWidth={6}
        opacity={0.4}
      >
        {chars(fl)}
      </text>
      <text
        {...common}
        className={`font-display fill-tube-${s.neon} stroke-tube-${s.neon}`}
        strokeWidth={0.8}
      >
        {chars(fl)}
      </text>
    </>
  );
}

/** The icon tube (or its unlit glass with `off`). */
function SignIconTube({ s, cx, cy, off }: { s: SignSpec; cx: number; cy: number; off?: boolean }) {
  if (!s.icon || s.box) return null;
  const k = ICON_W / 120;
  return (
    <g transform={`translate(${cx} ${cy}) scale(${k})`}>
      {ICONS[s.icon].map((d) =>
        off ? (
          <path
            key={d}
            d={d}
            fill="none"
            className="stroke-night-600"
            strokeWidth={2.4 / k}
            strokeLinecap="round"
          />
        ) : (
          <NeonStroke key={d} d={d} neon={s.neon} width={2.6 / k} />
        ),
      )}
    </g>
  );
}

/**
 * A wall-mounted neon text sign: brackets, a dark backplate, the cable down the wall, the unlit glass
 * tubes, and the light (`${id}-lit`: power-on via signPowerOn, starts dark). `data-focal`: the sign
 * is part of the scene's main point and must stay fully visible in the focal area.
 */
export function NeonTextSign(s: SignSpec) {
  const { w, h, textX } = signLayout(s);
  const top = -h / 2;
  const firstBase = top + PAD + FONT * 0.78 + (s.box ? 6 : 0);
  const lines = s.lines.map((line, li) => ({ line, li, y: firstBase + li * LINE }));
  const iconCx = -w / 2 + PAD + ICON_W / 2;
  const tubes = (off: boolean) => (
    <>
      {s.box && (
        <rect
          x={-w / 2 + 10}
          y={top + 8}
          width={w - 20}
          height={h - 16}
          rx={14}
          fill="none"
          className={off ? 'stroke-night-600' : `stroke-tube-${s.neon}`}
          strokeWidth={off ? 2.4 : 2.6}
        />
      )}
      {s.box && !off && (
        <rect
          x={-w / 2 + 10}
          y={top + 8}
          width={w - 20}
          height={h - 16}
          rx={14}
          fill="none"
          className={`stroke-halo-${s.neon}`}
          strokeOpacity={0.35}
          strokeWidth={9}
        />
      )}
      <SignIconTube s={s} cx={iconCx} cy={0} off={off} />
      {lines.map(({ line, li, y }) => (
        <SignText key={li} s={s} line={line} li={li} x={textX} y={y} off={off} />
      ))}
    </>
  );
  return (
    <g id={s.id} data-focal transform={`translate(${s.x} ${s.y}) scale(${s.scale ?? 1})`}>
      <g data-unmirror={0}>
        {/* Cable from the plate's lower corner down the wall. */}
        <path
          d={`M${w / 2 - 22} ${h / 2} C${w / 2 - 22} ${h / 2 + 40} ${w / 2 + 6} ${h / 2 + 50} ${w / 2 + 6} ${h / 2 + 120}`}
          fill="none"
          className="stroke-night-800"
          strokeWidth={3}
          strokeLinecap="round"
        />
        {/* Two wall brackets (stand-offs). */}
        {[-1, 1].map((k) => (
          <g key={k}>
            <rect
              x={k * (w / 2 - 34) - 3}
              y={top - 16}
              width={6}
              height={18}
              rx={2}
              className="fill-night-700"
            />
            <rect
              x={k * (w / 2 - 34) - 9}
              y={top - 20}
              width={18}
              height={6}
              rx={2}
              className="fill-night-800"
            />
          </g>
        ))}
        <rect
          id={`${s.id}-plate`}
          x={-w / 2}
          y={top}
          width={w}
          height={h}
          rx={10}
          className="fill-night-950 stroke-night-700"
          fillOpacity={0.72}
          strokeWidth={1.5}
        />
        {tubes(true)}
        <g
          id={`${s.id}-lit`}
          opacity={0}
          data-flicker={s.flicker?.seed}
          data-flicker-target={s.flicker ? `.${s.id}-fl` : undefined}
        >
          <Glow cx={0} cy={0} rx={w * 0.85} ry={h * 1.6} color={s.neon} opacity={0.32} />
          {tubes(false)}
        </g>
      </g>
    </g>
  );
}

/**
 * Neon power-on (STORY.md: "a quick, realistic neon power-on: one or two blinks, then steady"):
 * two blinks then steady, ENDING at `end`, over `d` timeline units (story time on the master
 * timeline, seconds on the intro).
 */
export function signPowerOn(tl: gsap.core.Timeline, id: string, end: number, d: number): void {
  const lit = `#${id}-lit`;
  const t0 = end - d;
  tl.to(lit, { opacity: 0.85, duration: d * 0.1, ease: 'power1.out' }, t0)
    .to(lit, { opacity: 0.08, duration: d * 0.08, ease: 'none' }, t0 + d * 0.18)
    .to(lit, { opacity: 0.7, duration: d * 0.08, ease: 'none' }, t0 + d * 0.36)
    .to(lit, { opacity: 0.15, duration: d * 0.08, ease: 'none' }, t0 + d * 0.5)
    .to(lit, { opacity: 1, duration: d * 0.3, ease: 'power2.out' }, t0 + d * 0.7);
}

/**
 * Failing-tube flicker (idle, independent of scroll; STORY.md: "irregular and rare", "< 3 flashes per
 * second", off under reduced motion). Every element with `data-flicker` (a seed) gets its own seeded
 * schedule: every 6–15 s a quick double blink (2 dips within ~260 ms) or a brief dim and recover. On a
 * sign only ONE letter flickers (`data-flicker-target`: that letter's tspans); background strips
 * flicker whole. At most 2 flashes in any second.
 */
export function neonIdles(root: ParentNode = document): gsap.core.Animation[] {
  return [...root.querySelectorAll<SVGElement>('[data-flicker]')].flatMap((host) => {
    const seed = Number(host.dataset.flicker);
    if (!Number.isFinite(seed)) return [];
    const sel = host.dataset.flickerTarget;
    const els = sel ? [...host.querySelectorAll<SVGElement>(sel)] : [host];
    if (!els.length) return [];
    // A letter dims through its fill / stroke opacity (tspans have no own opacity); a strip as a whole.
    const dim = (v: number) => (sel ? { fillOpacity: v, strokeOpacity: v } : { opacity: v });
    const rand = mulberry32(seed);
    const tl = gsap.timeline({ repeat: -1, delay: 2 + rand() * 6 });
    for (let i = 0; i < 8; i++) {
      const gap = 6 + rand() * 9;
      if (rand() < 0.55) {
        tl.to(els, { ...dim(0.15), duration: 0.04, ease: 'none' }, `+=${gap}`)
          .to(els, { ...dim(1), duration: 0.06, ease: 'none' })
          .to(els, { ...dim(0.25), duration: 0.04, ease: 'none' }, '+=0.05')
          .to(els, { ...dim(1), duration: 0.07, ease: 'none' });
      } else {
        tl.to(els, { ...dim(0.4), duration: 0.12, ease: 'power1.in' }, `+=${gap}`).to(
          els,
          { ...dim(1), duration: 0.2, ease: 'power1.out' },
          '+=0.08',
        );
      }
    }
    return [tl];
  });
}
