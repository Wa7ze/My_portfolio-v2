import type { CSSProperties, ReactNode } from 'react';
import type { Pt } from '../world';
import { RIG, spineRotations, type Limb3, type Pose, type Skin } from './skeleton';

const MID = RIG.spine.mid;

/*
 * Body DRAWING (STORY.md "Body and clothing detail"): illustrated characters, not stacked shapes.
 * The kinematics live in rig.tsx / lib/armSolver.ts; this file only draws what each bone carries.
 *
 * Every part is drawn in its own bone frame (bone along +y), so clothes follow the joints:
 *   - continuous silhouette: one shaped torso (chest, waist, hips); shoulder caps, elbow and knee
 *     discs in the clothing colour bridge every joint at every angle; tapering limbs;
 *   - two-tone cel shading: base + a shadow strip on the side away from the key light (the rooms'
 *     lights are in front of the characters, +x), soft AO where parts overlap, and a rim light in the
 *     scene's neon (`--story-rim`, set per scene layer) on the back edge;
 *   - clothing detail: collars, plackets, buttons, cuffs, seams, pockets, belt, tie, lapels, hems,
 *     waistbands, shoes with soles and laces;
 *   - folds at the elbows and knees (`-fold` groups) whose opacity follows the bend (armSolver);
 *   - hands with four fingers and a thumb, knuckles and a wrist joint.
 * Colours are tokens only. Shadows use `fill-story-shadow` (a deep near-black).
 */

/* ------------------------------------------------------------------ outfits */

interface SkinDef {
  /** Torso / sleeve fill. */
  top: string;
  /** Seams and stitches on the top (stroke class). */
  topLine: string;
  sleeve: 'long' | 'short';
  /** Sleeve end: shirt cuff, ribbed cuff, or the suit sleeve showing the shirt cuff. */
  cuff: 'shirt' | 'rib' | 'suit' | 'none';
  /** Bottoms fill (trousers / jeans / shorts). Heart shorts use the `story-hearts` pattern. */
  bottom: string;
  bottomLine: string;
  hearts?: boolean;
  shorts: boolean;
  /** Socks band on the lower shin (bare legs). */
  socks?: string;
  shoe: 'sneaker' | 'leather';
  shoeFill: string;
  sole: string;
  lace: string;
}

const SKINS: Record<Skin, SkinDef> = {
  client: {
    top: 'fill-story-shirt',
    topLine: 'stroke-night-950',
    sleeve: 'long',
    cuff: 'shirt',
    bottom: 'fill-story-trousers',
    bottomLine: 'stroke-night-950',
    shorts: false,
    shoe: 'leather',
    shoeFill: 'fill-story-leather',
    sole: 'fill-night-950',
    lace: 'stroke-night-950',
  },
  ops: {
    top: 'fill-story-ops',
    topLine: 'stroke-night-950',
    sleeve: 'long',
    cuff: 'rib',
    bottom: 'fill-story-jeans',
    bottomLine: 'stroke-story-jeans-hi',
    shorts: false,
    shoe: 'sneaker',
    shoeFill: 'fill-story-charcoal',
    sole: 'fill-story-sole-light',
    lace: 'stroke-story-sole-light',
  },
  dev: {
    top: 'fill-story-black',
    topLine: 'stroke-story-charcoal-hi',
    sleeve: 'short',
    cuff: 'none',
    bottom: 'fill-story-black',
    bottomLine: 'stroke-story-charcoal-hi',
    shorts: true,
    socks: 'fill-story-charcoal',
    shoe: 'sneaker',
    shoeFill: 'fill-story-black',
    sole: 'fill-story-charcoal',
    lace: 'stroke-story-charcoal-hi',
  },
  devMeeting: {
    top: 'fill-story-suit',
    topLine: 'stroke-story-suit-hi',
    sleeve: 'long',
    cuff: 'suit',
    bottom: 'fill-story-heart-red',
    bottomLine: 'stroke-story-heart-pink',
    hearts: true,
    shorts: true,
    socks: 'fill-story-black',
    shoe: 'sneaker',
    shoeFill: 'fill-story-black',
    sole: 'fill-story-charcoal',
    lace: 'stroke-story-charcoal-hi',
  },
};

const SKIN = 'fill-story-skin';
const SHADOW = 'fill-story-shadow';
const RIM: CSSProperties = { stroke: 'var(--story-rim)' };

/** Heart-pattern fill (pattern in Defs) or a plain class. */
const fillOf = (s: SkinDef) => (s.hearts ? { fill: 'url(#story-hearts)' } : { className: s.bottom });

/* ------------------------------------------------------------------ shape helpers */

/** Tapered capsule from (0,0) down to (0,len): width w0 at the joint, w1 at the end. */
function capsule(len: number, w0: number, w1: number): string {
  const a = w0 / 2;
  const b = w1 / 2;
  return `M${-a} 0 L${-b} ${len} A${b} ${b} 0 0 0 ${b} ${len} L${a} 0 A${a} ${a} 0 0 0 ${-a} 0 Z`;
}

/** Cel-shadow strip along the back (−x) edge of a capsule, `f` = fraction of the width. */
function shadeStrip(len: number, w0: number, w1: number, f = 0.36): string {
  const a = w0 / 2;
  const b = w1 / 2;
  const th = (55 * Math.PI) / 180;
  const ex = -b * Math.cos(th);
  const ey = len + b * Math.sin(th);
  return `M${-a} 0 L${-b} ${len} A${b} ${b} 0 0 0 ${ex.toFixed(2)} ${ey.toFixed(2)} L${(-a + w0 * f).toFixed(2)} 0 Z`;
}

/** Rim-light line on the back edge of a capsule. */
const rimLine = (len: number, w0: number, w1: number) =>
  `M${(-w0 / 2 + 0.9).toFixed(2)} ${(w0 * 0.35).toFixed(2)} L${(-w1 / 2 + 0.9).toFixed(2)} ${len}`;

function Rim({ d, o = 0.55, w = 1.6 }: { d: string; o?: number; w?: number }) {
  return (
    <path d={d} className="fill-none" style={RIM} strokeOpacity={o} strokeWidth={w} strokeLinecap="round" />
  );
}

