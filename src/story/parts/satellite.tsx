import { gsap } from '../../lib/gsap';
import { Glow } from './props';

/*
 * The satellite (Sections 0 and 1, STORY.md "Props and equipment detail"): a gold-foil body with
 * facets and crinkles, two solar-panel wings with a cell grid on struts, a dish antenna (facing down,
 * toward the server room), a small feed horn + whip antenna, a status light and a tether port
 * underneath where the wire plugs in. It drifts slowly (a small rotation round the port, so the plug
 * end of the wire stays put). Powered up by the shock: the panels glint, the light turns green, the
 * dish glows.
 */

/** Offsets from the satellite's centre. */
export const SAT = {
  /** Underside tether port (the wire's end). */
  port: { x: 0, y: 40 },
  /** Dish focus: where the signal leaves. */
  dish: { x: -44, y: 52 },
  wing: { inner: 38, outer: 118, h: 32 },
} as const;

export const satIds = (id: string) => ({
  drift: `#${id}-drift`,
  light: `#${id}-light`,
  lightOn: `#${id}-light-on`,
  glint: `#${id}-glint`,
  dishGlow: `#${id}-dish-glow`,
  power: `#${id}-power`,
});

function Wing({ side }: { side: 1 | -1 }) {
  const { inner, outer, h } = SAT.wing;
  const x0 = side > 0 ? inner : -outer;
  const w = outer - inner;
  const cols = 6;
  return (
    <g>
      {/* Strut + hinge. */}
      <rect x={side > 0 ? 24 : -inner} y={-2} width={inner - 24} height={4} className="fill-story-metal" />
      <circle cx={(side * (inner + 24)) / 2} cy={0} r={3} className="fill-story-charcoal-hi" />
      {/* Panel: frame, cells, cell grid lines, shadow strip on the lower edge. */}
      <rect x={x0} y={-h / 2} width={w} height={h} rx={2} className="fill-story-metal" />
      <rect x={x0 + 2} y={-h / 2 + 2} width={w - 4} height={h - 4} fill="url(#story-cells)" />
      {Array.from({ length: cols - 1 }, (_, i) => (
        <rect
          key={i}
          x={x0 + 2 + ((w - 4) / cols) * (i + 1) - 0.5}
          y={-h / 2 + 2}
          width={1}
          height={h - 4}
          className="fill-night-950"
          fillOpacity={0.7}
        />
      ))}
      <rect x={x0 + 2} y={-0.5} width={w - 4} height={1} className="fill-night-950" fillOpacity={0.7} />
      {Array.from({ length: cols * 2 }, (_, i) => (
        <rect
          key={i}
          x={x0 + 4 + ((w - 4) / cols) * (i % cols)}
          y={i < cols ? -h / 2 + 4 : 2}
          width={4}
          height={1.2}
          className="fill-ink"
          fillOpacity={0.25}
        />
      ))}
      <rect
        x={x0 + 2}
        y={h / 2 - 5}
        width={w - 4}
        height={3}
        className="fill-story-shadow"
        fillOpacity={0.45}
      />
    </g>
  );
}

