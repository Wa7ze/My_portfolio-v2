import { gsap, MotionPathPlugin } from '../../lib/gsap';
import { GLIDE } from '../lib/glide';
import { arcCurve, flightRegistry } from '../lib/swervePath';
import { pakIds } from '../pak/PakHead';
import { NeonTextSign } from '../parts/neon';
import { ContactShadow, Glow, ServerRack, Storey } from '../parts/props';
import { armSet, armTo, registerArm, type TargetDef } from '../lib/armSolver';
import { handInit, headAt, makePose, Rig, RigNear, setPose } from '../parts/rig';
import { armIdle, breathe, typing } from '../parts/rooms';
import { FLOOR_Y, H, STAGE_IDS } from '../world';
import { SATELLITE_RX } from './s0-idea';
import type { StoryScene } from './types';

/**
 * Section 1, "Received" (0.12–0.28): tone 1 (grey / darker grey), lime neon, a signal sign.
 * A server room: one server with 4 ports (green LEDs). The signal leaves the satellite's dish (on the
 * slab above) and travels along ONE smooth curved arc into the server, emitting radio-wave rings,
 * with a faint dotted arc appearing just ahead of it and fading behind; the ports flash. The ops person (plain casual clothes, no accessories;
 * standing with a hip shift) holds a laptop on the far forearm. The head arrives along the line and
 * lands; "!" pops and the head nods. Arms (subtle): the other hand types slowly on the laptop; at the
 * "!" it pauses and lifts slightly off the keys, then resumes. Then the head moves on along the line.
 */
const ID = 's1';
const RIG_ID = `${ID}-ops`;
const HIP = { x: 800, y: FLOOR_Y - 12 - 230 };
const ROOT = 3;
const LEAN = -2;
const RACK = { x: 1060, top: 380, w: 200 } as const;
/** The far forearm carries the laptop: wrist target with a horizontal forearm. */
const CARRY = { x: 892, y: 530 };
const LAPTOP = { x: 836, y: CARRY.y - 14, w: 118 };
const DOCK = headAt(HIP, { root: ROOT, lean: LEAN });

const BODY = makePose({
  hip: HIP,
  root: ROOT,
  lean: LEAN,
  handN: { x: HIP.x + 18, y: HIP.y + 160 },
  handF: CARRY,
  footN: { x: HIP.x + 20, y: FLOOR_Y - 12 },
  footF: { x: HIP.x - 26, y: FLOOR_Y - 12 },
  kneeN: 1,
  kneeF: 1,
});

const KEYS = { x: 904, y: LAPTOP.y - 4, a: 8 };
const TARGETS: Record<'N' | 'F', Record<string, TargetDef>> = {
  N: {
    // Relaxed: hanging by the side (beyond reach → the arm is simply straight, never stretched).
    hang: { at: () => ({ x: HIP.x + 16, y: HIP.y + 200, a: 92 }) },
    keys: { at: () => KEYS, contact: true },
    pause: { at: () => ({ x: KEYS.x - 4, y: KEYS.y - 18, a: 2 }) },
  },
  // The laptop rests on this forearm the whole time.
  F: { carry: { at: () => ({ ...CARRY, a: 0 }), contact: true } },
};

const SIGNAL_FROM = { x: SATELLITE_RX.x, y: SATELLITE_RX.y - H };
const SIGNAL_TO = { x: RACK.x + RACK.w / 2, y: RACK.top + 12 };

function DistantRacks() {
  const racks = [120, 250, 380];
  return (
    <g>
      <Glow cx={900} cy={60} rx={800} ry={460} color="green" opacity={0.22} />
      {racks.map((x) => (
        <g key={x}>
          <rect x={x} y={420} width={100} height={420} rx={8} className="fill-night-800" />
          {Array.from({ length: 7 }, (_, i) => (
            <circle key={i} cx={x + 78} cy={450 + i * 50} r={3} className="fill-ok" opacity={0.5} />
          ))}
        </g>
      ))}
    </g>
  );
}

