import { HEAD_H, HEAD_W } from '../world';

/**
 * Pak, the mascot: an SVG port of legacy `lib/scene/pak/pak_painter.dart` (head only, as used by
 * the story; the WIP `pak_head_painter.dart` added glasses and the "!" pop on top of the same shape).
 *
 * Same look as the legacy painter: a rounded "packet" (w × 0.78w, radius 0.2w) with a dark navy fill,
 * a 2px accent outline, a header cap at 35% accent, two soft-white eyes with navy pupils looking in
 * the facing direction, and a soft accent glow (a pre-blurred radial gradient, no live filter).
 *
 * Drawn around (0, 0). Every effect is a transform or opacity on its own group, addressed by id
 * (`pakIds(id)`):
 *   root (positioned ON the guide line by the timeline) > speed (velocity stretch, ticker-driven)
 *   > squash (landing / hop, origin bottom-centre) > tilt (nod, exhale dip)
 *     glow, shell, cap, eyes > blink > pupils, happy "^^", relieved "‿‿", smile, talk mouth,
 *     "o" mouth (surprised), brows (focused / determined), glasses, headset (S3 meeting gear)
 *   exclaim ("!" pop; outside the tilt so it stays upright)
 */
export const PAK = {
  w: HEAD_W,
  h: HEAD_H,
  eyeY: -HEAD_H * 0.05,
  eyeDx: HEAD_W * 0.16,
  eyeR: HEAD_W * 0.07,
  /** svgOrigin strings for GSAP (local coordinates of each group). */
  origin: {
    bottom: `0 ${HEAD_H / 2}`,
    centre: '0 0',
    eyes: `0 ${-HEAD_H * 0.05}`,
    exclaim: `58 ${-HEAD_H / 2 - 6}`,
    mouth: '0 20',
  },
  /** Mouth-o origin. */
  mouthO: '0 21',
} as const;

export function pakIds(id: string) {
  return {
    root: `#${id}`,
    squash: `#${id}-squash`,
    tilt: `#${id}-tilt`,
    eyes: `#${id}-eyes`,
    blink: `#${id}-blink`,
    pupils: `#${id}-pupils`,
    happy: `#${id}-happy`,
    smile: `#${id}-smile`,
    talk: `#${id}-talk`,
    glasses: `#${id}-glasses`,
    headset: `#${id}-headset`,
    brows: `#${id}-brows`,
    relieved: `#${id}-relieved`,
    mouthO: `#${id}-mouth-o`,
    speed: `#${id}-speed`,
    exclaim: `#${id}-exclaim`,
  };
}

interface PakHeadProps {
  id: string;
  /** Scale of the whole head (1 = 110px wide in the 1920×1080 stage). */
  scale?: number;
  /** Initial accessories/expression (the timeline changes them afterwards). */
  glasses?: boolean;
  happy?: boolean;
  /** 1 = looking right, -1 = left (legacy `facing`). */
  facing?: 1 | -1;
}

