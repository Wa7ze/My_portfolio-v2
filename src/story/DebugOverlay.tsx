import { useEffect, useState } from 'react';
import { gsap } from '../lib/gsap';
import { getLenis, jumpToY } from '../lib/smoothScroll';
import { debugTuning, LENIS_LERP, STORY_SCRUB_SMOOTHING, TUNING_KEYS } from './config';
import { journeyDebug } from './journey';
import { currentFrame, safeRange } from './layout';
import { armDebug, ARM_LIMITS, solveArmsNow } from './lib/armSolver';
import { flightRegistry } from './lib/swervePath';
import { scenes } from './scenes';
import { useStoryProgress } from './useStoryProgress';

/**
 * Story debug overlay (only with `?debug` in the URL; lazy-loaded). Shows live progress, the
 * registered scenes and their ranges, and a slider:
 *  - default: the slider drives page scroll, which scrubs the master timeline through ScrollTrigger;
 *  - "detach": ScrollTrigger is disabled and the slider scrubs `timeline.progress()` directly.
 * ScrollTrigger markers are enabled on the master trigger when debug is on.
 * Tuning (STORY.md "SMOOTHED SCRUB"): live sliders for STORY_SCRUB_SMOOTHING and the Lenis lerp,
 * persisted in localStorage (debug only) so a tuned feel survives reloads; "reset" restores defaults.
 */
export default function DebugOverlay() {
  const story = useStoryProgress();
  const [progress, setProgress] = useState(0);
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
      frame: currentFrame,
      safeRange,
      lenis: getLenis,
      arms: armDebug,
      solveArms: solveArmsNow,
      armLimits: ARM_LIMITS,
    };
    const update = () => setProgress(story.timeline.progress());
    gsap.ticker.add(update);
    return () => gsap.ticker.remove(update);
  }, [story]);

  useEffect(() => {
    if (!story) return;
    if (detached) story.trigger.disable(false);
    else story.trigger.enable();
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
      const max = document.documentElement.scrollHeight - window.innerHeight;
      jumpToY(value * max);
    }
  }

  return (
    <div
      dir="ltr"
      data-interactive
      data-lenis-prevent
      data-story-debug
      className="fixed start-3 bottom-3 z-terminal w-72 rounded-md border border-amber/60 bg-navy-950/95 p-4 font-mono text-mono text-ink shadow-panel"
    >
      <p className="label-mono text-amber">story debug</p>
      <p className="mt-2 tabular-nums">
        progress <span className="text-cyan">{progress.toFixed(4)}</span>
      </p>
      <label className="mt-3 block">
        <span className="sr-only">Scrub master timeline</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.001}
          value={progress}
          onChange={(e) => onSlide(Number(e.target.value))}
          className="w-full accent-amber"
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
        scrub smoothing <span className="text-cyan tabular-nums">{story.scrub.toFixed(2)}s</span>
        <input
          type="range"
          min={0}
          max={2}
          step={0.05}
          value={story.scrub}
          onChange={(e) => tune('scrub', Number(e.target.value))}
          className="w-full accent-cyan"
          data-tune="scrub"
        />
      </label>
      <label className="mt-1 block">
        lenis lerp <span className="text-cyan tabular-nums">{lerp.toFixed(2)}</span>
        <input
          type="range"
          min={0.02}
          max={0.4}
          step={0.01}
          value={lerp}
          onChange={(e) => tune('lerp', Number(e.target.value))}
          className="w-full accent-cyan"
          data-tune="lerp"
        />
      </label>
      <button
        type="button"
        className="mt-1 rounded-sm border border-line-strong px-2 text-ink-2 hover:text-cyan"
        onClick={() => {
          tune('scrub', STORY_SCRUB_SMOOTHING);
          tune('lerp', LENIS_LERP);
        }}
      >
        reset ({STORY_SCRUB_SMOOTHING}s / {LENIS_LERP})
      </button>
      <p className="mt-3 text-ink-3">
        scenes: {scenes.length === 0 ? 'none registered' : '[range] arrive / depart'}
      </p>
      <ul className="text-ink-2">
        {scenes.map((s) => {
          const active = progress >= s.range[0] && progress <= s.range[1];
          return (
            <li key={s.id} className={active ? 'text-amber' : undefined}>
              {s.id} [{s.range[0]}, {s.range[1]}]{s.head.arrive !== undefined && ` ↓${s.head.arrive}`}
              {s.head.depart !== undefined && ` ↑${s.head.depart}`}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