function Line({ d, cls, o = 0.5, w = 1.2 }: { d: string; cls: string; o?: number; w?: number }) {
  return (
    <path d={d} className={`fill-none ${cls}`} strokeOpacity={o} strokeWidth={w} strokeLinecap="round" />
  );
}

/** A shaded limb segment: base + cel shadow + rim (+ the far-side depth overlay). */
function Limb({
  len,
  w0,
  w1,
  fill,
  far,
  rim = true,
}: {
  len: number;
  w0: number;
  w1: number;
  fill: string | { fill: string } | { className: string };
  far: boolean;
  rim?: boolean;
}) {
  const d = capsule(len, w0, w1);
  const fillProps = typeof fill === 'string' ? { className: fill } : fill;
  return (
    <g>
      <path d={d} {...fillProps} />
      <path d={shadeStrip(len, w0, w1)} className={SHADOW} fillOpacity={0.26} />
      {rim && <Rim d={rimLine(len, w0, w1)} />}
      {far && <path d={d} className={SHADOW} fillOpacity={0.3} />}
    </g>
  );
}

/** A joint: translate (joint position) > idle group > pose group. */
function Joint({
  id,
  at,
  rotate,
  children,
  posId,
}: {
  id: string;
  at: Pt;
  rotate: number;
  children: ReactNode;
  /** Id of the translate group (shoulders: the arm solver moves it with the breathing torso). */
  posId?: string;
}) {
  return (
    <g id={posId} transform={`translate(${at.x} ${at.y})`}>
      <g id={`${id}-i`}>
        <g id={id} transform={`rotate(${rotate})`}>
          {children}
        </g>
      </g>
    </g>
  );
}

/* ------------------------------------------------------------------ hands */

/*
 * Wrist at (0,0), the hand along +y, the thumb on the +x (front) side; seen from the side, so the
 * four fingers overlap in depth (the back ones darker). Every shape keeps a visible thumb.
 */

const FINGER_W = 5.4;

/** Four fingers as round strokes, back to front (darker → lighter). `d(k)` = path of finger k. */
function Fingers({ d, w = FINGER_W }: { d: (k: number) => string; w?: number }) {
  return (
    <g>
      {[0, 1, 2, 3].map((k) => (
        <g key={k}>
          <path d={d(k)} className="fill-none stroke-story-skin" strokeWidth={w} strokeLinecap="round" />
          {k < 3 && (
            <path
              d={d(k)}
              className="fill-none stroke-story-shadow"
              strokeOpacity={0.24 - k * 0.07}
              strokeWidth={w}
              strokeLinecap="round"
            />
          )}
        </g>
      ))}
    </g>
  );
}

const PALM = 'M-9 1 C-11.5 9 -10.5 17 -7 21.5 L8 21.5 C11 15.5 11 8 9 1 Z';

function Palm() {
  return (
    <g>
      <path d={PALM} className={SKIN} />
      <path
        d="M-9 1 C-11.5 9 -10.5 17 -7 21.5 L-3 21.5 C-6 16 -6.5 8 -5 1 Z"
        className={SHADOW}
        fillOpacity={0.2}
      />
      {/* Wrist crease */}
      <Line d="M-7 3.5 Q0 5.5 7 3" cls="stroke-story-shadow" o={0.25} w={1} />
    </g>
  );
}

/** A closed fist: palm block, finger ridges on the front (+x), knuckle creases. */
function FistBody() {
  return (
    <g>
      <rect x={-10.5} y={0} width={21} height={25} rx={8} className={SKIN} />
      <path
        d="M-10.5 8 C-11 14 -10 20 -6 25 L-3 25 C-6 20 -7 14 -6.5 6 Z"
        className={SHADOW}
        fillOpacity={0.2}
      />
      {/* Curled fingers: four ridges stacked along the hand, facing the viewer / forward. */}
      {[0, 1, 2, 3].map((k) => (
        <rect key={k} x={3} y={2.5 + k * 5.6} width={11} height={5.8} rx={2.9} className={SKIN} />
      ))}
      {[1, 2, 3].map((k) => (
        <Line
          key={k}
          d={`M5 ${2.5 + k * 5.6} L13 ${2.5 + k * 5.6}`}
          cls="stroke-story-shadow"
          o={0.32}
          w={1}
        />
      ))}
      <Line d="M12.5 3 L13.5 24" cls="stroke-story-shadow" o={0.18} w={1} />
    </g>
  );
}

/** Tucked thumb across the front of a fist / point. */
const ThumbTucked = () => (
  <g>
    <path
      d="M-1 7 Q8 4 11 12"
      className="fill-none stroke-story-skin"
      strokeWidth={6.2}
      strokeLinecap="round"
    />
    <Line d="M0 9.5 Q7 7 9.5 13" cls="stroke-story-shadow" o={0.25} w={1} />
  </g>
);