function Laptop() {
  // Resting on the far forearm, lid open toward the ops person.
  const { x, y, w } = LAPTOP;
  return (
    <g data-focal>
      <path
        data-nofocal
        id={`${ID}-laptop-light`}
        d={`M${x + w - 6} ${y - 4} L${x - 40} ${y - 130} L${x - 40} ${y - 20} Z`}
        className="fill-ok"
        fillOpacity={0.09}
      />
      <rect
        x={x}
        y={y}
        width={w}
        height={10}
        rx={4}
        className="fill-night-600 stroke-cyan"
        strokeOpacity={0.3}
      />
      <g transform={`rotate(-14 ${x + w - 6} ${y})`}>
        <rect x={x + w - 14} y={y - 82} width={12} height={84} rx={4} className="fill-night-600" />
        <rect x={x + w - 16} y={y - 78} width={4} height={74} rx={2} className="fill-ok" fillOpacity={0.8} />
      </g>
    </g>
  );
}

/** Rings emitted along the arc (each = 3 concentric wave arcs facing the travel direction). */
const RINGS = 12;
/** Dotted-lead windows relative to the pulse (path units): [from, to, mask opacity]. */
const LEAD: [number, number, number][] = [
  [-140, 0, 0.5],
  [0, 200, 1],
  [200, 320, 0.4],
];

const waveArc = (r: number) => {
  const a = (50 * Math.PI) / 180;
  return `M${r * Math.cos(-a)} ${r * Math.sin(-a)} A${r} ${r} 0 0 1 ${r * Math.cos(a)} ${r * Math.sin(a)}`;
};

function Signal() {
  return (
    <g>
      {/* The dotted arc, shown only through the windows round the pulse (mask). */}
      <mask id={`${ID}-lead-mask`} maskUnits="userSpaceOnUse" x={-1400} y={-600} width={4700} height={1800}>
        {LEAD.map(([a, b, op], i) => (
          <path
            key={i}
            id={`${ID}-lead-${i}`}
            className="stroke-ink"
            strokeOpacity={op}
            strokeWidth={18}
            fill="none"
            strokeDasharray="0 1"
            data-window={`${a} ${b}`}
          />
        ))}
      </mask>
      <g id={`${ID}-lead`} opacity={0}>
        <path
          id={`${ID}-lead-path`}
          mask={`url(#${ID}-lead-mask)`}
          className="stroke-ok"
          strokeWidth={3}
          strokeLinecap="round"
          strokeDasharray="0.1 11"
          fill="none"
        />
      </g>
      {Array.from({ length: RINGS }, (_, k) => (
        <g key={k} id={`${ID}-ring-pos-${k}`}>
          <g id={`${ID}-ring-${k}`} opacity={0}>
            {[14, 22, 30].map((r, i) => (
              <path
                key={r}
                d={waveArc(r)}
                className="stroke-ok"
                strokeOpacity={1 - i * 0.25}
                strokeWidth={2.6 - i * 0.5}
                strokeLinecap="round"
                fill="none"
              />
            ))}
          </g>
        </g>
      ))}
      <g id={`${ID}-signal`} opacity={0}>
        <Glow cx={0} cy={0} rx={60} color="green" />
        <circle r={12} className="fill-ok" fillOpacity={0.45} />
        <circle r={7} className="fill-ok" />
        <circle r={3.2} className="fill-ink" />
      </g>
    </g>
  );
}

