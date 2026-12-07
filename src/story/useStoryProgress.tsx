import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from 'react';
import { gsap, ScrollTrigger } from '../lib/gsap';
import { currentScroll } from '../lib/smoothScroll';
import { debugTuning, SIGN_POWER_ON, STORY_MIN_OWN } from './config';
import { signalIntroDone } from '../lib/introSignal';
import { markStoryReady } from '../lib/storyReady';
import { afterBoot, createIntro, shouldPlayIntro } from './intro';
import { buildJourney, journeyIdle } from './journey';
import { bytesFlow, startPakMoods } from './pak/moods';
import { attachFrame, computeFrame, safeRange } from './layout';
import { getTier, IDLE_INTERVAL } from '../lib/quality';
import { clearArms, setArmFilter, startArmSolver } from './lib/armSolver';
import { startBake } from './lib/baked';
import { startIdle } from './lib/idle';
import { startIdleClock } from './lib/idleClock';
import { initSceneWindow, isSceneLive, releaseSceneWindow } from './lib/sceneWindow';
import { getKnots, rebuildKnots, scrollFor, setNavJump, setScrollGroups, storyTimeAt } from './lib/scrollMap';
import { neonIdles, signPowerOn } from './parts/neon';
import { scenes } from './scenes';
import { HEAD_W, sceneOrigin, STAGE_IDS } from './world';

export interface StoryContextValue {
  /** Master timeline, normalized to duration 1 (timeline position === story time). */
  timeline: gsap.core.Timeline;
  /** The master ScrollTrigger (page scroll → story time through the section map). */
  trigger: ScrollTrigger;
  /** Detaches the story from scroll (debug slider, checks): the timeline is then set directly. */
  detach: (on: boolean) => void;
  /** Scroll position for a story time (the inverse of the section map). */
  scrollFor: (time: number) => number;
  /** The current section map (scroll ↔ story time knots). */
  knots: typeof getKnots;
  reduced: boolean;
  /** Current scrub smoothing (seconds). */
  scrub: number;
  /** Live-tunes the scrub smoothing (?debug slider). */
  setScrub: (seconds: number) => void;
}

const StoryContext = createContext<StoryContextValue | null>(null);

/** The live master timeline (outside React). */
let liveTimeline: gsap.core.Timeline | null = null;

/** Current story time (0 before the story is built). */
export function currentStoryProgress(): number {
  return liveTimeline?.progress() ?? 0;
}

/** Fewest frames a nav cross-fade shows each way on the lower tiers (a slow frame rate would turn a
 * time-based 0.14 s fade into one hard blink). */
const FADE_MIN_FRAMES = 4;
let fadeTick: (() => void) | null = null;

/**
 * Fades the stage to `to`. HIGH: a plain time-based tween. MEDIUM / LOW: advanced by whichever is
 * slower, time or frames, so the fade always shows at least FADE_MIN_FRAMES frames.
 */
function fadeStage(stage: HTMLElement, to: number, duration: number, onDone?: () => void) {
  gsap.killTweensOf(stage, 'opacity');
  if (fadeTick) gsap.ticker.remove(fadeTick);
  fadeTick = null;
  if (getTier() === 'high') {
    gsap.to(stage, { opacity: to, duration, ease: to ? 'power1.in' : 'power1.out', onComplete: onDone });
    return;
  }
  const from = Number(gsap.getProperty(stage, 'opacity'));
  const t0 = gsap.ticker.time;
  let frames = 0;
  const tick = () => {
    frames += 1;
    const p = Math.min(1, (gsap.ticker.time - t0) / duration, frames / FADE_MIN_FRAMES);
    gsap.set(stage, { opacity: from + (to - from) * p });
    if (p < 1) return;
    gsap.ticker.remove(tick);
    if (fadeTick === tick) fadeTick = null;
    onDone?.();
  };
  fadeTick = tick;
  gsap.ticker.add(tick);
}

export const isDebug = () => new URLSearchParams(window.location.search).has('debug');

/**
 * Whether the viewport-dependent geometry (line, flights) moved enough to rebuild the story. Shifts
 * of a few local units (a mobile URL bar showing / hiding) keep the current build: the line stays
 * well inside the 4% margins, and a rebuild is the most expensive thing the story does.
 */