function Hand({ id, side }: { id: string; side: 'N' | 'F' }) {
  const s = (shape: string) => `${id}-arm${side}-hs-${shape}`;
  return (
    <g>
      {/* Wrist joint (covers the forearm / hand seam at every wrist angle). */}
      <circle cx={0} cy={0} r={8.6} className={SKIN} />

      <g id={s('rest')}>
        <Palm />
        <Fingers d={(k) => `M${-6 + k * 3.8} 19 q${0.8 + k * 0.2} 8 ${3.6 + k * 0.8} 12.5`} />
        <Line d="M-7.5 19.5 Q0 22 8.5 18.5" cls="stroke-story-shadow" o={0.3} w={1} />
        <path
          d="M8 5 Q13 10 12.5 18"
          className="fill-none stroke-story-skin"
          strokeWidth={6}
          strokeLinecap="round"
        />
        <Line d="M9.5 8 Q12 11 11.5 15" cls="stroke-story-shadow" o={0.2} w={1} />
      </g>

      <g id={s('open')} opacity={0}>
        <Palm />
        <Fingers
          d={(k) => `M${-6.5 + k * 4} 19 l${-2 + k * 1.6} ${18 + (k === 1 || k === 2 ? 3 : 0)}`}
          w={5.2}
        />
        <Line d="M-7.5 19.5 Q0 22 8.5 18.5" cls="stroke-story-shadow" o={0.3} w={1} />
        {/* Thumb out to the side, open hand */}
        <path
          d="M8 6 L22 -2"
          className="fill-none stroke-story-skin"
          strokeWidth={6.2}
          strokeLinecap="round"
        />
      </g>

      <g id={s('point')} opacity={0}>
        <FistBody />
        {/* Index finger extended, slightly raised */}
        <path
          d="M8 24 L10 47"
          className="fill-none stroke-story-skin"
          strokeWidth={5.6}
          strokeLinecap="round"
        />
        <Line d="M7.6 34 L10.4 34.5" cls="stroke-story-shadow" o={0.3} w={1} />
        <ThumbTucked />
      </g>

      <g id={s('fist')} opacity={0}>
        <FistBody />
        <ThumbTucked />
      </g>

      {/*
        TRUE thumbs up: the hand is a closed fist (curled fingers stacked, facing the viewer) and the
        thumb points straight out of the top of the fist, along the forearm's continuation (+y).
        With the forearm vertical (S5 `thumb` target), the thumb points straight UP on screen.
      */}
      <g id={s('thumb')} opacity={0}>
        <FistBody />
        <path
          d="M0.5 19 L0.5 39"
          className="fill-none stroke-story-skin"
          strokeWidth={8.4}
          strokeLinecap="round"
        />
        <path
          d="M-3.7 22 L-3.7 39"
          className="fill-none stroke-story-shadow"
          strokeOpacity={0.22}
          strokeWidth={2}
          strokeLinecap="round"
        />
        {/* Thumb nail + joint crease */}
        <ellipse cx={2} cy={38} rx={2.4} ry={3} className="fill-story-skin-hi" fillOpacity={0.9} />
        <Line d="M-2.5 29 L3.5 29" cls="stroke-story-shadow" o={0.3} w={1} />
      </g>

      <g id={s('claw')} opacity={0}>
        <Palm />
        <Fingers d={(k) => `M${-6 + k * 3.8} 19 q${3 + k * 0.4} 7 ${-0.5 + k * 0.6} 13`} w={5.2} />
        <Line d="M-7.5 19.5 Q0 22 8.5 18.5" cls="stroke-story-shadow" o={0.35} w={1} />
        <path
          d="M8 5 Q14 9 11 16"
          className="fill-none stroke-story-skin"
          strokeWidth={6}
          strokeLinecap="round"
        />
      </g>

      {/* Fingers interlaced behind the head: two palms meeting, alternating fingers. */}
      <g id={s('interlace')} opacity={0}>
        <ellipse cx={0} cy={13} rx={13.5} ry={13} className={SKIN} />
        {[0, 1, 2, 3].map((k) => (
          <path
            key={k}
            d={`M-13 ${5 + k * 5} Q0 ${8 + k * 5} 13 ${4 + k * 5}`}
            className="fill-none stroke-story-shadow"
            strokeOpacity={k % 2 ? 0.12 : 0.3}
            strokeWidth={k % 2 ? 1 : 1.4}
          />
        ))}
        <path
          d="M9 3 Q14 7 13 14"
          className="fill-none stroke-story-skin"
          strokeWidth={6}
          strokeLinecap="round"
        />
      </g>
    </g>
  );
}

/* ------------------------------------------------------------------ arms */

function Cuff({ kind, len, w }: { kind: SkinDef['cuff']; len: number; w: number }) {
  // Sleeve end along the forearm: shirt cuff (band + button), ribbed cuff, or the suit sleeve with the
  // white shirt cuff showing below it.
  if (kind === 'shirt')
    return (
      <g>
        <rect x={-w / 2 - 0.5} y={len - 16} width={w + 1} height={11} rx={4} className="fill-story-shirt" />
        <Line d={`M${-w / 2} ${len - 16} L${w / 2} ${len - 16}`} cls="stroke-night-950" o={0.35} w={1.2} />
        <circle
          cx={w / 2 - 4}
          cy={len - 10.5}
          r={1.6}
          className="fill-story-shirt-white"
          fillOpacity={0.85}
        />
      </g>
    );
  if (kind === 'rib')
    return (
      <g>
        <rect x={-w / 2 - 0.5} y={len - 18} width={w + 1} height={13} rx={4} className="fill-story-ops" />
        <rect
          x={-w / 2 - 0.5}
          y={len - 18}
          width={w + 1}
          height={13}
          rx={4}
          className={SHADOW}
          fillOpacity={0.18}
        />
        {[-6, -2, 2, 6].map((x) => (
          <Line key={x} d={`M${x} ${len - 16} L${x} ${len - 7}`} cls="stroke-night-950" o={0.25} w={1} />
        ))}
      </g>
    );
  if (kind === 'suit')
    return (
      <g>
        <rect
          x={-w / 2 + 1}
          y={len - 12}
          width={w - 2}
          height={7}
          rx={3}
          className="fill-story-shirt-white"
        />
        <rect x={-w / 2 - 1} y={len - 21} width={w + 2} height={10} rx={3} className="fill-story-suit" />
        <Line d={`M${-w / 2} ${len - 13} L${w / 2} ${len - 13}`} cls="stroke-story-suit-hi" o={0.6} w={1} />
        {[0, 1].map((k) => (
          <circle key={k} cx={w / 2 - 3.5} cy={len - 19 + k * 4} r={1.2} className="fill-story-suit-hi" />
        ))}
      </g>
    );
  return null;
}

