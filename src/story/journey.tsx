import { gsap, MotionPathPlugin } from '../lib/gsap';
import { clampedCurve, fractionAt, type Curve } from './lib/curve';
import { GLIDE } from './lib/glide';
import { PAK, PakHead, pakIds } from './pak/PakHead';
import type { HeadPoint, StoryScene } from './scenes/types';
import { currentFrame, setFrameListener } from './layout';
import { setActiveScene } from './lib/sceneWindow';
import { H, PARALLAX, sceneOrigin, STAGE_IDS, type LayerName, type Pt } from './world';

/*
 * The journey (STORY.md "Pak's head and the guiding line"): ONE guiding line `<path id="guide-line">`
 * that passes EXACTLY through every head point (the neck spot where the head sits), the ONE head
 * (#pak) which NEVER leaves that line, and the camera (vertical pan).
 *
 * Cycle: travelling on the line → decelerate and stop on a body (still on the line) → stay → dip →
 * accelerate off along the line → … The line is a centripetal Catmull-Rom curve: between floors it
 * makes one wide, flowing S across the whole safe width (out to the right edge, back under the
 * content to the left edge, into the next body from the left), so it always passes straight THROUGH
 * a body, never U-turns at one. Its geometry depends on the viewport's safe range, so the story is
 * rebuilt when that range changes (useStoryProgress).
 */

function get<T>(arr: readonly T[], i: number): T {
  const v = arr[i];
  if (v === undefined) throw new Error(`journey: no entry ${i}`);
  return v;
}

/** Max head tilt while travelling (STORY.md: autoRotate with a small max tilt). */
export const MAX_TILT = 12;

/** Clamp a path direction to a small head tilt (mirrored when moving leftwards). */
export function tiltFor(angle: number): number {
  let a = ((angle + 540) % 360) - 180;
  if (a > 90) a -= 180;
  if (a < -90) a += 180;
  return Math.max(-MAX_TILT, Math.min(MAX_TILT, a));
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
}

const stopsOf = (s: StoryScene): readonly { key: string; at: HeadPoint }[] =>
  s.stops ?? [{ key: 'dock', at: s.dock }];