export const s1Received: StoryScene = {
  id: ID,
  sections: ['about'],
  range: [0.12, 0.28],
  tone: 1,
  neon: 'lime',
  role: 'ops',
  dock: DOCK,
  head: { arrive: 0.155, depart: 0.238 },
  layers: {
    Bg: () => (
      <g>
        <DistantRacks />
        <NeonTextSign
          id={`${ID}-sign`}
          lines={['REQUEST', 'RECEIVED']}
          icon="signal"
          neon="lime"
          x={1150}
          y={290}
          scale={0.85}
        />
      </g>
    ),
    Mid: () => (
      <Storey ceiling="cyan" ceilingFlicker={61}>
        {[0, 1, 2, 3].map((i) => (
          <path
            key={i}
            d={`M${RACK.x + RACK.w} ${RACK.top + 100 + i * 58} C${RACK.x + RACK.w + 40 + i * 10} ${RACK.top + 130 + i * 58} ${RACK.x + RACK.w + 30 + i * 12} ${FLOOR_Y - 40} ${RACK.x + RACK.w + 60 + i * 14} ${FLOOR_Y}`}
            className={i % 2 ? 'stroke-ok' : 'stroke-night-600'}
            strokeOpacity={i % 2 ? 0.35 : 1}
            strokeWidth={6}
            fill="none"
          />
        ))}
        <g data-focal>
          <ServerRack id={`${ID}-rack`} x={RACK.x} top={RACK.top} w={RACK.w} />
          {/* The server processes the request while the ops person types (scrubbed progress). */}
          <rect
            x={RACK.x + 18}
            y={RACK.top + 52}
            width={RACK.w - 36}
            height={4}
            rx={2}
            className="fill-night-700"
          />
          <rect
            id={`${ID}-proc`}
            x={RACK.x + 18}
            y={RACK.top + 52}
            width={RACK.w - 36}
            height={4}
            rx={2}
            className="fill-ok"
            fillOpacity={0.85}
          />
        </g>
        <ContactShadow cx={HIP.x} rx={90} ry={12} />
        <g data-focal>
          <Rig id={RIG_ID} skin="ops" hip={HIP} pose={BODY} />
        </g>
        <Laptop />
      </Storey>
    ),
    // The typing (near / right) arm is drawn in front of Pak's head.
    Near: () => <RigNear id={RIG_ID} skin="ops" hip={HIP} pose={BODY} />,
    Top: () => <Signal />,
  },
  build: (tl, range, { reduced, safe, flightAmp }) => {
    setPose(RIG_ID, BODY);
    registerArm(RIG_ID, 'N', HIP, TARGETS.N, 'hang');
    registerArm(RIG_ID, 'F', HIP, TARGETS.F, 'carry');
    handInit(RIG_ID, 'N', 'rest');
    handInit(RIG_ID, 'F', 'rest');
    const pak = pakIds(STAGE_IDS.head);
    const flashes = [0, 1, 2, 3].map((i) => `#${ID}-rack-flash-${i}`);
    if (reduced) {
      tl.set(pak.exclaim, { opacity: 1, scale: 1 }, range[0]);
      tl.set(pak.exclaim, { opacity: 0 }, range[1]);
      armSet(tl, RIG_ID, 'N', 'keys', range[0]);
      armSet(tl, RIG_ID, 'N', 'hang', range[1]);
      return;
    }
    // Signal: satellite dish → server along ONE smooth arc (0.108–0.170, ≈ 1.9 vh of scroll).
    const signal = `#${ID}-signal`;
    const s0 = 0.108;
    const s1 = 0.17;
    const T = s1 - s0;
    const curve = arcCurve(SIGNAL_FROM, SIGNAL_TO, {
      bulge: flightAmp * 0.68,
      side: -1,
      min: safe.min,
      max: safe.max,
    });
    flightRegistry.signal = curve.d;
    const raw = MotionPathPlugin.getRawPath(curve.d);
    MotionPathPlugin.cacheRawPathMeasurements(raw);
    const L = curve.total;
    const glide = gsap.parseEase(GLIDE);
    // The dotted lead + its mask windows share the arc.
    document.getElementById(`${ID}-lead-path`)?.setAttribute('d', curve.d);
    const lead = LEAD.map((w, i) => {
      const el = document.getElementById(`${ID}-lead-${i}`);
      el?.setAttribute('d', curve.d);
      el?.setAttribute('stroke-dasharray', `${w[1] - w[0]} ${L * 3}`);
      return el;
    });
    const setLead = (d: number) =>
      lead.forEach((el, i) => el?.setAttribute('stroke-dashoffset', String(-(d + (LEAD[i]?.[0] ?? 0)))));
    setLead(0);
    gsap.set(signal, { x: SIGNAL_FROM.x, y: SIGNAL_FROM.y, svgOrigin: '0 0' });
    gsap.set(`#${ID}-proc`, {
      svgOrigin: `${RACK.x + 18} ${RACK.top + 54}`,
      scaleX: reduced ? 1 : 0,
    });
    tl.fromTo(
      signal,
      { opacity: 0, scale: 0.3 },
      { opacity: 1, scale: 1, duration: 0.004, ease: 'power2.out', immediateRender: false },
      s0,
    );
    tl.to(`#${ID}-lead`, { opacity: 0.85, duration: 0.004 }, s0);
    tl.to(
      signal,
      {
        motionPath: { path: curve.d },
        duration: T,
        ease: GLIDE,
        onUpdate(this: gsap.core.Tween) {
          setLead(this.ratio * L);
        },
      },
      s0,
    );
    // Radio-wave rings: spawned along the arc at the pulse's position, growing and fading.
    for (let k = 0; k < RINGS; k++) {
      const tk = s0 + ((k + 0.4) / RINGS) * T * 0.94;
      const p = MotionPathPlugin.getPositionOnPath(raw, glide((tk - s0) / T), true) as {
        x: number;
        y: number;
        angle: number;
      };
      gsap.set(`#${ID}-ring-pos-${k}`, { x: p.x, y: p.y, rotation: p.angle, svgOrigin: '0 0' });
      const ring = `#${ID}-ring-${k}`;
      gsap.set(ring, { svgOrigin: '0 0' });
      tl.fromTo(
        ring,
        { opacity: 0, scale: 0.3 },
        { opacity: 0.9, scale: 0.55, duration: 0.0015, ease: 'power2.out', immediateRender: false },
        tk,
      );
      tl.to(ring, { opacity: 0, scale: 2.4, duration: 0.0125, ease: 'sine.out' }, tk + 0.0015);
    }
    tl.to(`#${ID}-lead`, { opacity: 0, duration: 0.006, ease: 'sine.in' }, s1 - 0.002);
    tl.to(signal, { opacity: 0, scale: 1.8, duration: 0.005, ease: 'power2.out' }, s1);
    flashes.forEach((f, i) => {
      tl.to(f, { opacity: 1, duration: 0.003, ease: 'power2.out' }, s1 + i * 0.0025);
      tl.to(f, { opacity: 0, duration: 0.012, ease: 'power2.in' }, s1 + 0.003 + i * 0.0025);
    });

    // The head lands (0.155) → the free hand goes to the laptop keys.
    armTo(tl, RIG_ID, 'N', 'keys', 0.158, 0.014, { lift: 10 });

    // "!" + a small surprised pause: the typing hand lifts slightly off the keys, then resumes.
    const e0 = 0.176;
    gsap.set(pak.exclaim, { scale: 0 });
    tl.to(pak.exclaim, { opacity: 1, scale: 1, duration: 0.006, ease: 'back.out(3)' }, e0);
    tl.to(pak.eyes, { scale: 1.25, duration: 0.004, ease: 'power2.out' }, e0);
    tl.to(pak.mouthO, { opacity: 1, duration: 0.003 }, e0);
    armTo(tl, RIG_ID, 'N', 'pause', e0 + 0.001, 0.007, { ease: 'power2.out' });
    // The nod (inner tilt group: the head stays on the line).
    const n0 = 0.182;
    for (let k = 0; k < 2; k++) {
      tl.to(pak.tilt, { y: 8, scaleY: 0.96, duration: 0.005, ease: 'sine.inOut' }, n0 + k * 0.01);
      tl.to(pak.tilt, { y: 0, scaleY: 1, duration: 0.005, ease: 'sine.inOut' }, n0 + k * 0.01 + 0.005);
    }
    tl.to(pak.mouthO, { opacity: 0, duration: 0.003 }, 0.196);
    tl.to(pak.eyes, { scale: 1, duration: 0.006, ease: 'sine.inOut' }, 0.196);
    tl.to(pak.exclaim, { opacity: 0, scale: 0.5, duration: 0.006, ease: 'power2.in' }, 0.2);
    armTo(tl, RIG_ID, 'N', 'keys', 0.2, 0.008);
    // While he types, the server works through the request (a progress bar on the rack's display).
    tl.fromTo(
      `#${ID}-proc`,
      { scaleX: 0 },
      { scaleX: 1, duration: 0.036, ease: 'sine.inOut', immediateRender: false },
      0.2,
    );
    // The head leaves (0.238) → the hand drops back to the side.
    armTo(tl, RIG_ID, 'N', 'hang', 0.242, 0.016, { lift: 6 });
  },
  idle: () => [
    ...[0, 1, 2, 3].map((i) =>
      gsap.to(`#${ID}-rack-led-${i}`, {
        opacity: 0.3,
        duration: 0.35 + i * 0.13,
        ease: 'steps(1)',
        repeat: -1,
        yoyo: true,
        delay: i * 0.2,
      }),
    ),
    breathe(RIG_ID, 2.3),
    gsap.to(`#${ID}-laptop-light`, {
      opacity: 0.6,
      duration: 0.12,
      ease: 'steps(1)',
      repeat: -1,
      yoyo: true,
      repeatDelay: 1.9,
    }),
  ],
  channels: () => [...armIdle(RIG_ID, 0.3), ...typing(RIG_ID, 'N', [0.204, 0.236])],
};