function Arm({ id, side, skin, pose }: { id: string; side: 'N' | 'F'; skin: SkinDef; pose: Limb3 }) {
  const far = side === 'F';
  const long = skin.sleeve === 'long';
  return (
    <Joint
      id={`${id}-arm${side}-u`}
      posId={`${id}-arm${side}-s`}
      at={far ? RIG.shoulderF : RIG.shoulderN}
      rotate={pose[0]}
    >
      {long ? (
        <Limb len={RIG.upper + 2} w0={32} w1={26} fill={skin.top} far={far} />
      ) : (
        <g>
          {/* Bare upper arm under a short t-shirt sleeve */}
          <Limb len={RIG.upper} w0={26} w1={22} fill={SKIN} far={far} />
          <path d={capsule(44, 35, 32)} className={skin.top} />
          <path d={shadeStrip(44, 35, 32, 0.3)} className="fill-story-charcoal" fillOpacity={0.9} />
          {/* Sleeve hem band + stitch, inner fold */}
          <rect x={-16.5} y={36} width={33} height={8} rx={3} className="fill-story-charcoal" />
          <Line d="M-15 39.5 L15 39.5" cls={skin.topLine} o={0.7} w={0.9} />
          <Line d="M6 8 Q9 20 5 32" cls={skin.topLine} o={0.55} w={1.1} />
          <Rim d={rimLine(44, 35, 32)} />
          {/* AO on the skin just under the sleeve */}
          <ellipse cx={0} cy={47} rx={12} ry={4} className={SHADOW} fillOpacity={0.25} />
          {far && <path d={capsule(44, 35, 32)} className={SHADOW} fillOpacity={0.3} />}
        </g>
      )}
      {/* Shoulder cap: merges the arm into the torso (no seam at any angle). */}
      <circle cx={0} cy={2} r={long ? 16.5 : 17.5} className={skin.top} />
      <path d="M-16 2 A16 16 0 0 1 -4 -13.5 L-2 2 Z" className={SHADOW} fillOpacity={long ? 0.22 : 0} />
      {long && <Line d="M6 -12 Q15 -4 15 8" cls={skin.topLine} o={0.35} w={1} />}
      {far && <circle cx={0} cy={2} r={long ? 16.5 : 17.5} className={SHADOW} fillOpacity={0.3} />}

      <Joint id={`${id}-arm${side}-l`} at={{ x: 0, y: RIG.upper }} rotate={pose[1]}>
        {/* Elbow joint disc in the sleeve / skin colour */}
        <circle cx={0} cy={0} r={long ? 13 : 11.5} className={long ? skin.top : SKIN} />
        {long ? (
          <g>
            <Limb len={RIG.fore - 4} w0={26} w1={22} fill={skin.top} far={far} />
            <Cuff kind={skin.cuff} len={RIG.fore - 2} w={22} />
          </g>
        ) : (
          <Limb len={RIG.fore - 2} w0={22.5} w1={18} fill={SKIN} far={far} />
        )}
        {/* Elbow creases: opacity follows the elbow bend (armSolver). */}
        <g id={`${id}-arm${side}-fold`} opacity={0}>
          {long ? (
            <g>
              <Line d="M-12 -4 Q-4 2 -11 8" cls={skin.topLine} o={0.55} w={1.4} />
              <Line d="M-12 6 Q-5 10 -10 15" cls={skin.topLine} o={0.4} w={1.2} />
              <Line d="M10 -6 Q4 0 10 5" cls={skin.topLine} o={0.3} w={1} />
            </g>
          ) : (
            <Line d="M-10 -1 Q-5 2 -9 5" cls="stroke-story-shadow" o={0.35} w={1.1} />
          )}
        </g>
        <Joint id={`${id}-arm${side}-h`} at={{ x: 0, y: RIG.fore - 2 }} rotate={pose[2]}>
          <Hand id={id} side={side} />
        </Joint>
      </Joint>
    </Joint>
  );
}

/* ------------------------------------------------------------------ legs + shoes */

function Shoe({ skin, far }: { skin: SkinDef; far: boolean }) {
  if (skin.shoe === 'leather') {
    const d = 'M-13 -10 C-17 2 -12 9 -3 9 L46 9 C56 9 58 1 50 -4 C40 -11 22 -11 10 -13 Z';
    return (
      <g>
        <path d={d} className={skin.shoeFill} />
        <path d="M-13 -10 C-17 2 -12 9 -3 9 L6 9 C0 4 -2 -4 0 -12 Z" className={SHADOW} fillOpacity={0.3} />
        {/* Toe cap seam, laces, sole + heel block */}
        <Line d="M38 -8 C44 -4 46 2 44 9" cls="stroke-night-950" o={0.4} w={1.2} />
        <Line d="M14 -11 L24 -8 M18 -12 L27 -9" cls={skin.lace} o={0.55} w={1.4} />
        <rect x={-14} y={8} width={70} height={3.5} rx={1.7} className={skin.sole} />
        <rect x={-14} y={8} width={14} height={6} rx={1.5} className={skin.sole} />
        <path
          d="M24 -10 C34 -9 44 -6 50 -3"
          className="fill-none stroke-story-skin-hi"
          strokeOpacity={0.18}
          strokeWidth={2}
          strokeLinecap="round"
        />
        {far && <path d={d} className={SHADOW} fillOpacity={0.3} />}
      </g>
    );
  }
  const d = 'M-14 -10 C-18 4 -12 10 -2 10 L44 10 C54 10 58 2 50 -4 C40 -12 22 -12 10 -14 Z';
  return (
    <g>
      <path d={d} className={skin.shoeFill} />
      <path d="M-14 -10 C-18 4 -12 10 -2 10 L6 10 C0 5 -2 -4 0 -13 Z" className={SHADOW} fillOpacity={0.28} />
      {/* Toe cap, heel tab, ankle collar, laces */}
      <path
        d="M40 -7 C50 -5 56 1 52 9 L40 9 C42 3 42 -2 40 -7 Z"
        className="fill-story-charcoal-hi"
        fillOpacity={0.45}
      />
      <rect x={-17} y={-15} width={7} height={10} rx={2.5} className={skin.sole} />
      <Line d="M-12 -11 Q-2 -15 8 -13" cls={skin.lace} o={0.6} w={1.3} />
      {[0, 1, 2].map((k) => (
        <Line key={k} d={`M${12 + k * 8} ${-12 + k * 1.4} l5 3`} cls={skin.lace} o={0.85} w={1.8} />
      ))}
      {/* Sole with a tread line */}
      <rect x={-15} y={7} width={72} height={7} rx={3.5} className={skin.sole} />
      <Line d="M-11 11.5 L52 11.5" cls="stroke-night-950" o={0.25} w={0.9} />
      {far && <path d={d} className={SHADOW} fillOpacity={0.3} />}
    </g>
  );
}