export function PakHead({ id, scale = 1, glasses = false, happy = false, facing = 1 }: PakHeadProps) {
  const { w, h, eyeY, eyeDx, eyeR } = PAK;
  const pupilShift = facing * eyeR * 0.3;
  return (
    <g id={id}>
      <g transform={scale === 1 ? undefined : `scale(${scale})`}>
        <g id={`${id}-speed`}>
          <g id={`${id}-squash`}>
            <g id={`${id}-tilt`}>
              {/* Glow (pre-blurred radial gradient). */}
              <ellipse rx={w * 0.85} ry={h * 0.9} fill="url(#story-glow-cyan)" opacity={0.6} />
              {/* Shell + header cap. */}
              <rect
                x={-w / 2}
                y={-h / 2}
                width={w}
                height={h}
                rx={w * 0.2}
                className="fill-navy-950 stroke-cyan"
                strokeWidth={2.5}
              />
              <rect
                x={-w / 2 + w * 0.12}
                y={-h / 2}
                width={w * 0.76}
                height={h * 0.22}
                rx={w * 0.1}
                className="fill-cyan"
                fillOpacity={0.35}
              />
              {/* Soft top highlight inside the shell. */}
              <rect
                x={-w / 2 + 6}
                y={-h / 2 + h * 0.24}
                width={w - 12}
                height={h * 0.3}
                rx={w * 0.12}
                className="fill-ink"
                fillOpacity={0.04}
              />

              {/* Eyes: startled scale (eyes) > idle blink (blink) > gaze (pupils). */}
              <g id={`${id}-eyes`} opacity={happy ? 0 : 1}>
                <g id={`${id}-blink`}>
                  {[-1, 1].map((side) => (
                    <circle key={side} cx={eyeDx * side} cy={eyeY} r={eyeR} className="fill-ink" />
                  ))}
                  <g id={`${id}-pupils`}>
                    {[-1, 1].map((side) => (
                      <circle
                        key={side}
                        cx={eyeDx * side + pupilShift}
                        cy={eyeY + eyeR * 0.1}
                        r={eyeR * 0.45}
                        className="fill-navy-950"
                      />
                    ))}
                  </g>
                </g>
              </g>

              {/* Happy "^^" eyes (Section 5). */}
              <g id={`${id}-happy`} opacity={happy ? 1 : 0}>
                {[-1, 1].map((side) => (
                  <path
                    key={side}
                    d={`M${eyeDx * side - eyeR} ${eyeY + 3} Q${eyeDx * side} ${eyeY - eyeR * 1.5} ${eyeDx * side + eyeR} ${eyeY + 3}`}
                    className="stroke-ink"
                    strokeWidth={3.2}
                    strokeLinecap="round"
                    fill="none"
                  />
                ))}
              </g>

              {/* Mouths: smile (happy) and an open talking mouth. */}
              <path
                id={`${id}-smile`}
                d="M-13 15 Q0 29 13 15"
                className="stroke-ink"
                strokeWidth={3.2}
                strokeLinecap="round"
                fill="none"
                opacity={happy ? 1 : 0}
              />
              <ellipse id={`${id}-talk`} cx={0} cy={20} rx={7} ry={5.5} className="fill-ink" opacity={0} />

              {/* Relieved, calm closed eyes ("‿‿"). */}
              <g id={`${id}-relieved`} opacity={0}>
                {[-1, 1].map((side) => (
                  <path
                    key={side}
                    d={`M${eyeDx * side - eyeR} ${eyeY - 1} Q${eyeDx * side} ${eyeY + eyeR * 1.2} ${eyeDx * side + eyeR} ${eyeY - 1}`}
                    className="stroke-ink"
                    strokeWidth={3.2}
                    strokeLinecap="round"
                    fill="none"
                  />
                ))}
              </g>
              {/* Surprised "o" mouth. */}
              <ellipse id={`${id}-mouth-o`} cx={0} cy={21} rx={6} ry={7.5} className="fill-ink" opacity={0} />

              {/* Focused / determined brows (Section 4 tension): angled down toward the centre. */}
              <g id={`${id}-brows`} opacity={0}>
                {[-1, 1].map((side) => (
                  <path
                    key={side}
                    d={`M${(eyeDx + eyeR * 1.4) * side} ${eyeY - eyeR * 2.1} L${(eyeDx - eyeR * 1.1) * side} ${eyeY - eyeR * 1.35}`}
                    className="stroke-ink"
                    strokeWidth={3.4}
                    strokeLinecap="round"
                  />
                ))}
              </g>

              {/* Glasses (belong to the client role). */}
              <g id={`${id}-glasses`} opacity={glasses ? 1 : 0}>
                {[-1, 1].map((side) => (
                  <circle
                    key={side}
                    cx={eyeDx * side}
                    cy={eyeY}
                    r={eyeR * 1.65}
                    className="fill-cyan stroke-ink"
                    fillOpacity={0.08}
                    strokeWidth={2.6}
                  />
                ))}
                <path
                  d={`M${-eyeDx + eyeR * 1.65} ${eyeY - 1} Q0 ${eyeY - 5} ${eyeDx - eyeR * 1.65} ${eyeY - 1}`}
                  className="stroke-ink"
                  strokeWidth={2.6}
                  fill="none"
                />
                {[-1, 1].map((side) => (
                  <path
                    key={side}
                    d={`M${(eyeDx + eyeR * 1.65) * side} ${eyeY - 2} L${(w / 2 - 1) * side} ${eyeY - 6}`}
                    className="stroke-ink"
                    strokeWidth={2.6}
                    strokeLinecap="round"
                  />
                ))}
              </g>

              {/* Over-ear headset, no boom mic (Section 3 meeting gear): band over the header cap,
                  sliders, cushioned cups on both sides. */}
              <g id={`${id}-headset`} opacity={0}>
                <path
                  d={`M${-w / 2 - 4} ${eyeY - 4} C${-w / 2 - 8} ${-h / 2 - 34} ${w / 2 + 8} ${-h / 2 - 34} ${w / 2 + 4} ${eyeY - 4}`}
                  className="stroke-story-charcoal"
                  strokeWidth={9}
                  fill="none"
                  strokeLinecap="round"
                />
                <path
                  d={`M${-w / 2 + 2} ${-h / 2 - 6} C${-w / 2} ${-h / 2 - 27} ${w / 2} ${-h / 2 - 27} ${w / 2 - 2} ${-h / 2 - 6}`}
                  className="stroke-story-charcoal-hi"
                  strokeWidth={2.5}
                  fill="none"
                  strokeLinecap="round"
                />
                <path
                  d={`M${-w * 0.22} ${-h / 2 - 20} Q0 ${-h / 2 - 27} ${w * 0.22} ${-h / 2 - 20}`}
                  className="stroke-theme-purple"
                  strokeOpacity={0.8}
                  strokeWidth={3}
                  fill="none"
                  strokeLinecap="round"
                />
                {[-1, 1].map((side) => (
                  <g key={side} transform={`translate(${(w / 2 + 3) * side} ${eyeY + 6})`}>
                    <rect x={-4} y={-30} width={8} height={14} rx={3} className="fill-story-charcoal-hi" />
                    <rect x={-11} y={-18} width={22} height={38} rx={10} className="fill-story-black" />
                    <rect
                      x={side > 0 ? -11 : 3}
                      y={-16}
                      width={8}
                      height={34}
                      rx={4}
                      className="fill-story-charcoal"
                    />
                    <rect x={-7} y={-12} width={14} height={26} rx={7} className="fill-story-charcoal-hi" />
                    <circle cy={1} r={3.2} className="fill-theme-purple" fillOpacity={0.9} />
                  </g>
                ))}
              </g>
            </g>
          </g>
        </g>

        {/* "!" pop (Section 1). A path, not text, so it never depends on a font. */}
        <g id={`${id}-exclaim`} opacity={0}>
          <ellipse cx={58} cy={-h / 2 - 30} rx={30} ry={34} fill="url(#story-glow-amber)" opacity={0.8} />
          <rect x={52} y={-h / 2 - 58} width={12} height={34} rx={6} className="fill-amber" />
          <circle cx={58} cy={-h / 2 - 12} r={6.5} className="fill-amber" />
        </g>
      </g>
    </g>
  );
}
