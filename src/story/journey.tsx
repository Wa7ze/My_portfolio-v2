import { gsap, MotionPathPlugin } from '../lib/gsap';
import { setGroundView } from '../lib/ground';
import { fractionAt, type Curve } from './lib/curve';
import { curveSampler, flightCurve, guideLine, lineSeed } from './lib/guideLine';
import { GLIDE } from './lib/glide';
import { PAK, PakHead, pakIds } from './pak/PakHead';
import { setYaw, yawIds, yawVars } from './pak/sprites';
import type { HeadPoint, Role, StoryScene } from './scenes/types';
import { currentFrame, setFrameListener } from './layout';
import { setActiveScene } from './lib/sceneWindow';
import { H, PARALLAX, sceneOrigin, STAGE_IDS, type LayerName, type Pt } from './world';

/*
 * The journey (STORY.md "Pak's head and the guiding line"): ONE guiding line `<path id="guide-line">`
 * that passes EXACTLY through every head point (the neck spot where the head sits), the ONE head
 * (#pak), and the camera (vertical pan).
 *
 * The line is new on every visit (lib/guideLine.ts): it only ever flows DOWN the page, meandering in
 * broad seeded bends, and ends at the last body. Going down, Pak rides it. Going up, he leaves it and
 * FLIES a free path of his own (swoops, banking, a little overshoot, now and then a loop) back to the
 * same neck points. Both paths are functions of the same scrubbed trip progress; how much he flies (w)
 * follows the direction story time moves in, eased over BLEND seconds, so a switch mid-trip glides
 * from one path to the other. The travelled line stays lit up to the furthest point reached.
 */

function get<T>(arr: readonly T[], i: number): T {
  const v = arr[i];
  if (v === undefined) throw new Error(`journey: no entry ${i}`);
  return v;
}

/** Max head tilt while riding the line; banking while flying goes further. */
export const MAX_TILT = 12;
export const FLY_TILT = 25;
/** How long a direction switch takes to move Pak between the line and his flight (seconds). */
const BLEND = 0.35;

/**
 * Pak's turn (the 3D sprites' yaw, pak/sprites.ts). Docked, he faces the role's resting angle: the
 * client looks out at the viewer, the ops person and the developer turn toward the server / the main
 * monitor (screen right in the story frame; RTL mirrors it with the stage). Travelling, he turns
 * toward where he is heading, stepped to the rendered angles.
 */
const REST_YAW: Record<Role, number> = { client: 0, ops: 15, dev: 30 };
export const restYaw = (s: StoryScene): number => REST_YAW[s.role];
/** The yaw for a heading (degrees, 0 = heading screen right). */
export function travelYaw(angle: number): number {
  const c = Math.cos((angle * Math.PI) / 180);
  return c > 0.75 ? 30 : c > 0.3 ? 15 : c < -0.75 ? -30 : c < -0.3 ? -15 : 0;
}

/**
 * The head's tilt for a path direction (degrees): leaning into the slope, strongest at 45°, level on
 * a horizontal run and on a vertical one. Continuous in the angle, so a line that turns through the
 * vertical never snaps the head from one side to the other.
 */
export function bankFor(angle: number, max: number): number {
  const s = Math.sin((2 * angle * Math.PI) / 180);
  return max * Math.max(-1, Math.min(1, 1.5 * s));
}

export interface StopInfo {
  /** World position (= a point on the line). */
  pt: Pt;
  tilt: number;
  /** Fraction of the line length at this point. */
  f: number;
}

export interface JourneyGeometry {
  curve: Curve;
  safe: { min: number; max: number };
  /** `${sceneIndex}:${key}` → stop. */
  stops: Map<string, StopInfo>;
  /** Pak's free flight per trip (index of the upper scene): u = 0 at its depart stop, 1 at the next dock. */
  flights: Map<number, Curve>;
  /** The visit's seed and the attempt that passed validation (lib/guideLine.ts). */
  seed: number;
  attempt: number;
  /** Vertical ranges where the line follows a neck arc (may rise a little there). */
  arcs: [number, number][];
  /** Per floor gap: its bend count and opening side (debug, checks). */
  floors: { bends: number; side: number; tame: boolean }[];
}

