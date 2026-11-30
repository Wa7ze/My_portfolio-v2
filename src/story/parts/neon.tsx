import { gsap } from '../../lib/gsap';
import { mulberry32 } from '../lib/swervePath';
import { Glow } from './props';

/**
 * Neon city (STORY.md "Color system: monochrome base, neon city").
 *
 * WHITE-HOT NEON: every tube is a thin near-white core (`tube-*`: the core in dark, a deeper-tinted
 * outline in light) inside a faint coloured halo (`halo-*`) and a wider, fainter bloom. No SVG
 * filters: the glow is three stacked, pre-softened strokes.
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
        className={`stroke-halo-${neon}`}
        strokeOpacity={0.1 * bloom}
        strokeWidth={width * 8}
      />
      <path
        {...common}
        className={`stroke-halo-${neon}`}
        strokeOpacity={0.28 * bloom}
        strokeWidth={width * 3}
      />
      <path {...common} className={`stroke-tube-${neon}`} strokeWidth={width} />
    </g>
  );
}

/** A straight neon strip from (x1, y) to (x2, y). */
export function NeonStrip({
  x1,
  x2,
  y,
  neon,
  width = 3,
  id,
}: {
  x1: number;
  x2: number;
  y: number;
  neon: Neon;
  width?: number;
  id?: string;
}) {
  return <NeonStroke id={id} d={`M${x1} ${y} L${x2} ${y}`} neon={neon} width={width} />;
}

/* ------------------------------------------------------------------ signs
 * Symbol-only wall signs (no words, so nothing needs mirroring in RTL). Drawn in a ~120-unit box
 * centred on 0,0, then placed and scaled by <NeonSign>. */
const SIGNS = {
  /** S0, the idea: curly braces. */
  braces: [
    'M-22 -46 C-40 -46 -36 -20 -38 -8 C-40 0 -48 0 -52 0 C-48 0 -40 0 -38 8 C-36 20 -40 46 -22 46',
    'M22 -46 C40 -46 36 -20 38 -8 C40 0 48 0 52 0 C48 0 40 0 38 8 C36 20 40 46 22 46',
  ],
  /** S1, received: a transmitter with signal arcs. */
  signal: [
    'M0 50 L0 4',
    'M-18 50 L18 50',
    'M-22 -14 A26 26 0 0 1 22 -14',
    'M-38 -30 A48 48 0 0 1 38 -30',
    'M-54 -46 A70 70 0 0 1 54 -46',
  ],
  /** S2, development: </>. */
  code: ['M-30 -30 L-58 0 L-30 30', 'M30 -30 L58 0 L30 30', 'M12 -44 L-12 44'],
  /** S3, the update: a speech bubble with three dots. */
  bubble: [
    'M-50 -30 Q-50 -44 -36 -44 L36 -44 Q50 -44 50 -30 L50 12 Q50 26 36 26 L-8 26 L-30 46 L-26 26 L-36 26 Q-50 26 -50 12 Z',
    'M-20 -9 L-19.5 -9',
    'M0 -9 L0.5 -9',
    'M20 -9 L20.5 -9',
  ],
  /** S4, ship it: a lightning bolt. */
  bolt: ['M10 -50 L-26 6 L-2 6 L-14 50 L28 -10 L4 -10 L18 -50 Z'],
  /** S5, delivered: a heart with a check inside. */
  heart: [
    'M0 44 C-30 22 -54 4 -54 -18 C-54 -38 -38 -48 -24 -48 C-12 -48 -4 -40 0 -32 C4 -40 12 -48 24 -48 C38 -48 54 -38 54 -18 C54 4 30 22 0 44 Z',
    'M-18 -10 L-4 4 L20 -20',
  ],
} as const;

export type SignShape = keyof typeof SIGNS;

/**
 * A neon sign on a wall: the tube (core + halo + bloom) and the light it spills onto the wall.
 * `id` names the group that flickers (see neonFlicker).
 */
export function NeonSign({
  id,
  shape,
  neon,
  x,
  y,
  scale = 1,
}: {
  id: string;
  shape: SignShape;
  neon: Neon;
  x: number;
  y: number;
  scale?: number;
}) {
  return (
    <g id={id} transform={`translate(${x} ${y}) scale(${scale})`}>
      <Glow cx={0} cy={0} rx={150} ry={120} color={neon} opacity={0.35} />
      {SIGNS[shape].map((d) => (
        <NeonStroke key={d} d={d} neon={neon} width={3.2 / scale} />
      ))}
    </g>
  );
}

/**
 * Failing-tube flicker (idle, independent of scroll): rare and irregular, on its own seeded schedule
 * per light. Events every 5–14 s: a quick double blink (2 dips within ~260 ms) or a brief dim and
 * recover. At most 2 flashes in any second (< 3 per second, photosensitivity-safe). Only small
 * background signs flicker; never text, panels or large areas. Not created under reduced motion
 * (scene idles are skipped there).
 */
export function neonFlicker(id: string, seed: number): gsap.core.Animation[] {
  const el = document.getElementById(id);
  if (!el) return [];
  const rand = mulberry32(seed);
  const tl = gsap.timeline({ repeat: -1, delay: 1 + rand() * 6 });
  for (let i = 0; i < 8; i++) {
    const gap = 5 + rand() * 9;
    if (rand() < 0.55) {
      // Double blink.
      tl.to(el, { opacity: 0.22, duration: 0.04, ease: 'none' }, `+=${gap}`)
        .to(el, { opacity: 1, duration: 0.06, ease: 'none' })
        .to(el, { opacity: 0.3, duration: 0.04, ease: 'none' }, '+=0.05')
        .to(el, { opacity: 1, duration: 0.07, ease: 'none' });
    } else {
      // Dim and recover.
      tl.to(el, { opacity: 0.45, duration: 0.12, ease: 'power1.in' }, `+=${gap}`).to(
        el,
        { opacity: 1, duration: 0.2, ease: 'power1.out' },
        '+=0.08',
      );
    }
  }
  return [tl];
}
