import { HEAD_H, HEAD_W } from '../world';
import { FRAME, FRONT, spriteUrl, YAWS, type SpriteLayer } from './sprites';

/**
 * Pak 2.0, the mascot (user decision 2026-12-05: "reimagine Pak + moods"; replaces the port of the
 * legacy `pak_painter.dart`). Still a network PACKET with a header, now a small device:
 *
 *   - a squircle graphite shell, cel-shaded (top-right key light, a shadow crescent on the lower
 *     left), with a white-hot neon rim and a faint cyan halo;
 *   - the packet HEADER: a light cap across the top carrying three LED "bytes";
 *   - a short antenna with a hot-pink bead (the new silhouette), side ports like network jacks;
 *   - a dark glass visor with a glare band, and LED-capsule eyes (white-hot cores, cyan halos).
 *
 * Every expression is drawn in the same LED language: happy ^^, relieved ‿‿, determined brows,
 * surprised "o", smile, talking mouth, the "!" pop, and the accessories (glasses over the visor, an
 * over-ear headset over the cap).
 *
 * Same footprint as before (110 × 86 around (0, 0)) and the same group ids, so docking, the arm
 * contacts and every scene keep working. Every effect is a transform or opacity on its own group:
 *
 *   root (positioned ON the guide line by the timeline) > jolt (mood hops / wobble, moods.ts)
 *   > speed (velocity stretch, ticker-driven)
 *   > squash (landing / hop, origin bottom-centre) > tilt (nod, exhale dip)
 *     glow, antenna, shell, cap > bytes, ports, visor,
 *     face (mood gate) > eyes > blink > pupils (timeline gaze) > gaze (pointer gaze, moods.ts),
 *                        happy, relieved, brows, smile, talk, "o" mouth
 *     mood (sleep, dizzy, startled, wink, lost), glasses, headset
 *   exclaim ("!" pop; outside the tilt so it stays upright), zzz (sleep)
 *
 * The timeline never touches `jolt`, `face`, `gaze`, `mood`, `zzz` or `bytes`: the moods (moods.ts, story
 * head only) own them, so scrubbing and moods never fight.
 */
const EYE_DX = 17;
const EYE_Y = -4;
const EYE_W = 12;
const EYE_H = 18;

export const PAK = {
  w: HEAD_W,
  h: HEAD_H,
  eyeY: EYE_Y,
  eyeDx: EYE_DX,
  eyeR: EYE_W / 2,
  /** svgOrigin strings for GSAP (local coordinates of each group). */
  origin: {
    bottom: `0 ${HEAD_H / 2}`,
    centre: '0 0',
    eyes: `0 ${EYE_Y}`,
    exclaim: `58 ${-HEAD_H / 2 - 6}`,
    mouth: '0 17',
    antenna: '24 -41',
  },
  /** Mouth-o origin. */
  mouthO: '0 18',
} as const;

export function pakIds(id: string) {
  return {
    root: `#${id}`,
    squash: `#${id}-squash`,
    tilt: `#${id}-tilt`,
    face: `#${id}-face`,
    eyes: `#${id}-eyes`,
    blink: `#${id}-blink`,
    pupils: `#${id}-pupils`,
    gaze: `#${id}-gaze`,
    happy: `#${id}-happy`,
    smile: `#${id}-smile`,
    talk: `#${id}-talk`,
    glasses: `#${id}-glasses`,
    headset: `#${id}-headset`,
    brows: `#${id}-brows`,
    relieved: `#${id}-relieved`,
    mouthO: `#${id}-mouth-o`,
    speed: `#${id}-speed`,
    jolt: `#${id}-jolt`,
    exclaim: `#${id}-exclaim`,
    antenna: `#${id}-antenna`,
    antennaMood: `#${id}-antenna-m`,
    bytes: `#${id}-bytes`,
    mood: `#${id}-mood`,
    sleep: `#${id}-sleep`,
    zzz: `#${id}-zzz`,
    dizzy: `#${id}-dizzy`,
    startled: `#${id}-startled`,
    wink: `#${id}-wink`,
    lost: `#${id}-lost`,
    fly: `#${id}-fly`,
    flyBytes: `#${id}-fly-bytes`,
    yawFace: `#${id}-yaw-face`,
    yawCap: `#${id}-yaw-cap`,
  };
}