export function Satellite({ id, x, y }: { id: string; x: number; y: number }) {
  const ids = satIds(id);
  const { inner, outer, h } = SAT.wing;
  return (
    <g id={id} transform={`translate(${x} ${y})`}>
      <g id={`${id}-drift`}>
        <g id={`${id}-power`} opacity={0}>
          <Glow cx={0} cy={0} rx={190} ry={110} color="cyan" opacity={0.55} />
        </g>
        <Glow cx={0} cy={6} rx={140} ry={70} color="cyan" opacity={0.35} />
        <Wing side={-1} />
        <Wing side={1} />
        {/* Glint sweeping across both panels on power-up (clipped to the cells). */}
        <clipPath id={`${id}-cells`}>
          <rect x={-outer} y={-h / 2} width={outer - inner} height={h} />
          <rect x={inner} y={-h / 2} width={outer - inner} height={h} />
        </clipPath>
        <g clipPath={`url(#${id}-cells)`}>
          <g id={ids.glint.slice(1)} transform="translate(-170 0)">
            <rect x={-22} y={-h} width={44} height={h * 2} fill="url(#story-glint)" transform="skewX(-25)" />
          </g>
        </g>
        {/* Whip antenna + feed horn on top. */}
        <path d="M10 -26 L22 -58" className="stroke-story-metal" strokeWidth={2} strokeLinecap="round" />
        <circle cx={22} cy={-59} r={2.4} className="fill-story-metal" />
        <path d="M-12 -26 L-8 -40 L4 -40 L8 -26 Z" className="fill-story-metal" />
        <rect x={-9} y={-44} width={14} height={5} rx={1.5} className="fill-story-charcoal-hi" />
        {/* Body: gold foil, facets, crinkle lines, shadow side, rim. */}
        <rect x={-26} y={-28} width={52} height={58} rx={5} fill="url(#story-foil)" />
        <path d="M-26 -6 L-8 -28 L4 -28 L-20 4 Z" className="fill-story-foil-hi" fillOpacity={0.45} />
        <path d="M6 30 L26 6 L26 18 L16 30 Z" className="fill-story-foil-deep" fillOpacity={0.7} />
        <rect
          x={16}
          y={-26}
          width={8}
          height={54}
          rx={3}
          className="fill-story-foil-deep"
          fillOpacity={0.55}
        />
        {[
          'M-20 -18 L-10 -12 L-14 -2',
          'M-4 -20 L4 -10 L0 0 L8 8',
          'M-18 10 L-6 14 L-10 24',
          'M6 16 L14 22',
          'M-2 4 L6 2',
        ].map((d) => (
          <path
            key={d}
            d={d}
            className="stroke-story-foil-deep"
            strokeWidth={1}
            fill="none"
            strokeOpacity={0.8}
          />
        ))}
        <rect
          x={-26}
          y={-28}
          width={52}
          height={58}
          rx={5}
          className="stroke-story-foil-hi"
          strokeWidth={1.2}
          fill="none"
          strokeOpacity={0.6}
        />
        {/* Bus band + status light. */}
        <rect x={-26} y={-30} width={52} height={5} rx={2} className="fill-story-metal" />
        <circle id={ids.light.slice(1)} cx={-16} cy={-17} r={3} className="fill-err" />
        <circle id={ids.lightOn.slice(1)} cx={-16} cy={-17} r={3} className="fill-ok" opacity={0} />
        {/* Tether port underneath. */}
        <rect x={-7} y={30} width={14} height={8} rx={2} className="fill-story-charcoal" />
        <rect x={-4} y={36} width={8} height={5} rx={1} className="fill-story-metal" />
        {/* Dish (bottom left, facing down toward the server room) on a short boom. */}
        <path d="M-20 26 L-34 40" className="stroke-story-metal" strokeWidth={3} strokeLinecap="round" />
        <g transform="rotate(35 -36 40)">
          <path d="M-62 36 Q-36 64 -10 36 Z" className="fill-story-case" />
          <path d="M-62 36 Q-36 64 -10 36 Z" fill="url(#story-shade)" />
          <path d="M-62 36 L-10 36" className="stroke-story-case-shade" strokeWidth={2} />
          <path d="M-36 36 L-36 52" className="stroke-story-metal" strokeWidth={2} />
          <circle cx={-36} cy={53} r={3} className="fill-story-charcoal-hi" />
        </g>
        <g id={ids.dishGlow.slice(1)} opacity={0}>
          <Glow cx={SAT.dish.x} cy={SAT.dish.y} rx={46} color="green" />
          <circle cx={SAT.dish.x} cy={SAT.dish.y} r={3.5} className="fill-ok" />
        </g>
      </g>
    </g>
  );
}

/** Slow drift: a small rotation round the tether port (the wire's end stays put). */
export function satelliteIdle(id: string): gsap.core.Animation[] {
  return [
    gsap.fromTo(
      `#${id}-drift`,
      { rotation: -2.2, svgOrigin: `${SAT.port.x} ${SAT.port.y}` },
      { rotation: 2.2, duration: 4.6, ease: 'sine.inOut', repeat: -1, yoyo: true },
    ),
    gsap.to(`#${id}-light`, { opacity: 0.2, duration: 0.6, ease: 'steps(1)', repeat: -1, yoyo: true }),
  ];
}

/** Power-up on the master timeline at `t` (the shock arrives): glint, green light, dish glow. */
export function satellitePowerUp(tl: gsap.core.Timeline, id: string, t: number) {
  const ids = satIds(id);
  tl.to(ids.power, { opacity: 1, duration: 0.003, ease: 'power2.out' }, t);
  tl.to(ids.power, { opacity: 0.35, duration: 0.012, ease: 'power2.in' }, t + 0.003);
  tl.fromTo(
    ids.glint,
    { x: -170 },
    { x: 170, duration: 0.012, ease: 'sine.inOut', immediateRender: false },
    t + 0.001,
  );
  tl.to(ids.lightOn, { opacity: 1, duration: 0.002 }, t + 0.002);
  tl.to(ids.dishGlow, { opacity: 1, duration: 0.008, ease: 'sine.out' }, t + 0.004);
}

/** Reduced motion: already powered. */
export function satellitePowered(tl: gsap.core.Timeline, id: string, t: number) {
  const ids = satIds(id);
  tl.set(ids.lightOn, { opacity: 1 }, t);
  tl.set(ids.dishGlow, { opacity: 1 }, t);
  tl.set(ids.power, { opacity: 0.35 }, t);
}