const stopsOf = (s: StoryScene): readonly { key: string; at: HeadPoint }[] =>
  s.stops ?? [{ key: 'dock', at: s.dock }];

export function journeyGeometry(
  scenes: readonly StoryScene[],
  safe: { min: number; max: number },
  seed: number = lineSeed(),
): JourneyGeometry {
  const line = guideLine(
    scenes.map((s, i) => {
      const oy = sceneOrigin(i);
      return {
        stops: stopsOf(s).map(({ key, at }) => ({
          key: `${i}:${key}`,
          pt: { x: at.x, y: oy + at.y },
          tilt: at.tilt ?? 0,
        })),
      };
    }),
    safe,
    seed,
  );
  const stops = new Map<string, StopInfo>();
  for (const k of line.keyed)
    stops.set(k.key, { pt: get(line.points, k.idx), tilt: k.tilt, f: fractionAt(line.curve, k.idx) });
  const flights = new Map<number, Curve>();
  scenes.forEach((s, i) => {
    if (!scenes[i + 1]) return;
    const a = stops.get(`${i}:${s.depart ?? 'dock'}`);
    const b = stops.get(`${i + 1}:dock`);
    if (a && b) flights.set(i, flightCurve(a.pt, b.pt, safe, line.seed + i * 977));
  });
  return {
    curve: line.curve,
    safe,
    stops,
    flights,
    seed: line.seed,
    attempt: line.attempt,
    arcs: line.arcs,
    floors: line.floors,
  };
}

/** Geometry of the last build, for the ?debug tooling and checks. */
export const journeyDebug: { geo: JourneyGeometry | null } = { geo: null };

/* ------------------------------------------------------------------ render */

/** Default safe range for the first paint (1920×1080 desktop); the build replaces the path. */
const FIRST_PAINT_SAFE = { min: -470, max: 1230 };

/**
 * The guiding line (drawn BEHIND the scene mid layers): a white-hot neon tube (STORY.md "Neon city"):
 * a near-white core with a faint cyan halo and a fainter, wider hot-pink one. Dashed ahead of the head;
 * solid and glowing on the part already travelled (dash offsets driven by the timeline).
 */
export function GuideLine({ scenes }: { scenes: readonly StoryScene[] }) {
  const geo = journeyGeometry(scenes, FIRST_PAINT_SAFE);
  const total = geo.curve.total;
  const travelled = {
    d: geo.curve.d,
    fill: 'none',
    strokeLinecap: 'round' as const,
    strokeDasharray: `${total} ${total}`,
    strokeDashoffset: total,
  };
  return (
    <g id={STAGE_IDS.line}>
      <path
        id={STAGE_IDS.guideLine}
        d={geo.curve.d}
        fill="none"
        className="stroke-tube-cyan"
        strokeOpacity={0.45}
        strokeWidth={2.5}
        strokeDasharray="10 12"
        strokeLinecap="round"
      />
      <path
        id={STAGE_IDS.guideHalo}
        {...travelled}
        className="stroke-halo-pink"
        strokeOpacity={0.12}
        strokeWidth={22}
      />
      <path
        id={STAGE_IDS.guideGlow}
        {...travelled}
        className="stroke-halo-cyan"
        strokeOpacity={0.3}
        strokeWidth={9}
      />
      <path id={STAGE_IDS.guideTravelled} {...travelled} className="stroke-tube-cyan" strokeWidth={3.2} />
    </g>
  );
}

/** The one travelling head (drawn above the scene mid layers). */
export function TravellingHead({ scenes }: { scenes: readonly StoryScene[] }) {
  return (
    <g id={STAGE_IDS.journey}>
      <PakHead id={STAGE_IDS.head} glasses={scenes[0]?.role === 'client'} />
    </g>
  );
}

/* ------------------------------------------------------------------ camera */