/** A layer's five turn-angle images (sprites.ts), one visible; turning is an opacity step. */
function Sprite({ layer }: { layer: SpriteLayer }) {
  const front = YAWS.indexOf(FRONT);
  return (
    <g>
      {YAWS.map((_, i) => (
        <image
          key={i}
          data-yaw-frame={i}
          opacity={i === front ? 1 : 0}
          href={spriteUrl(layer, i)}
          x={FRAME.x0}
          y={FRAME.y0}
          width={FRAME.w}
          height={FRAME.h}
        />
      ))}
    </g>
  );
}

/** One LED stroke: a wide faint cyan halo under a white-hot core (no filters). */
function Led({ d, width = 3.2 }: { d: string; width?: number }) {
  return (
    <>
      <path
        d={d}
        className="stroke-cyan"
        strokeOpacity={0.32}
        strokeWidth={width + 5}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <path
        d={d}
        className="stroke-cyan-soft"
        strokeWidth={width}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </>
  );
}

/** An LED eye capsule with its pre-blurred glow. */
function EyeCapsule({ cx, w = EYE_W, h = EYE_H }: { cx: number; w?: number; h?: number }) {
  return (
    <>
      <ellipse cx={cx} cy={EYE_Y} rx={w * 0.95} ry={h * 0.8} fill="url(#story-glow-cyan)" opacity={0.85} />
      <rect x={cx - w / 2} y={EYE_Y - h / 2} width={w} height={h} rx={w / 2} className="fill-cyan-soft" />
    </>
  );
}

/** A small "Z" for the sleep mood. */
const zPath = (x: number, y: number, s: number) =>
  `M${x} ${y} L${x + 6 * s} ${y} L${x} ${y + 7 * s} L${x + 6 * s} ${y + 7 * s}`;

/** An Archimedean-ish LED spiral (dizzy eyes). */
function spiral(cx: number, cy: number): string {
  const pts: string[] = [];
  for (let i = 0; i <= 36; i++) {
    const a = (i / 36) * Math.PI * 4.2;
    const r = 0.8 + i * 0.2;
    pts.push(`${(cx + Math.cos(a) * r).toFixed(2)} ${(cy + Math.sin(a) * r).toFixed(2)}`);
  }
  return `M${pts.join(' L')}`;
}

interface PakHeadProps {
  id: string;
  /** Scale of the whole head (1 = 110px wide in the 1920×1080 stage). */
  scale?: number;
  /** Initial accessories/expression (the timeline changes them afterwards). */
  glasses?: boolean;
  happy?: boolean;
  /** 1 = looking right, -1 = left (gaze direction at rest). */
  facing?: 1 | -1;
  /** Static "lost" mood (the 404 page's 2D fallback): the face swapped for the lost face. */
  lost?: boolean;
}