function Leg({ id, side, skin, pose }: { id: string; side: 'N' | 'F'; skin: SkinDef; pose: Limb3 }) {
  const far = side === 'F';
  const bare = skin.shorts;
  const shortsLen = Math.round(RIG.thigh * 0.76);
  return (
    <Joint id={`${id}-leg${side}-u`} at={far ? RIG.hipF : RIG.hipN} rotate={pose[0]}>
      {bare ? (
        <g>
          <Limb len={RIG.thigh} w0={44} w1={34} fill={SKIN} far={far} />
          {/* Shorts leg: hem band + stitch, side seam, fold lines */}
          <path d={capsule(shortsLen, 50, 44)} {...fillOf(skin)} />
          <path
            d={shadeStrip(shortsLen, 50, 44, 0.32)}
            className={SHADOW}
            fillOpacity={skin.hearts ? 0.22 : 0.4}
          />
          <rect x={-22.5} y={shortsLen - 4} width={45} height={9} rx={4} {...fillOf(skin)} />
          <rect
            x={-22.5}
            y={shortsLen - 4}
            width={45}
            height={9}
            rx={4}
            className={SHADOW}
            fillOpacity={0.22}
          />
          <Line d={`M-21 ${shortsLen - 1} L21 ${shortsLen - 1}`} cls={skin.bottomLine} o={0.55} w={0.9} />
          <Line d={`M3 4 L1 ${shortsLen - 6}`} cls={skin.bottomLine} o={0.4} w={1} />
          <Line
            d={`M12 ${shortsLen * 0.35} Q16 ${shortsLen * 0.55} 11 ${shortsLen * 0.75}`}
            cls={skin.bottomLine}
            o={0.35}
            w={1}
          />
          <Rim d={rimLine(shortsLen, 50, 44)} />
          {/* AO on the thigh under the shorts hem */}
          <ellipse cx={0} cy={shortsLen + 7} rx={17} ry={4} className={SHADOW} fillOpacity={0.25} />
          {far && <path d={capsule(shortsLen, 50, 44)} className={SHADOW} fillOpacity={0.3} />}
        </g>
      ) : (
        <g>
          <Limb len={RIG.thigh} w0={48} w1={38} fill={skin.bottom} far={far} />
          {/* Side pocket + crease line */}
          <Line d="M10 6 Q16 20 12 34" cls={skin.bottomLine} o={0.4} w={1.2} />
          <Line d={`M2 30 L0 ${RIG.thigh - 6}`} cls={skin.bottomLine} o={0.28} w={1} />
        </g>
      )}
      <Joint id={`${id}-leg${side}-l`} at={{ x: 0, y: RIG.thigh }} rotate={pose[1]}>
        {/* Knee joint disc */}
        <circle cx={0} cy={0} r={bare ? 17 : 19} className={bare ? SKIN : skin.bottom} />
        {far && <circle cx={0} cy={0} r={bare ? 17 : 19} className={SHADOW} fillOpacity={0.3} />}
        {bare ? (
          <g>
            <Limb len={RIG.shin} w0={32} w1={24} fill={SKIN} far={far} />
            {/* Calf curve + kneecap highlight */}
            <path
              d="M-15 14 Q-19 36 -12 60"
              className="fill-none stroke-story-shadow"
              strokeOpacity={0.18}
              strokeWidth={2}
            />
            <ellipse
              cx={5}
              cy={-2}
              rx={7}
              ry={5}
              className="fill-story-skin-hi"
              fillOpacity={far ? 0.15 : 0.45}
            />
            {/* Socks */}
            <rect x={-12.5} y={RIG.shin - 18} width={25} height={20} rx={6} className={skin.socks ?? SKIN} />
            <Line
              d={`M-12 ${RIG.shin - 15} L12 ${RIG.shin - 15}`}
              cls="stroke-story-charcoal-hi"
              o={0.6}
              w={1}
            />
            {far && (
              <rect
                x={-12.5}
                y={RIG.shin - 18}
                width={25}
                height={20}
                rx={6}
                className={SHADOW}
                fillOpacity={0.3}
              />
            )}
          </g>
        ) : (
          <g>
            <Limb len={RIG.shin} w0={36} w1={30} fill={skin.bottom} far={far} />
            <Line d={`M1 6 L0 ${RIG.shin - 12}`} cls={skin.bottomLine} o={0.28} w={1} />
            {/* Hem break over the shoe */}
            <path
              d={`M-15 ${RIG.shin - 4} Q0 ${RIG.shin + 4} 15 ${RIG.shin - 4}`}
              className={`fill-none ${skin.bottomLine}`}
              strokeOpacity={0.45}
              strokeWidth={1.4}
            />
            {skin.bottom === 'fill-story-jeans' && (
              <rect
                x={-15}
                y={RIG.shin - 12}
                width={30}
                height={7}
                rx={3}
                className="fill-story-jeans-hi"
                fillOpacity={0.35}
              />
            )}
          </g>
        )}
        {/* Knee folds: opacity follows the knee bend (armSolver's fold pass). */}
        <g id={`${id}-leg${side}-fold`} opacity={0}>
          {bare ? (
            <Line d="M-12 -4 Q-6 0 -12 5" cls="stroke-story-shadow" o={0.35} w={1.2} />
          ) : (
            <g>
              <Line d="M-18 -8 Q-8 -2 -17 6" cls={skin.bottomLine} o={0.5} w={1.4} />
              <Line d="M-17 6 Q-9 12 -15 18" cls={skin.bottomLine} o={0.35} w={1.2} />
              <Line d="M16 -10 Q9 -4 15 2" cls={skin.bottomLine} o={0.3} w={1.1} />
            </g>
          )}
        </g>
        <Joint id={`${id}-leg${side}-f`} at={{ x: 0, y: RIG.shin }} rotate={pose[2]}>
          <Shoe skin={skin} far={far} />
        </Joint>
      </Joint>
    </Joint>
  );
}

