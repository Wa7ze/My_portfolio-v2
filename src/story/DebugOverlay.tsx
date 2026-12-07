import { useEffect, useRef, useState } from 'react';
import { gsap } from '../lib/gsap';
import { fpsNow, getTierOverride, setTierOverride, TIERS, tierLog, useTier, type Tier } from '../lib/quality';
import { getLenis, jumpToY } from '../lib/smoothScroll';
import { debugTuning, LENIS_LERP, STORY_SCRUB_SMOOTHING, TUNING_KEYS } from './config';
import { journeyDebug } from './journey';
import { currentFrame, safeRange } from './layout';
import { armDebug, ARM_LIMITS, solveArmsNow } from './lib/armSolver';
import { bakeStats } from './lib/baked';
import { activeScene } from './lib/sceneWindow';
import { flightRegistry } from './lib/swervePath';
import { YAWS, yawVars } from './pak/sprites';
import { scenes } from './scenes';
import { useStoryProgress } from './useStoryProgress';

/**
 * Story debug overlay (only with `?debug` in the URL; lazy-loaded). Shows live progress, the
 * registered scenes and their ranges, and a slider:
 *  - default: the slider drives page scroll (through the section map), which scrubs the timeline;
 *  - "detach": the story is detached from scroll and the slider sets `timeline.progress()` directly.
 * ScrollTrigger markers show each scene group's start (its landing) and end when debug is on.
 * Tuning (STORY.md "SMOOTHED SCRUB"): live sliders for STORY_SCRUB_SMOOTHING and the Lenis lerp,
 * persisted in localStorage (debug only) so a tuned feel survives reloads; "reset" restores defaults.
 * Performance (STORY.md "Performance budget"): live FPS, the quality tier (with an override:
 * auto / high / medium / low, persisted for ?debug visits) and the baked-art count. The live readouts
 * are written through refs (no React render per frame).
 */