export function PakHead({
  id,
  scale = 1,
  glasses = false,
  happy = false,
  facing = 1,
  lost = false,
}: PakHeadProps) {
  const { w, h } = PAK;
  const look = facing * 1.6;
  return (
    <g id={id}>
      <g transform={scale === 1 ? undefined : `scale(${scale})`}>
        <g id={`${id}-jolt`}>
          <g id={`${id}-speed`}>
            <g id={`${id}-squash`}>
              <g id={`${id}-tilt`}>
                {/* Glow (pre-blurred radial gradient). */}
                <ellipse rx={w * 0.85} ry={h * 0.9} fill="url(#story-glow-cyan)" opacity={0.5} />

                {/* Antenna (its own sprite, so it still springs about its socket). */}
                <g id={`${id}-antenna`}>
                  <g id={`${id}-antenna-m`}>
                    <Sprite layer="antenna" />
                  </g>
                </g>

                {/* The 3D head: shell, neon rim, header cap, visor glass, side ports (src/pak3d). */}
                <Sprite layer="base" />
                {/* The shell footprint (110 × 86), unpainted: what the story checks measure for the head. */}
                <rect data-pak-shell="" x={-w / 2} y={-h / 2} width={w} height={h} fill="none" />

                {/* The packet header's three LED bytes, live (the idle flow), fitted onto the turned cap. */}
                <g id={`${id}-yaw-cap`}>
                  <g id={`${id}-bytes`}>
                    {(['cyan', 'pink', 'lime'] as const).map((c, i) => (
                      <g key={c} data-byte={i}>
                        <ellipse
                          cx={-10 + i * 10}
                          cy={-37.2}
                          rx={5.2}
                          ry={3.4}
                          fill={`url(#story-glow-${c})`}
                          opacity={0.9}
                        />
                        <rect
                          x={-12.6 + i * 10}
                          y={-38.6}
                          width={5.2}
                          height={2.8}
                          rx={1.4}
                          className={`fill-core-${c}`}
                        />
                      </g>
                    ))}
                  </g>
                  <g id={`${id}-fly-bytes`} opacity={0}>
                    {(['cyan', 'pink', 'lime'] as const).map((c, i) => (
                      <ellipse
                        key={c}
                        cx={-10 + i * 10}
                        cy={-37.2}
                        rx={8}
                        ry={5.5}
                        fill={`url(#story-glow-${c})`}
                      />
                    ))}
                  </g>
                </g>

                {/* The live LED face, fitted onto the turned visor. */}
                <g id={`${id}-yaw-face`}>
                  <ellipse
                    cx={0}
                    cy={EYE_Y + 2}
                    rx={36}
                    ry={24}
                    fill="url(#story-glow-cyan)"
                    opacity={0.28}
                  />

                  {/* The face the timeline drives (eyes, mouths, brows). `face` is the mood gate. */}
                  <g id={`${id}-face`} opacity={lost ? 0 : undefined}>
                    <g id={`${id}-eyes`} opacity={happy ? 0 : 1}>
                      <g id={`${id}-blink`}>
                        <g id={`${id}-pupils`} transform={`translate(${look} 0)`}>
                          <g id={`${id}-gaze`}>
                            {[-1, 1].map((side) => (
                              <EyeCapsule key={side} cx={EYE_DX * side} />
                            ))}
                          </g>
                        </g>
                      </g>
                    </g>

                    {/* Happy "^^" (Section 5). */}
                    <g id={`${id}-happy`} opacity={happy ? 1 : 0}>
                      {[-1, 1].map((side) => {
                        const cx = EYE_DX * side;
                        return (
                          <Led
                            key={side}
                            d={`M${cx - 7} ${EYE_Y + 3} Q${cx} ${EYE_Y - 10} ${cx + 7} ${EYE_Y + 3}`}
                          />
                        );
                      })}
                    </g>

                    {/* Relieved, calm closed eyes ("‿‿"). */}
                    <g id={`${id}-relieved`} opacity={0}>
                      {[-1, 1].map((side) => {
                        const cx = EYE_DX * side;
                        return (
                          <Led
                            key={side}
                            d={`M${cx - 7} ${EYE_Y - 3} Q${cx} ${EYE_Y + 6} ${cx + 7} ${EYE_Y - 3}`}
                          />
                        );
                      })}
                    </g>

                    {/* Focused / determined brows: LED slashes angled toward the centre. */}
                    <g id={`${id}-brows`} opacity={0}>
                      {[-1, 1].map((side) => (
                        <Led
                          key={side}
                          d={`M${(EYE_DX + 9) * side} ${EYE_Y - 17} L${(EYE_DX - 6) * side} ${EYE_Y - 12}`}
                          width={3}
                        />
                      ))}
                    </g>

                    {/* Mouths: smile (happy), talking, surprised "o". */}
                    <g id={`${id}-smile`} opacity={happy ? 1 : 0}>
                      <Led d="M-11 14 Q0 23 11 14" width={3} />
                    </g>
                    <g id={`${id}-talk`} opacity={0}>
                      <ellipse cx={0} cy={17} rx={11} ry={8} fill="url(#story-glow-cyan)" opacity={0.8} />
                      <ellipse cx={0} cy={17} rx={6} ry={4.6} className="fill-cyan-soft" />
                    </g>
                    <g id={`${id}-mouth-o`} opacity={0}>
                      <ellipse cx={0} cy={18} rx={10} ry={11} fill="url(#story-glow-cyan)" opacity={0.7} />
                      <ellipse
                        cx={0}
                        cy={18}
                        rx={4.8}
                        ry={5.8}
                        className="fill-none stroke-cyan-soft"
                        strokeWidth={2.6}
                      />
                    </g>
                  </g>

                  {/* Moods (moods.ts): drawn instead of the face while active. */}
                  <g id={`${id}-mood`}>
                    <g id={`${id}-sleep`} opacity={0}>
                      {[-1, 1].map((side) => (
                        <Led
                          key={side}
                          d={`M${EYE_DX * side - 7} ${EYE_Y + 1} L${EYE_DX * side + 7} ${EYE_Y + 1}`}
                          width={3}
                        />
                      ))}
                    </g>
                    <g id={`${id}-dizzy`} opacity={0}>
                      {[-1, 1].map((side) => (
                        <g key={side} data-spin={side}>
                          <Led d={spiral(EYE_DX * side, EYE_Y)} width={2.2} />
                        </g>
                      ))}
                      <Led d="M-8 17 Q-4 14 0 17 Q4 20 8 17" width={2.6} />
                    </g>
                    <g id={`${id}-startled`} opacity={0}>
                      {[-1, 1].map((side) => (
                        <g key={side}>
                          <ellipse
                            cx={EYE_DX * side}
                            cy={EYE_Y}
                            rx={13}
                            ry={14}
                            fill="url(#story-glow-cyan)"
                            opacity={0.85}
                          />
                          <circle cx={EYE_DX * side} cy={EYE_Y} r={8.2} className="fill-cyan-soft" />
                        </g>
                      ))}
                      <ellipse
                        cx={0}
                        cy={19}
                        rx={3.6}
                        ry={4.4}
                        className="fill-none stroke-cyan-soft"
                        strokeWidth={2.4}
                      />
                    </g>
                    <g id={`${id}-wink`} opacity={0}>
                      <EyeCapsule cx={-EYE_DX} />
                      <Led
                        d={`M${EYE_DX - 7} ${EYE_Y + 2} Q${EYE_DX} ${EYE_Y - 8} ${EYE_DX + 7} ${EYE_Y + 2}`}
                      />
                      <Led d="M-9 14 Q1 22 10 13" width={3} />
                    </g>
                    {/* Flying (scrolling up, the happy flight): the eyes burn brighter. */}
                    <g id={`${id}-fly`} opacity={0}>
                      {[-1, 1].map((side) => (
                        <g key={side}>
                          <ellipse
                            cx={EYE_DX * side}
                            cy={EYE_Y}
                            rx={EYE_W * 1.7}
                            ry={EYE_H * 1.25}
                            fill="url(#story-glow-cyan)"
                          />
                          <rect
                            x={EYE_DX * side - EYE_W / 2}
                            y={EYE_Y - EYE_H / 2}
                            width={EYE_W}
                            height={EYE_H}
                            rx={EYE_W / 2}
                            className="fill-ink"
                          />
                        </g>
                      ))}
                    </g>
                    <g id={`${id}-lost`} opacity={lost ? 1 : 0}>
                      {[-1, 1].map((side) => (
                        <EyeCapsule key={side} cx={EYE_DX * side} w={10} h={14} />
                      ))}
                      <Led d="M-6 17 L6 17" width={2.6} />
                    </g>
                  </g>
                </g>

                {/* Glasses (belong to the client role) and the Section 3 headset: 3D sprites whose
                    opacity the timeline toggles, as before. */}
                <g id={`${id}-glasses`} opacity={glasses ? 1 : 0}>
                  <Sprite layer="glasses" />
                </g>
                <g id={`${id}-headset`} opacity={0}>
                  <Sprite layer="headset" />
                </g>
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

        {/* Sleep "z z z" (moods.ts): floats up from the inline-end of the head. */}
        <g id={`${id}-zzz`} opacity={0}>
          {[
            [40, -54, 0.9],
            [50, -68, 1.15],
            [62, -84, 1.45],
          ].map(([x = 0, y = 0, s = 1], i) => (
            <g key={i} data-z={i}>
              <Led d={zPath(x, y, s)} width={2.2} />
            </g>
          ))}
        </g>
      </g>
    </g>
  );
}