const REBUILD_TOLERANCE = 12;
function geometryChanged(a: { min: number; max: number }, b: { min: number; max: number }): boolean {
  return Math.abs(a.min - b.min) > REBUILD_TOLERANCE || Math.abs(a.max - b.max) > REBUILD_TOLERANCE;
}

/**
 * Builds the ONE master GSAP timeline (duration 1 = story time) and drives it from page scroll:
 * - SCENES ARE TIED TO CONTENT SECTIONS: scroll maps onto story time through knots measured from the
 *   real section positions (lib/scrollMap.ts); no pinning, no extra scroll. One ScrollTrigger per
 *   scene group (markers under ?debug) plus the master one; every refresh (resize, fonts, language
 *   reflow) re-measures the knots.
 * - SMOOTHED SCRUB: each scroll update eases the timeline toward the mapped time over
 *   STORY_SCRUB_SMOOTHING seconds (never 1:1).
 * - NAVIGATION SYNC: a nav jump freezes the scrub, cross-fades the stage to the target frame (set
 *   directly: nothing in between plays) while the page scrolls, then resumes from there.
 * Built inside gsap.matchMedia: the `reduced` branch gets static key frames, no intro and no idles.
 * The line and flight geometry depend on the viewport's safe range, so the whole story is rebuilt
 * when that range changes.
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
          initSceneWindow(scenes.map((s) => s.id));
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
          // Neon signs (STORY.md "Neon signs"): each powers on as its scene starts (two blinks, then
          // steady, ending as the head lands, so a nav landing shows it lit). S0's is lit by the
          // intro; under reduced motion every sign is simply on.
          scenes.forEach((s, i) => {
            const id = `${s.id}-sign`;
            if (!document.getElementById(id)) return;
            if (reduced || i === 0 || s.head.arrive === undefined) gsap.set(`#${id}-lit`, { opacity: 1 });
            else signPowerOn(timeline, id, s.head.arrive, SIGN_POWER_ON);
          });
          // Pad to exactly 1 so positions map 1:1 to story time.
          timeline.set({}, {}, 1);

          // Section map: each scene's head timing ↔ its sections' real positions.
          setScrollGroups(
            scenes.map((s, i) => ({
              id: s.id,
              sections: s.sections,
              arrive: s.head.arrive ?? 0,
              depart: s.head.depart,
              // S0's own action is the intro: its trip starts with the first scroll.
              minOwn: i === 0 ? 0 : STORY_MIN_OWN,
            })),
          );

          let scrub = debugTuning().scrub;
          let frozen = false;
          let detached = false;
          let scrubTween: gsap.core.Tween | null = null;
          /** Eases the timeline toward the story time at the current scroll (or sets it at once). */
          const drive = (instant = false) => {
            if (frozen || detached) return;
            const target = storyTimeAt(currentScroll());
            if (instant || scrub <= 0) {
              scrubTween?.kill();
              scrubTween = null;
              timeline.progress(target);
              return;
            }
            scrubTween = gsap.to(timeline, {
              progress: target,
              duration: scrub,
              // Same ease as ScrollTrigger's own numeric scrub.
              ease: 'expo.out',
              overwrite: true,
            });
          };
          const trigger = ScrollTrigger.create({
            trigger: document.body,
            start: 'top top',
            end: 'bottom bottom',
            onUpdate: () => drive(),
            onRefresh: () => {
              rebuildKnots();
              drive();
            },
          });
          // One trigger per scene group: start = the scene's landing, end = the next one's.
          const groupTriggers = scenes.flatMap((s, i) => {
            const el = document.getElementById(s.sections[0] ?? '');
            const nextId = scenes[i + 1]?.sections[0];
            const next = nextId ? document.getElementById(nextId) : null;
            if (!el) return [];
            return [
              ScrollTrigger.create({
                id: s.id,
                trigger: el,
                start: 'top top',
                endTrigger: next ?? document.body,
                end: next ? 'top top' : 'bottom bottom',
                markers: isDebug(),
              }),
            ];
          });
          liveTimeline = timeline;
          // Land on the current scroll position immediately on (re)build: no catch-up animation.
          rebuildKnots();
          drive(true);

          // Nav jumps: show the target frame directly while the page scrolls there.
          setNavJump((time, scroll) => {
            if (detached) {
              scroll(() => {});
              return;
            }
            frozen = true;
            scrubTween?.kill();
            scrubTween = null;
            let released = false;
            let safety = 0;
            const inputs = ['wheel', 'touchstart', 'keydown'] as const;
            const release = (landed: boolean) => {
              if (released) return;
              released = true;
              window.clearTimeout(safety);
              inputs.forEach((ev) => window.removeEventListener(ev, interrupt));
              frozen = false;
              // Landed: the map gives exactly the target frame, so there is nothing to catch up.
              // Interrupted: ease from the target frame toward wherever the visitor is now.
              drive(landed);
            };
            const interrupt = () => release(false);
            const stage = document.getElementById('story-stage');
            if (reduced || !stage) timeline.progress(time);
            else {
              // A soft cross-fade: out on the current frame, the target frame set while hidden, in.
              fadeStage(stage, 0, 0.14, () => {
                if (!released) timeline.progress(time);
                fadeStage(stage, 1, 0.22);
              });
            }
            inputs.forEach((ev) => window.addEventListener(ev, interrupt, { passive: true }));
            safety = window.setTimeout(() => release(false), 3000);
            scroll(() => release(true));
          });

          // Static art → pre-rendered images (lib/baked.ts), loaded around the camera.
          startBake(scenes.map((s) => s.id));

          // Arms: placed every frame from the scrubbed hand targets (2-bone IK, joint limits);
          // arms of scenes outside the render window are skipped.
          setArmFilter(isSceneLive);
          const stopArms = startArmSolver();
          // Idle loops (+ the rare neon flickers), one clock per scene: paused outside the render
          // window, slower / fewer on lower quality tiers (lib/idleClock.ts). None under reduced motion.
          const head = reduced ? null : journeyIdle();
          const stopLoops = reduced
            ? () => {}
            : startIdleClock([
                ...scenes.map((s) => ({
                  scene: s.id,
                  anims: [
                    ...(s.idle?.() ?? []),
                    ...[...document.querySelectorAll(`g[data-scene="${s.id}"]`)].flatMap((g) => neonIdles(g)),
                  ],
                })),
                { scene: null, anims: [...(head?.tweens ?? []), bytesFlow(STAGE_IDS.head)] },
              ]);
          // Pak's interactive moods (gaze, sleep / wake, dizzy, wink): time-based, never scrubbed.
          const stopMoods = reduced ? () => {} : startPakMoods(STAGE_IDS.head);
          // Riding down the line vs flying up (time-based, follows the direction of story time).
          const stopFlight = journey.startFlight();
          const stopIdle = reduced
            ? () => {}
            : startIdle(
                scenes.flatMap((s) => s.channels?.() ?? []),
                () => timeline.progress(),
                {
                  isLive: isSceneLive,
                  interval: () => IDLE_INTERVAL[getTier()],
                  allow: () => getTier() !== 'low',
                },
              );

          // Build done: hide the scenes outside the render window now (one style pass).
          releaseSceneWindow();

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
              detach: (on: boolean) => {
                detached = on;
                scrubTween?.kill();
                scrubTween = null;
                if (on) trigger.disable(false);
                else {
                  trigger.enable();
                  drive(true);
                }
              },
              scrollFor,
              knots: getKnots,
              setScrub: (s: number) => {
                scrub = s;
                publish();
              },
            });
          publish();
          return () => {
            cancelBoot?.();
            intro?.kill();
            setNavJump(null);
            scrubTween?.kill();
            trigger.kill();
            groupTriggers.forEach((t) => t.kill());
            stopLoops();
            stopMoods();
            stopFlight();
            head?.stop();
            setArmFilter(null);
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
    markStoryReady();

    // Rebuild when the viewport's safe range changes (the line and flights depend on it).
    let geometry = safeRange();
    let timer = 0;
    const onResize = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const next = safeRange();
        if (!geometryChanged(geometry, next)) return;
        geometry = next;
        // The rebuild is one long task: hide the stage across it, then fade it back in.
        const stage = document.getElementById('story-stage');
        if (stage) gsap.set(stage, { opacity: 0 });
        mm.revert();
        mm = gsap.matchMedia();
        setup();
        if (stage) gsap.to(stage, { opacity: 1, duration: 0.3, ease: 'power1.out', delay: 0.05 });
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