export default function DebugOverlay() {
  const story = useStoryProgress();
  const tier = useTier();
  const [override, setOverride] = useState<Tier | null>(getTierOverride);
  const [active, setActive] = useState(-1);
  const progressRef = useRef<HTMLSpanElement>(null);
  const sliderRef = useRef<HTMLInputElement>(null);
  const fpsRef = useRef<HTMLSpanElement>(null);
  const [detached, setDetached] = useState(false);
  const [lerp, setLerp] = useState(() => debugTuning().lerp);
  const [storyOnly, setStoryOnly] = useState(() =>
    new URLSearchParams(window.location.search).has('story-only'),
  );

  useEffect(() => {
    const root = document.documentElement;
    if (storyOnly) root.dataset.storyOnly = '';
    else delete root.dataset.storyOnly;
  }, [storyOnly]);

  useEffect(() => {
    if (!story) return;
    // Debug-only handle for poking at the timeline from the console.
    (window as unknown as { __story?: unknown }).__story = {
      ...story,
      gsap,
      journey: journeyDebug,
      flights: flightRegistry,
      // Pak's placement at turn-angle index i (the face / cap checks).
      pakPlacement: (i: number) => {
        const m = (t: string) => t.slice(7, -1).split(',').map(Number);
        const v = yawVars(YAWS[i] ?? 0);
        const f = m(v.face.attr.transform);
        const c = m(v.cap.attr.transform);
        return { scaleX: f[0], faceX: f[4], capX: c[4] };
      },
      frame: currentFrame,
      safeRange,
      lenis: getLenis,
      arms: armDebug,
      solveArms: solveArmsNow,
      armLimits: ARM_LIMITS,
      bake: bakeStats,
      tierLog,
      activeScene,
    };
    // Readouts through refs, a few times a second: the overlay must not cost a render per frame.
    const update = () => {
      const p = story.timeline.progress();
      if (progressRef.current) progressRef.current.textContent = p.toFixed(4);
      if (sliderRef.current && document.activeElement !== sliderRef.current)
        sliderRef.current.value = String(p);
      if (fpsRef.current) fpsRef.current.textContent = fpsNow.value.toFixed(0);
      setActive(activeScene());
    };
    update();
    const id = window.setInterval(update, 120);
    return () => window.clearInterval(id);
  }, [story]);

  useEffect(() => {
    if (!story) return;
    story.detach(detached);
  }, [detached, story]);

  useEffect(() => {
    const lenis = getLenis();
    if (lenis) lenis.options.lerp = lerp;
  }, [lerp]);

  if (!story) return null;

  const tune = (key: 'scrub' | 'lerp', v: number) => {
    try {
      window.localStorage.setItem(TUNING_KEYS[key], String(v));
    } catch {
      /* storage unavailable: still applies for this session */
    }
    if (key === 'scrub') story.setScrub(v);
    else setLerp(v);
  };

  function onSlide(value: number) {
    if (!story) return;
    if (detached) story.timeline.progress(value);
    else {
      jumpToY(story.scrollFor(value));
    }
  }

  return (
    <div
      dir="ltr"
      data-interactive
      data-lenis-prevent
      data-story-debug
      className="fixed start-3 bottom-3 z-debug w-72 rounded-md border border-warm/60 bg-base-0/95 p-4 font-mono text-mono text-fg shadow-panel"
    >
      <p className="label-mono text-warm">story debug</p>
      <p className="mt-2 tabular-nums">
        progress <span ref={progressRef} className="text-neon" data-debug="progress" />
      </p>
      <p className="tabular-nums">
        fps <span ref={fpsRef} className="text-neon" data-debug="fps" /> · tier{' '}
        <span className="text-neon" data-debug="tier">
          {tier}
        </span>
        {override ? ' (forced)' : ' (auto)'}
      </p>
      <label className="mt-1 flex items-center gap-2">
        quality
        <select
          value={override ?? 'auto'}
          data-debug="tier-override"
          onChange={(e) => {
            const v = e.target.value === 'auto' ? null : (e.target.value as Tier);
            setTierOverride(v);
            setOverride(v);
          }}
          className="rounded-sm border border-edge-strong bg-base-0 px-1"
        >
          <option value="auto">auto</option>
          {TIERS.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </label>
      <p className="text-fg-3 tabular-nums">
        baked {bakeStats().baked}/{bakeStats().total} runs
        {bakeStats().stale > 0 && ` · ${bakeStats().stale} stale`}
      </p>
      <label className="mt-3 block">
        <span className="sr-only">Scrub master timeline</span>
        <input
          ref={sliderRef}
          type="range"
          min={0}
          max={1}
          step={0.001}
          defaultValue={0}
          onChange={(e) => onSlide(Number(e.target.value))}
          className="w-full accent-warm"
        />
      </label>
      <label className="mt-2 flex items-center gap-2">
        <input type="checkbox" checked={detached} onChange={(e) => setDetached(e.target.checked)} />
        detach from scroll
      </label>
      <label className="mt-1 flex items-center gap-2">
        <input type="checkbox" checked={storyOnly} onChange={(e) => setStoryOnly(e.target.checked)} />
        hide content (story only)
      </label>
      <label className="mt-3 block">
        scrub smoothing <span className="text-neon tabular-nums">{story.scrub.toFixed(2)}s</span>
        <input
          type="range"
          min={0}
          max={2}
          step={0.05}
          value={story.scrub}
          onChange={(e) => tune('scrub', Number(e.target.value))}
          className="w-full accent-neon"
          data-tune="scrub"
        />
      </label>
      <label className="mt-1 block">
        lenis lerp <span className="text-neon tabular-nums">{lerp.toFixed(2)}</span>
        <input
          type="range"
          min={0.02}
          max={0.4}
          step={0.01}
          value={lerp}
          onChange={(e) => tune('lerp', Number(e.target.value))}
          className="w-full accent-neon"
          data-tune="lerp"
        />
      </label>
      <button
        type="button"
        className="mt-1 rounded-sm border border-edge-strong px-2 text-fg-2 hover:text-neon"
        onClick={() => {
          tune('scrub', STORY_SCRUB_SMOOTHING);
          tune('lerp', LENIS_LERP);
        }}
      >
        reset ({STORY_SCRUB_SMOOTHING}s / {LENIS_LERP})
      </button>
      <p className="mt-3 text-fg-3">
        scenes: {scenes.length === 0 ? 'none registered' : '[range] arrive / depart'}
      </p>
      <ul className="text-fg-2">
        {scenes.map((s, i) => {
          return (
            <li key={s.id} className={i === active ? 'text-warm' : undefined}>
              {s.id} [{s.range[0]}, {s.range[1]}]{s.head.arrive !== undefined && ` ↓${s.head.arrive}`}
              {s.head.depart !== undefined && ` ↑${s.head.depart}`}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