type Camera = (y: number) => void;

/** Background visibility by camera distance: 1 when centred, 0 by ~one floor away (tone cross-fade). */
function bgOpacity(distance: number): number {
  const t = Math.min(1, Math.max(0, (distance / H - 0.3) / 0.65));
  return 1 - t * t * (3 - 2 * t);
}

const factor = (layer: LayerName) =>
  layer === 'bg' ? PARALLAX.bg : layer === 'fg' ? PARALLAX.fg : PARALLAX.mid;

/**
 * Applies a camera y (world) to every band: bg 0.6×, mid/top 1×, fg 1.2× vertical parallax.
 * COMPOSITED (STORY.md "Performance budget"): each band is its own layer and the camera writes ONE
 * CSS transform per band (px = world units × parallax × the layout's px per unit, snapped to device
 * pixels), plus the bg bands' tone cross-fade as CSS opacity: panning never repaints the art.
 * The camera also moves the render window (lib/sceneWindow.ts) with the floor it is on.
 */
export function makeCamera(scenes: readonly StoryScene[]): Camera {
  const bands = [...document.querySelectorAll<HTMLElement>('[data-band]')].map((el) => {
    const scene = el.dataset.scene;
    const index = scene ? scenes.findIndex((s) => s.id === scene) : -1;
    return {
      el,
      k: Number(el.dataset.band) || 0,
      // Only the bg bands fade with camera distance.
      origin: index >= 0 && el.dataset.fade !== undefined ? sceneOrigin(index) : null,
      tf: '',
      op: '',
    };
  });
  let last = 0;
  // The gravity-grid ground paints each floor's tone and pans its grid with the walls (lib/ground.ts).
  setGroundView({ tones: scenes.map((s) => s.tone) });
  const apply = (y: number) => {
    last = y;
    const frame = currentFrame();
    const ppu = frame?.pxPerUnit ?? 1;
    const dpr = window.devicePixelRatio || 1;
    // The grid pans with the bg bands, so it gets the camera snapped exactly as they are: the two move
    // in lockstep, and the ground stops redrawing when the walls stop (a smoothed scroll keeps creeping
    // by sub-pixel amounts long after the wheel).
    const bgStep = PARALLAX.bg * ppu * dpr;
    const camY = bgStep > 0 ? -Math.round(-y * bgStep) / bgStep : y;
    setGroundView({ camY, ppu, cy: frame ? (frame.area.y0 + frame.area.y1) / 2 : window.innerHeight / 2 });
    for (const b of bands) {
      if (b.k === 0) continue;
      const px = Math.round(-y * b.k * ppu * dpr) / dpr;
      const tf = `translate3d(0,${px}px,0)`;
      if (tf !== b.tf) {
        b.tf = tf;
        b.el.style.transform = tf;
      }
      if (b.origin !== null) {
        const op = bgOpacity(Math.abs(b.origin - y)).toFixed(3);
        if (op !== b.op) {
          b.op = op;
          b.el.style.opacity = op;
        }
      }
    }
    setActiveScene(Math.max(0, Math.min(scenes.length - 1, Math.round(y / H))));
  };
  // The px per unit changes with the layout (resize, locale): re-apply the current camera.
  setFrameListener(() => apply(last));
  return apply;
}

/** Initial layer transform (camera at 0), so the first paint is already right. */
export function initialLayerTransform(index: number, layer: LayerName) {
  return `translate(0 ${sceneOrigin(index) * factor(layer)})`;
}

/* ------------------------------------------------------------------ timeline */

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const lerpPt = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** Blends a trip's path tilt in from the start stop's tilt and out into the end stop's. */
const endTilt = (tilt0: number, tilt1: number, path: number, r: number) => {
  const a = tilt0 + (path - tilt0) * smooth(0, 0.15, r);
  return a + (tilt1 - a) * smooth(0.85, 1, r);
};