/* ------------------------------------------------------------------ torso */

/** One continuous torso: back, shoulder line, chest, waist taper, hips (facing +x). */
const TORSO =
  'M-30 8 C-36 -30 -40 -70 -40 -110 C-41 -140 -36 -168 -14 -180 C0 -188 22 -188 34 -178 C48 -166 50 -146 46 -126 C42 -106 34 -92 31 -76 C28 -60 30 -36 32 -18 C33 -6 30 4 28 8 Z';
/** Cel shadow along the back. */
const TORSO_SHADE =
  'M-30 8 C-36 -30 -40 -70 -40 -110 C-41 -140 -36 -168 -14 -180 L-6 -176 C-25 -163 -28 -140 -27 -110 C-27 -70 -23 -30 -17 8 Z';
/** Lit front edge (key light in front of the characters). */
const TORSO_FRONT =
  'M34 -178 C48 -166 50 -146 46 -126 C42 -106 34 -92 31 -76 C28 -60 30 -36 32 -18 L24 -18 C22 -40 22 -62 25 -80 C30 -100 38 -120 40 -146 C40 -160 34 -170 26 -180 Z';
const TORSO_RIM = 'M-31 4 C-37 -30 -40 -70 -40 -110 C-41 -140 -36 -166 -16 -179';