export function journeyGeometry(
  scenes: readonly StoryScene[],
  safe: { min: number; max: number },
): JourneyGeometry {
  const points: Pt[] = [];
  const fixed = new Set<number>();
  const keyed: { key: string; idx: number; tilt: number }[] = [];

  /**
   * A point 70 units before (dir −1) or after (dir +1) `p`, along the direction between `p` and its
   * neighbouring stop (horizontal when the scene has a single stop).
   */
  const along = (p: Pt, other: Pt | null, dir: 1 | -1): Pt => {
    let dx = 1;
    let dy = 0;
    if (other) {
      const sx = dir === 1 ? p.x - other.x : other.x - p.x;
      const sy = dir === 1 ? p.y - other.y : other.y - p.y;
      const len = Math.hypot(sx, sy) || 1;
      dx = sx / len;
      dy = sy / len;
    }
    return { x: p.x + dir * dx * 70, y: p.y + dir * dy * 70 };
  };
  /** Evenly spaced points along a straight run (excluding the start, including the end). */
  const run = (a: Pt, b: Pt) => {
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 140));
    for (let k = 1; k <= n; k++)
      points.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
  };
  /** A half-circle turn at a horizontal extreme (side +1 = right edge, -1 = left edge). */
  const turn = (cx: number, cy: number, r: number, side: 1 | -1) => {
    for (let k = 1; k <= 9; k++) {
      const phi = (Math.PI * k) / 9;
      points.push({ x: cx + side * r * Math.sin(phi), y: cy - r * Math.cos(phi) });
    }
  };

  scenes.forEach((s, i) => {
    const oy = sceneOrigin(i);
    const list = stopsOf(s);
    const firstPt = { x: get(list, 0).at.x, y: oy + get(list, 0).at.y };
    if (i === 0) {
      points.push({ x: safe.min, y: firstPt.y });
      run({ x: safe.min, y: firstPt.y }, { x: firstPt.x - 70, y: firstPt.y });
    } else {
      // Arrive along the first stops' own direction (a neck arc may slope).
      points.push(along(firstPt, list[1] ? { x: list[1].at.x, y: oy + list[1].at.y } : null, -1));
    }
    list.forEach(({ key, at: p }) => {
      const idx = points.push({ x: p.x, y: oy + p.y }) - 1;
      fixed.add(idx);
      keyed.push({ key: `${i}:${key}`, idx, tilt: p.tilt ?? 0 });
    });
    const lastAt = get(list, list.length - 1).at;
    const last = { x: lastAt.x, y: oy + lastAt.y };
    const prevAt = list[list.length - 2]?.at;
    // Leave along the last stops' own direction, then level out into the sweep.
    const exit = along(last, prevAt ? { x: prevAt.x, y: oy + prevAt.y } : null, 1);
    points.push(exit);
    const next = scenes[i + 1];
    if (next) {
      // A race-track sweep per floor: run right through the body to the right edge, a half-circle
      // down, a long run back across the whole width (under the content), a half-circle down at the
      // left edge, and a run into the next body. Radius = drop / 4: wide arcs, no corners.
      const nl = stopsOf(next);
      const noy = sceneOrigin(i + 1);
      const n0 = { x: get(nl, 0).at.x, y: noy + get(nl, 0).at.y };
      const n1 = nl[1] ? { x: nl[1].at.x, y: noy + nl[1].at.y } : null;
      // The next scene's arrival point (pushed again, identically, by the next iteration).
      const entry = along(n0, n1, -1);
      const y1 = entry.y;
      const y0 = exit.y + 10;
      const r = (y1 - y0) / 4;
      const xr = safe.max - r;
      const xl = safe.min + r;
      run({ x: exit.x + 80, y: y0 }, { x: xr, y: y0 });
      turn(xr, y0 + r, r, 1);
      run({ x: xr, y: y0 + 2 * r }, { x: xl, y: y0 + 2 * r });
      turn(xl, y0 + 3 * r, r, -1);
      run({ x: xl, y: y1 }, { x: entry.x - 90, y: y1 });
    } else {
      run({ x: exit.x + 80, y: exit.y + 6 }, { x: Math.min(safe.max, last.x + 340), y: exit.y + 6 });
    }
  });

  const curve = clampedCurve(points, safe.min, safe.max, () => true);
  const stops = new Map<string, StopInfo>();
  for (const k of keyed)
    stops.set(k.key, { pt: get(points, k.idx), tilt: k.tilt, f: fractionAt(curve, k.idx) });
  return { curve, safe, stops };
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
  const apply = (y: number) => {
    last = y;
    const ppu = currentFrame()?.pxPerUnit ?? 1;
    const dpr = window.devicePixelRatio || 1;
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

export interface JourneyBuild {
  geo: JourneyGeometry;
  /** Per-scene helper: slide the head along the line between two of its stops. */
  slideHead: (
    sceneIndex: number,
  ) => (from: string, to: string, at: number, duration: number, ease: string) => void;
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

  const raw = MotionPathPlugin.getRawPath(`#${STAGE_IDS.guideLine}`);
  MotionPathPlugin.cacheRawPathMeasurements(raw);
  // Start exactly where the line's own parameterisation puts the first stop (what every tween uses).
  const s0 = stop(0, 'dock');
  const p0 = MotionPathPlugin.getPositionOnPath(raw, s0.f) as { x: number; y: number };
  gsap.set(pak.root, { x: p0.x, y: p0.y, rotation: s0.tilt });
  gsap.set(pak.pupils, { x: 2 });
  camera(0);
  const setTilt = gsap.quickSetter(pak.root, 'rotation') as (v: number) => void;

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
          const path = tiltFor(p.angle);
          const a = tilt0 + (path - tilt0) * smooth(0, 0.15, r);
          setTilt(a + (tilt1 - a) * smooth(0.85, 1, r));
        },
      },
      t,
    );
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
      tl.set(pak.headset, { opacity: s.gear === 'headset' ? 1 : 0 }, t);
      tl.set(lines, { strokeDashoffset: s.head.depart !== undefined ? offsetAt(d.f) : 0 }, t);
    });
    return { geo, slideHead };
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

    // ---- Travel along the line: accelerate off, glide, decelerate and STOP on the next head point.
    const t1 = t0 + D * 0.3;
    const T = arrive - t1;
    along(from.f, to.f, from.tilt, to.tilt, t1, T, GLIDE);
    tl.to(lines, { strokeDashoffset: offsetAt(to.f), duration: T, ease: GLIDE }, t1);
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
    if (next.head.depart === undefined)
      tl.to(lines, { strokeDashoffset: 0, duration: landSpan * 2, ease: 'power2.out' }, arrive);
  });

  return { geo, slideHead };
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