export interface JourneyBuild {
  geo: JourneyGeometry;
  /** Per-scene helper: slide the head along the line between two of its stops. */
  slideHead: (
    sceneIndex: number,
  ) => (from: string, to: string, at: number, duration: number, ease: string) => void;
  /** Starts the direction watcher (time-based: flying vs riding); returns its stop. */
  startFlight: () => () => void;
}

export function buildJourney(
  tl: gsap.core.Timeline,
  scenes: readonly StoryScene[],
  reduced: boolean,
  safe: { min: number; max: number },
): JourneyBuild {
  const geo = journeyGeometry(scenes, safe);
  journeyDebug.geo = geo;
  const pak = pakIds(STAGE_IDS.head);
  const total = geo.curve.total;
  const lines = [`#${STAGE_IDS.guideTravelled}`, `#${STAGE_IDS.guideGlow}`, `#${STAGE_IDS.guideHalo}`];
  // The path geometry depends on the viewport: write it before anything measures it.
  for (const id of [
    STAGE_IDS.guideLine,
    STAGE_IDS.guideTravelled,
    STAGE_IDS.guideGlow,
    STAGE_IDS.guideHalo,
  ]) {
    document.getElementById(id)?.setAttribute('d', geo.curve.d);
  }
  gsap.set(lines, { attr: { 'stroke-dasharray': `${total} ${total}` }, strokeDashoffset: total });
  const offsetAt = (f: number) => total * (1 - f);
  const camera = makeCamera(scenes);
  const cam = { y: 0 };
  const applyCam = () => camera(cam.y);
  const stop = (i: number, key: string) => {
    const s = geo.stops.get(`${i}:${key}`);
    if (!s) throw new Error(`journey: scene ${i} has no stop "${key}"`);
    return s;
  };

  // Origins for every transformed group of the head (local coordinates).
  gsap.set(pak.root, { svgOrigin: PAK.origin.centre });
  gsap.set([pak.squash, pak.tilt], { svgOrigin: PAK.origin.bottom });
  gsap.set(pak.speed, { svgOrigin: PAK.origin.centre });
  gsap.set([pak.eyes, pak.blink, pak.glasses, pak.brows, pak.relieved], { svgOrigin: PAK.origin.eyes });
  gsap.set(pak.headset, { svgOrigin: PAK.origin.centre });
  gsap.set(pak.exclaim, { svgOrigin: PAK.origin.exclaim });
  gsap.set([pak.smile, pak.talk], { svgOrigin: PAK.origin.mouth });
  gsap.set(pak.mouthO, { svgOrigin: PAK.mouthO });
  gsap.set(pak.antenna, { svgOrigin: PAK.origin.antenna });

  const raw = MotionPathPlugin.getRawPath(`#${STAGE_IDS.guideLine}`);
  MotionPathPlugin.cacheRawPathMeasurements(raw);
  // Start exactly where the line's own parameterisation puts the first stop (what every tween uses).
  const s0 = stop(0, 'dock');
  const p0 = MotionPathPlugin.getPositionOnPath(raw, s0.f) as { x: number; y: number };
  gsap.set(pak.root, { x: p0.x, y: p0.y, rotation: s0.tilt });
  gsap.set(pak.pupils, { x: 2 });
  camera(0);
  const setTilt = gsap.quickSetter(pak.root, 'rotation') as (v: number) => void;
  const yi = yawIds(STAGE_IDS.head);
  let turned: number | null = null;
  /** Turns the travelling head (only writes when the angle changes). */
  const turnTo = (yaw: number) => {
    if (yaw === turned) return;
    turned = yaw;
    const v = yawVars(yaw);
    gsap.set(yi.frames, { opacity: 0 });
    gsap.set(yi.frame(v.index), { opacity: 1 });
    gsap.set(yi.face, v.face);
    gsap.set(yi.cap, v.cap);
  };
  turnTo(restYaw(scenes[0] as StoryScene));

  /** Moves the head along the line from fraction f0 to f1, blending its tilt in and out. */
  const along = (
    f0: number,
    f1: number,
    tilt0: number,
    tilt1: number,
    t: number,
    d: number,
    ease: string,
  ) => {
    tl.to(
      pak.root,
      {
        motionPath: { path: `#${STAGE_IDS.guideLine}`, start: f0, end: f1 },
        duration: d,
        ease,
        onUpdate(this: gsap.core.Tween) {
          const r = this.ratio;
          const p = MotionPathPlugin.getPositionOnPath(raw, f0 + (f1 - f0) * r, true) as { angle: number };
          setTilt(endTilt(tilt0, tilt1, bankFor(p.angle, MAX_TILT), r));
        },
      },
      t,
    );
  };

  /* ---- Trips: riding down the line (D) or flying up (U), blended by w. */
  interface Trip {
    from: StopInfo;
    to: StopInfo;
    fly: ReturnType<typeof curveSampler>;
    yaw: { from: number; to: number };
  }
  /** How much Pak is flying (0 riding the line, 1 flying), eased toward the direction of story time. */
  let w = 0;
  /** The trip the timeline last placed the head on, and where (re-placed when w moves). */
  let active: { trip: Trip; r: number } | null = null;
  /** Furthest line fraction reached this visit: the travelled glow never un-draws. */
  let furthest = 0;
  const setX = gsap.quickSetter(pak.root, 'x') as (v: number) => void;
  const setY = gsap.quickSetter(pak.root, 'y') as (v: number) => void;
  const setFace = gsap.quickSetter([pak.fly, pak.flyBytes], 'opacity') as (v: number) => void;
  const setDash = gsap.quickSetter(lines, 'strokeDashoffset') as (v: number) => void;
  let face = 0;
  const place = (trip: Trip, r: number) => {
    const f = trip.from.f + (trip.to.f - trip.from.f) * r;
    const d = MotionPathPlugin.getPositionOnPath(raw, f, true) as { x: number; y: number; angle: number };
    const k = smooth(0, 1, w);
    let x = d.x;
    let y = d.y;
    let tilt = bankFor(d.angle, MAX_TILT);
    let heading = d.angle;
    if (k > 0) {
      const u = trip.fly(r);
      x += (u.x - d.x) * k;
      y += (u.y - d.y) * k;
      tilt += (bankFor(u.angle, FLY_TILT) - tilt) * k;
      // Flying up runs the flight backwards: he heads against its direction.
      if (k > 0.5) heading = u.angle + 180;
    }
    setX(x);
    setY(y);
    setTilt(endTilt(trip.from.tilt, trip.to.tilt, tilt, r));
    // The turn: the resting angles at both ends, the heading in between.
    turnTo(r < 0.06 ? trip.yaw.from : r > 0.94 ? trip.yaw.to : travelYaw(heading));
    // The flying face only in the air (never docked).
    const fv = k * smooth(0, 0.06, r) * (1 - smooth(0.94, 1, r));
    if (Math.abs(fv - face) > 1e-3 || (fv === 0 && face !== 0)) {
      face = fv;
      setFace(fv);
    }
    if (f > furthest) {
      furthest = f;
      setDash(offsetAt(f));
    }
  };

  const slideHead = (i: number) => (from: string, to: string, t: number, d: number, ease: string) => {
    const a = stop(i, from);
    const b = stop(i, to);
    if (reduced) {
      tl.set(pak.root, { x: b.pt.x, y: b.pt.y, rotation: b.tilt }, t + d);
      return;
    }
    along(a.f, b.f, a.tilt, b.tilt, t, d, ease);
  };

  if (reduced) {
    // Static key frames: at each section start the camera cuts to the floor and the head sits docked.
    scenes.forEach((s, i) => {
      if (i === 0) return;
      const t = s.range[0];
      const d = stop(i, 'dock');
      tl.set(cam, { y: sceneOrigin(i), onUpdate: applyCam }, t);
      tl.set(pak.root, { x: d.pt.x, y: d.pt.y, rotation: d.tilt }, t);
      tl.set(pak.glasses, { opacity: s.role === 'client' ? 1 : 0 }, t);
      setYaw(tl, STAGE_IDS.head, restYaw(s), t);
      tl.set(pak.headset, { opacity: s.gear === 'headset' ? 1 : 0 }, t);
      tl.set(lines, { strokeDashoffset: s.head.depart !== undefined ? offsetAt(d.f) : 0 }, t);
    });
    return { geo, slideHead, startFlight: () => () => {} };
  }

  scenes.forEach((s, i) => {
    const next = scenes[i + 1];
    if (s.head.depart === undefined || !next || next.head.arrive === undefined) return;
    const from = stop(i, s.depart ?? 'dock');
    const to = stop(i + 1, 'dock');
    // PACING: a calm anticipation dip, then the whole trip glides from `depart` to the next `arrive`.
    const t0 = s.head.depart;
    const D = 0.012;
    const arrive = next.head.arrive;
    const landSpan = 0.014;

    // ---- Depart: anticipation dip (inner groups only: the root stays on the line).
    tl.to(pak.tilt, { y: 10, duration: D * 0.3, ease: 'power2.out' }, t0);
    tl.to(pak.squash, { scaleX: 1.12, scaleY: 0.86, duration: D * 0.3, ease: 'power2.out' }, t0);
    tl.to(pak.tilt, { y: 0, duration: D * 0.5, ease: 'power2.out' }, t0 + D * 0.3);
    tl.to(pak.squash, { scaleX: 0.94, scaleY: 1.08, duration: D * 0.5, ease: 'power2.out' }, t0 + D * 0.3);
    if (s.role === 'client')
      tl.to(pak.glasses, { opacity: 0, scale: 0.5, duration: D * 0.4, ease: 'power2.in' }, t0 + D * 0.2);
    if (s.gear === 'headset')
      tl.to(pak.headset, { opacity: 0, scale: 0.7, duration: D * 0.4, ease: 'power2.in' }, t0 + D * 0.2);
    tl.to(pak.pupils, { x: 0, y: 3, duration: D * 0.4, ease: 'power2.out' }, t0 + D * 0.3);
    // The antenna lags behind the take-off, then springs upright (follow-through).
    tl.to(pak.antenna, { rotation: 14, duration: D * 0.4, ease: 'power2.out' }, t0);
    tl.to(pak.antenna, { rotation: -6, duration: D * 0.4, ease: 'sine.inOut' }, t0 + D * 0.4);
    tl.to(pak.antenna, { rotation: 0, duration: D * 0.5, ease: 'sine.out' }, t0 + D * 0.8);

    // ---- Travel along the line: accelerate off, glide, decelerate and STOP on the next head point.
    const t1 = t0 + D * 0.3;
    const T = arrive - t1;
    const flight = geo.flights.get(i);
    const trip: Trip = {
      from,
      to,
      fly: flight ? curveSampler(flight) : (r) => ({ ...lerpPt(from.pt, to.pt, r), angle: 0 }),
      yaw: { from: restYaw(s), to: restYaw(next) },
    };
    const proxy = { r: 0 };
    tl.fromTo(
      proxy,
      { r: 0 },
      {
        r: 1,
        duration: T,
        ease: GLIDE,
        immediateRender: false,
        onUpdate: () => {
          active = { trip, r: proxy.r };
          place(trip, proxy.r);
        },
      },
      t1,
    );
    tl.fromTo(
      cam,
      { y: sceneOrigin(i) },
      {
        y: sceneOrigin(i + 1),
        duration: T,
        ease: GLIDE,
        onUpdate: applyCam,
        immediateRender: false,
      },
      t1,
    );
    tl.to(pak.squash, { scaleX: 1, scaleY: 1, duration: T * 0.2, ease: 'power2.inOut' }, t1 + T * 0.1);

    // ---- Land on the body (still on the line): squash, then a small settle bounce.
    const r = landSpan * 0.28;
    tl.to(pak.squash, { scaleX: 1.2, scaleY: 0.78, duration: r * 0.35, ease: 'power2.out' }, arrive);
    tl.to(pak.squash, { scaleX: 1, scaleY: 1, duration: r * 0.65, ease: 'back.out(4)' }, arrive + r * 0.35);
    tl.to(pak.pupils, { x: 2, y: 0, duration: r * 0.6, ease: 'power2.out' }, arrive);
    // The antenna keeps moving a moment after the head stops, then settles.
    tl.to(pak.antenna, { rotation: -12, duration: r * 0.35, ease: 'power2.out' }, arrive);
    tl.to(pak.antenna, { rotation: 5, duration: r * 0.35, ease: 'sine.inOut' }, arrive + r * 0.35);
    tl.to(pak.antenna, { rotation: 0, duration: r * 0.5, ease: 'sine.out' }, arrive + r * 0.7);
    if (next.role === 'client') {
      tl.fromTo(
        pak.glasses,
        { opacity: 0, scale: 0.4 },
        { opacity: 1, scale: 1, duration: r * 0.6, ease: 'back.out(2.5)', immediateRender: false },
        arrive + r * 0.4,
      );
    }
    if (next.gear === 'headset') {
      tl.fromTo(
        pak.headset,
        { opacity: 0, scale: 0.7 },
        { opacity: 1, scale: 1, duration: r * 0.6, ease: 'back.out(2.5)', immediateRender: false },
        arrive + r * 0.4,
      );
    }
  });

  /**
   * The direction watcher: story time moving back (up the page) means flying, forward means riding.
   * A small dead-band ignores jitter; w eases over BLEND seconds, and a head mid-trip is re-placed as
   * it moves, so a switch glides instead of jumping.
   */
  const startFlight = () => {
    let lastP = tl.progress();
    let target = 0;
    const tick = (_t: number, dt: number) => {
      const p = tl.progress();
      const dp = p - lastP;
      lastP = p;
      if (dp < -2e-6) target = 1;
      else if (dp > 2e-6) target = 0;
      if (w === target) return;
      const step = Math.min(dt, 100) / 1000 / BLEND;
      w = target > w ? Math.min(target, w + step) : Math.max(target, w - step);
      if (active && active.r > 0 && active.r < 1) place(active.trip, active.r);
    };
    gsap.ticker.add(tick);
    return () => gsap.ticker.remove(tick);
  };

  return { geo, slideHead, startFlight };
}