function TorsoDetail({ kind, s }: { kind: Skin; s: SkinDef }) {
  switch (kind) {
    case 'client':
      return (
        <g>
          {/* Side seam, chest pocket, placket + buttons */}
          <Line d="M-6 -150 C-8 -110 -6 -60 -4 4" cls="stroke-night-950" o={0.18} w={1.1} />
          <path
            d="M6 -142 L24 -143 L23 -124 Q15 -121 7 -124 Z"
            className="fill-none stroke-night-950"
            strokeOpacity={0.3}
            strokeWidth={1.1}
          />
          <Line
            d="M30 -164 C37 -140 35 -110 28 -80 C23 -52 23 -24 23 -8"
            cls="stroke-night-950"
            o={0.28}
            w={1.2}
          />
          {[-136, -112, -88, -62, -36].map((y, i) => (
            <circle
              key={y}
              cx={[33, 33, 29, 25.5, 24.5][i]}
              cy={y}
              r={1.9}
              className="fill-story-shirt-white"
              fillOpacity={0.8}
            />
          ))}
          {/* Shirt blousing over the belt */}
          <Line d="M22 -20 Q12 -15 2 -18" cls="stroke-night-950" o={0.25} w={1.1} />
          <Line d="M18 -30 Q10 -26 4 -29" cls="stroke-night-950" o={0.18} w={1} />
          {/* Belt + buckle */}
          <path d="M-32 -8 C-10 -6 12 -6 31.5 -9 L31 2 C12 4 -10 4 -31 2 Z" className="fill-story-leather" />
          <rect
            x={19}
            y={-10}
            width={12}
            height={13}
            rx={2}
            className="fill-none stroke-story-gold"
            strokeWidth={1.8}
          />
          {/* Collar band + collar point */}
          <path d="M-4 -183 Q12 -175 30 -183 L32 -176 Q12 -166 -6 -176 Z" className={s.top} />
          <path
            d="M-4 -183 Q12 -175 30 -183 L32 -176 Q12 -166 -6 -176 Z"
            className={SHADOW}
            fillOpacity={0.2}
          />
          <path d="M22 -181 L40 -168 L29 -160 Z" className={s.top} />
          <Line d="M22 -181 L40 -168 L29 -160" cls="stroke-night-950" o={0.35} w={1} />
          {/* Tie: knot, blade along the chest, stripe shadow, tip */}
          <path d="M30 -175 L42 -175 L40 -165 L33 -165 Z" className="fill-story-tie" />
          <path
            d="M33 -165 L41 -165 C46 -150 46 -128 40 -100 L36 -84 L30 -90 C33 -110 36 -140 33 -165 Z"
            className="fill-story-tie"
          />
          <path
            d="M33 -165 L36 -165 C38 -140 36 -112 32 -90 L30 -90 C33 -110 36 -140 33 -165 Z"
            className={SHADOW}
            fillOpacity={0.25}
          />
          {[0, 1, 2].map((k) => (
            <Line
              key={k}
              d={`M${36 + k * 0.5} ${-150 + k * 20} l6 -5`}
              cls="stroke-story-shirt-white"
              o={0.22}
              w={1.4}
            />
          ))}
          <Line d="M33 -165 L40 -165" cls="stroke-night-950" o={0.35} w={1} />
        </g>
      );
    case 'ops':
      return (
        <g>
          <Line d="M-6 -150 C-8 -110 -6 -60 -4 -16" cls="stroke-night-950" o={0.2} w={1.1} />
          {/* Soft front folds */}
          <Line d="M28 -70 Q16 -64 6 -68" cls="stroke-night-950" o={0.22} w={1.2} />
          <Line d="M30 -48 Q18 -42 10 -46" cls="stroke-night-950" o={0.16} w={1.1} />
          {/* Ribbed hem */}
          <path d="M-35 -18 C-10 -15 12 -15 32 -19 L31.5 -2 C12 1 -10 1 -33 -2 Z" className={s.top} />
          <path
            d="M-35 -18 C-10 -15 12 -15 32 -19 L31.5 -2 C12 1 -10 1 -33 -2 Z"
            className={SHADOW}
            fillOpacity={0.18}
          />
          {Array.from({ length: 12 }, (_, k) => -30 + k * 5.4).map((x) => (
            <Line key={x} d={`M${x} -15 L${x} -3`} cls="stroke-night-950" o={0.2} w={1} />
          ))}
          {/* Jeans waistband + rivet + belt loop */}
          <path d="M-31 -2 C-10 1 12 1 31 -2 L30 8 L-30 8 Z" className="fill-story-jeans" />
          <Line d="M-30 3 C-10 5.5 12 5.5 30 3" cls="stroke-story-jeans-hi" o={0.5} w={0.9} />
          <circle cx={24} cy={3} r={1.6} className="fill-story-gold" />
          <rect
            x={-14}
            y={-2}
            width={3}
            height={10}
            rx={1}
            className="fill-story-jeans-hi"
            fillOpacity={0.5}
          />
          {/* Ribbed crew collar */}
          <path d="M-4 -183 Q12 -173 30 -183 L31 -177 Q12 -166 -5 -177 Z" className={s.top} />
          <path
            d="M-4 -183 Q12 -173 30 -183 L31 -177 Q12 -166 -5 -177 Z"
            className={SHADOW}
            fillOpacity={0.25}
          />
        </g>
      );
    case 'dev':
      return (
        <g>
          {/* Black tee: shoulder seam, side seam, belly / lap folds */}
          <Line d="M-12 -178 Q0 -170 6 -160" cls={s.topLine} o={0.6} w={1} />
          <Line d="M-6 -150 C-8 -110 -6 -60 -4 -16" cls={s.topLine} o={0.55} w={1} />
          <Line d="M30 -62 Q18 -56 6 -60" cls={s.topLine} o={0.75} w={1.3} />
          <Line d="M31 -44 Q20 -38 9 -42" cls={s.topLine} o={0.6} w={1.2} />
          <Line d="M31 -30 Q24 -27 16 -29" cls={s.topLine} o={0.5} w={1.1} />
          <path
            d="M40 -140 Q34 -120 30 -100"
            className="fill-none stroke-story-charcoal"
            strokeWidth={6}
            strokeOpacity={0.5}
            strokeLinecap="round"
          />
          {/* Tee hem with a double stitch */}
          <path
            d="M-35 -18 C-10 -14 12 -14 32 -19 L32 -12 C12 -8 -10 -8 -34 -11 Z"
            className="fill-story-charcoal"
          />
          <Line d="M-34 -15 C-10 -11 12 -11 32 -16" cls={s.topLine} o={0.7} w={0.8} />
          {/* Shorts waistband + drawstring */}
          <path d="M-34 -11 C-10 -8 12 -8 32 -12 L31 0 C12 3 -10 3 -32 0 Z" className="fill-story-black" />
          <path
            d="M-33 -9 C-10 -6 12 -6 31.5 -10 L31.3 -4 C12 -1 -10 -1 -32.5 -3 Z"
            className="fill-story-charcoal"
          />
          <path
            d="M26 -5 Q29 4 26 12 M28 -5 Q33 3 31 13"
            className="fill-none stroke-story-charcoal-hi"
            strokeWidth={1.6}
            strokeLinecap="round"
          />
          {/* Ribbed crew neck */}
          <path d="M-4 -183 Q12 -173 30 -183 L31 -178 Q12 -167 -5 -178 Z" className="fill-story-charcoal" />
          <Line d="M-3 -180 Q12 -171 30 -180" cls={s.topLine} o={0.7} w={0.8} />
        </g>
      );
    case 'devMeeting':
      return (
        <g>
          {/* Shirt V + tie between the lapels */}
          <path d="M14 -182 L38 -178 L46 -148 L36 -116 L28 -150 Z" className="fill-story-shirt-white" />
          <path d="M14 -182 L22 -181 L30 -150 L28 -150 Z" className={SHADOW} fillOpacity={0.18} />
          <path d="M31 -176 L41 -176 L39 -167 L33 -167 Z" className="fill-story-tie" />
          <path
            d="M33 -167 L39 -167 C43 -150 42 -134 38 -118 L34 -122 C36 -138 36 -152 33 -167 Z"
            className="fill-story-tie"
          />
          {/* Notch lapels */}
          <path
            d="M12 -184 L28 -150 L35 -116 L26 -124 L20 -150 L14 -160 L6 -166 Z"
            className="fill-story-suit-hi"
          />
          <path
            d="M12 -184 L28 -150 L35 -116"
            className="fill-none stroke-story-shadow"
            strokeOpacity={0.35}
            strokeWidth={1.2}
          />
          <path
            d="M14 -160 L20 -158"
            className="fill-none stroke-story-shadow"
            strokeOpacity={0.5}
            strokeWidth={1.2}
          />
          {/* Breast pocket welt, buttons, side seam, waist fold, jacket hem */}
          <path d="M2 -138 L20 -140 L20 -136 L2 -134 Z" className="fill-story-suit-hi" />
          {[-100, -74].map((y, i) => (
            <circle key={y} cx={[34, 31][i]} cy={y} r={2.6} className="fill-story-charcoal" />
          ))}
          <Line d="M-8 -150 C-10 -110 -8 -60 -6 6" cls={s.topLine} o={0.45} w={1} />
          <Line d="M28 -56 Q18 -50 8 -54" cls={s.topLine} o={0.45} w={1.2} />
          <Line d="M-34 4 C-10 8 12 8 30 4" cls={s.topLine} o={0.5} w={1.2} />
        </g>
      );
  }
}

/** The waist cut between the spine segments and the overlap the upper part keeps below it. */
const CUT = RIG.spine.mid.y;
const CUT_OVERLAP = 18;

/**
 * The torso drawn as two parts of one garment (STORY.md "FULL BODY RIG"): the LOWER part (stomach,
 * waist, hips; on the lower spine) and the UPPER part (chest, shoulder line, collar, neck stub, the
 * breathing; on the upper spine). Both come from the same paths, clipped at the waist; the upper part
 * overlaps the cut so no seam opens at any lean.
 */
