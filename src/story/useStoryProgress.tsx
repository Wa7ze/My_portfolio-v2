import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from 'react';
import { gsap, ScrollTrigger } from '../lib/gsap';
import { debugTuning, type Theme } from './config';
import { signalIntroDone } from '../lib/introSignal';
import { afterBoot, createIntro, shouldPlayIntro } from './intro';
import { buildJourney, journeyIdle } from './journey';
import { attachFrame, computeFrame, safeRange } from './layout';
import { clearArms, startArmSolver } from './lib/armSolver';
import { startIdle } from './lib/idle';
import { scenes } from './scenes';
import { HEAD_W, sceneOrigin } from './world';

export interface StoryContextValue {
  /** Master timeline, normalized to duration 1 (timeline position === page progress). */
  timeline: gsap.core.Timeline;
  /** The ScrollTrigger binding the timeline to page scroll (recreated when the scrub changes). */
  trigger: ScrollTrigger;
  reduced: boolean;
  /** Current scrub smoothing (seconds). */
  scrub: number;
  /** Live-tunes the scrub smoothing (?debug slider): recreates the ScrollTrigger, keeps the timeline. */
  setScrub: (seconds: number) => void;
}

const StoryContext = createContext<StoryContextValue | null>(null);

/** The live master timeline (outside React: the cursor ink reads the current theme every stroke). */
let liveTimeline: gsap.core.Timeline | null = null;

/** Theme of the scene at the current story progress (blue before the story is built). */
export function currentStoryTheme(): Theme {
  const p = liveTimeline?.progress() ?? 0;
  const scene = scenes.find((s) => p >= s.range[0] && p < s.range[1]) ?? scenes[scenes.length - 1];
  return (liveTimeline && scene?.theme) || 'blue';
}

export const isDebug = () => new URLSearchParams(window.location.search).has('debug');

/** Key of the viewport-dependent geometry (the line and flights are rebuilt when it changes). */
function geometryKey(): string {
  const s = safeRange();
  return `${Math.round(s.min)}:${Math.round(s.max)}`;
}

/**
 * Builds the ONE master GSAP timeline and binds it to page scroll with a SMOOTHED scrub:
 *   ScrollTrigger { trigger: body, start: 'top top', end: 'bottom bottom', scrub: STORY_SCRUB_SMOOTHING }
 * Each scroll input then plays a short, eased run of frames toward the new position (src/story/config).
 * The journey (guiding line, Pak's head, camera) and every scene add their tweens at their progress
 * ranges. Built inside gsap.matchMedia: the `reduced` branch gets static key frames, no intro and no
 * idles. The line and flight geometry depend on the viewport's safe range, so the whole story is
 * rebuilt (progress preserved by ScrollTrigger) when that range changes.
 */
export function StoryProvider({ children }: { children: ReactNode }) {
  const [value, setValue] = useState<StoryContextValue | null>(null);

  useLayoutEffect(() => {
    // Layout framing (focal box → the story's focal area, RTL mirror). Not animated.
    const detachFrame = attachFrame();
    let mm = gsap.matchMedia();
    let introAllowed = true;

    const setup = () => {
      mm.add(
        { reduced: '(prefers-reduced-motion: reduce)', full: '(prefers-reduced-motion: no-preference)' },
        (ctx) => {
          const reduced = Boolean(ctx.conditions?.reduced);
          // Every tween starts where the previous one on that property ended. Nothing renders at
          // creation (immediateRender: false) and nothing is deferred (lazy: false), so any jump in
          // either direction lands on the exact same frame.
          const timeline = gsap.timeline({
            paused: true,
            defaults: { ease: 'none', immediateRender: false, lazy: false },
          });
          const safe = safeRange(HEAD_W * 0.6);
          const frame = computeFrame(window.innerWidth, window.innerHeight, false);
          // Flight swerves: up to ~40% of the viewport width (in local units).
          const flightAmp = (0.4 * window.innerWidth) / frame.pxPerUnit;
          const journey = buildJourney(timeline, scenes, reduced, safe);
          scenes.forEach((scene, i) =>
            scene.build(timeline, scene.range, {
              reduced,
              origin: sceneOrigin(i),
              safe,
              flightAmp,
              slideHead: journey.slideHead(i),
            }),
          );
          // Pad to exactly 1 so positions map 1:1 to page progress.
          timeline.set({}, {}, 1);

          let scrub = debugTuning().scrub;
          const makeTrigger = () =>
            ScrollTrigger.create({
              trigger: document.body,
              start: 'top top',
              end: 'bottom bottom',
              scrub,
              animation: timeline,
              markers: isDebug(),
              // Never invalidate: start values are recorded once, in order.
              invalidateOnRefresh: false,
            });
          let trigger = makeTrigger();
          liveTimeline = timeline;
          // Land on the current scroll position immediately on (re)build: no catch-up animation.
          timeline.progress(trigger.progress);

          // Arms: placed every frame from the scrubbed hand targets (2-bone IK, joint limits).
          const stopArms = startArmSolver();
          const idles = reduced ? [] : scenes.flatMap((s) => s.idle?.() ?? []);
          const head = reduced ? null : journeyIdle();
          const stopIdle = reduced
            ? () => {}
            : startIdle(
                scenes.flatMap((s) => s.channels?.() ?? []),
                () => timeline.progress(),
              );

          let cancelBoot: (() => void) | undefined;
          const intro = !reduced && introAllowed && shouldPlayIntro() ? createIntro() : null;
          introAllowed = false;
          // No intro this time (reduced motion, rebuild, already scrolled): nothing to wait for.
          if (!intro) signalIntroDone();
          if (intro) {
            cancelBoot = afterBoot(() => {
              // The visitor may have scrolled or deep-linked while the boot loader was up.
              if (shouldPlayIntro()) intro.start();
              else intro.skip();
            });
          }

          const publish = () =>
            setValue({
              timeline,
              trigger,
              reduced,
              scrub,
              setScrub: (s: number) => {
                scrub = s;
                trigger.kill();
                trigger = makeTrigger();
                publish();
              },
            });
          publish();
          return () => {
            cancelBoot?.();
            intro?.kill();
            trigger.kill();
            idles.forEach((a) => a.kill());
            head?.tweens.forEach((a) => a.kill());
            head?.stop();
            stopIdle();
            stopArms();
            clearArms();
            if (liveTimeline === timeline) liveTimeline = null;
            setValue(null);
          };
        },
      );
    };
    setup();

    // Rebuild when the viewport's safe range changes (the line and flights depend on it).
    let key = geometryKey();
    let timer = 0;
    const onResize = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const next = geometryKey();
        if (next === key) return;
        key = next;
        mm.revert();
        mm = gsap.matchMedia();
        setup();
      }, 250);
    };
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      window.clearTimeout(timer);
      mm.revert();
      detachFrame();
    };
  }, []);

  return <StoryContext.Provider value={value}>{children}</StoryContext.Provider>;
}

/** The master timeline + trigger (null until mounted). */
export function useStoryProgress(): StoryContextValue | null {
  return useContext(StoryContext);
}