/**
 * Idle for the travelling head: blinks, plus the legacy "fast" squash-and-stretch driven by the
 * head's measured speed (an inner `speed` group, never a scrubbed property).
 */
export function journeyIdle(): { tweens: gsap.core.Animation[]; stop: () => void } {
  const pak = pakIds(STAGE_IDS.head);
  const blink = gsap.timeline({ repeat: -1, repeatDelay: 3.4, delay: 1.5 });
  blink
    .to(pak.blink, { scaleY: 0.12, duration: 0.07, ease: 'power1.in' })
    .to(pak.blink, { scaleY: 1, duration: 0.1, ease: 'power1.out' });
  const sx = gsap.quickTo(pak.speed, 'scaleX', { duration: 0.25, ease: 'power2.out' });
  const sy = gsap.quickTo(pak.speed, 'scaleY', { duration: 0.25, ease: 'power2.out' });
  // Cached element (no selector lookup per frame); the target is only re-aimed when it changes.
  const root = document.querySelector(pak.root);
  const read = (p: 'x' | 'y') => (root ? Number(gsap.getProperty(root, p)) || 0 : 0);
  let px = read('x');
  let py = read('y');
  let last = 0;
  const tick = (_t: number, dt: number) => {
    const x = read('x');
    const y = read('y');
    const v = (Math.hypot(x - px, y - py) / Math.max(dt, 1)) * 1000; // local units / s
    px = x;
    py = y;
    const s = Math.min(0.22, Math.max(0, (v - 300) / 6000));
    if (Math.abs(s - last) < 1e-4) return;
    last = s;
    sx(1 + s);
    sy(1 - s * 0.7);
  };
  gsap.ticker.add(tick);
  return { tweens: [blink], stop: () => gsap.ticker.remove(tick) };
}