function TorsoPart({
  id,
  skin,
  kind,
  part,
}: {
  id: string;
  skin: SkinDef;
  kind: Skin;
  part: 'upper' | 'lower';
}) {
  const clip = `${id}-cut-${part}`;
  return (
    <>
      <defs>
        <clipPath id={clip}>
          {part === 'upper' ? (
            <rect x={-90} y={-260} width={180} height={260 + CUT + CUT_OVERLAP} />
          ) : (
            <rect x={-90} y={CUT - 4} width={180} height={120} />
          )}
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <Torso id={id} skin={skin} kind={kind} breath={part === 'upper'} />
      </g>
      {part === 'lower' && (
        // The stomach compresses when the body leans forward: front creases at the waist, deepened by
        // the arm solver's per-frame pass (lib/armSolver.ts) from the lean.
        <g id={`${id}-waist-fold`} opacity={0}>
          <path
            d={`M14 ${CUT + 4} Q24 ${CUT + 9} 33 ${CUT + 2}`}
            className="fill-none stroke-story-shadow"
            strokeWidth={2.2}
            strokeOpacity={0.55}
            strokeLinecap="round"
          />
          <path
            d={`M18 ${CUT + 12} Q26 ${CUT + 16} 32 ${CUT + 11}`}
            className="fill-none stroke-story-shadow"
            strokeWidth={1.6}
            strokeOpacity={0.4}
            strokeLinecap="round"
          />
        </g>
      )}
    </>
  );
}

function Torso({ id, skin, kind, breath }: { id: string; skin: SkinDef; kind: Skin; breath: boolean }) {
  return (
    <g id={breath ? `${id}-breath` : undefined}>
      {/* Neck stub: the head docks on its top. */}
      <rect x={RIG.neck.x - 13} y={RIG.neck.y} width={26} height={26} rx={9} className={SKIN} />
      <rect
        x={RIG.neck.x - 13}
        y={RIG.neck.y}
        width={9}
        height={26}
        rx={4}
        className={SHADOW}
        fillOpacity={0.2}
      />
      <ellipse cx={RIG.neck.x} cy={RIG.neck.y + 2} rx={13} ry={4.5} className={SHADOW} fillOpacity={0.38} />
      <path d={TORSO} className={skin.top} />
      <path d={TORSO} fill="url(#story-shade)" />
      <path d={TORSO_SHADE} className={SHADOW} fillOpacity={kind === 'dev' ? 0.4 : 0.24} />
      {/* Black on black: the lit front reads through a charcoal sheen, not flat black. */}
      {kind === 'dev' && <path d={TORSO_FRONT} className="fill-story-charcoal" fillOpacity={0.7} />}
      <TorsoDetail kind={kind} s={skin} />
      {/* AO under the chin / collar */}
      <ellipse cx={14} cy={-180} rx={18} ry={6} fill="url(#story-shadow)" opacity={0.5} />
      <Rim d={TORSO_RIM} o={0.6} w={1.8} />
    </g>
  );
}

/* ------------------------------------------------------------------ rig */

export interface RigProps {
  id: string;
  skin: Skin;
  hip: Pt;
  pose: Pose;
  /** Seated: draws a hip/seat mass (sinks into the chair). */
  seated?: boolean;
}

/**
 * A jointed human body WITHOUT its near arm. Joint ids: `${id}-root|torso|armF-u|…|legF-f`, each
 * with an idle `-i` twin. The near (right) arm is drawn by <RigNear> in the scene's `Near` layer,
 * above Pak's head (STORY.md: the right arm is always in front of the head and torso).
 */
export function Rig({ id, skin, hip, pose, seated = false }: RigProps) {
  const s = SKINS[skin];
  const [lower, upper] = spineRotations(pose.lean);
  return (
    <g transform={`translate(${hip.x} ${hip.y})`}>
      <g id={`${id}-root-i`}>
        <g id={`${id}-root`} transform={`rotate(${pose.root})`}>
          <Leg id={id} side="F" skin={s} pose={pose.legF} />
          {/* Hips / seat mass (sinks into the cushion when seated) */}
          <ellipse cx={-2} cy={seated ? 3 : -2} rx={seated ? 41 : 32} ry={seated ? 23 : 22} {...fillOf(s)} />
          <ellipse
            cx={-2}
            cy={seated ? 3 : -2}
            rx={seated ? 41 : 32}
            ry={seated ? 23 : 22}
            fill="url(#story-shade)"
          />
          {seated && (
            <path
              d="M-40 6 Q-2 30 38 8"
              className="fill-none stroke-story-shadow"
              strokeOpacity={0.3}
              strokeWidth={3}
            />
          )}
          <g id={`${id}-torso`} transform={`rotate(${lower})`}>
            <TorsoPart id={id} skin={s} kind={skin} part="lower" />
            <g transform={`translate(${MID.x} ${MID.y})`}>
              <g id={`${id}-chest`} transform={`rotate(${upper})`}>
                <g transform={`translate(${-MID.x} ${-MID.y})`}>
                  <Arm id={id} side="F" skin={s} pose={pose.armF} />
                  <TorsoPart id={id} skin={s} kind={skin} part="upper" />
                </g>
              </g>
            </g>
          </g>
          {/* Lap AO where the torso meets the thighs */}
          {seated && <ellipse cx={16} cy={2} rx={30} ry={8} fill="url(#story-shadow)" opacity={0.45} />}
          <Leg id={id} side="N" skin={s} pose={pose.legN} />
        </g>
      </g>
    </g>
  );
}

/** The near (right) arm of a rig, in a twin chain (`root-n > torso-near`) for the `Near` layer. */
export function RigNear({ id, skin, hip, pose }: Omit<RigProps, 'seated'>) {
  const s = SKINS[skin];
  const [lower, upper] = spineRotations(pose.lean);
  return (
    <g transform={`translate(${hip.x} ${hip.y})`}>
      <g id={`${id}-root-n-i`}>
        <g id={`${id}-root-n`} transform={`rotate(${pose.root})`}>
          <g id={`${id}-torso-near`} transform={`rotate(${lower})`}>
            <g transform={`translate(${MID.x} ${MID.y})`}>
              <g id={`${id}-chest-near`} transform={`rotate(${upper})`}>
                <g transform={`translate(${-MID.x} ${-MID.y})`}>
                  <Arm id={id} side="N" skin={s} pose={pose.armN} />
                </g>
              </g>
            </g>
          </g>
        </g>
      </g>
    </g>
  );
}
