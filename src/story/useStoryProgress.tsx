import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from 'react';
import { gsap, ScrollTrigger } from '../lib/gsap';
import { debugTuning, SIGN_POWER_ON, STORY_MIN_OWN } from './config';
import { signalIntroDone } from '../lib/introSignal';
import { afterBoot, createIntro, shouldPlayIntro } from './intro';
import { buildJourney, journeyIdle } from './journey';
import { attachFrame, computeFrame, safeRange } from './layout';
import { clearArms, startArmSolver } from './lib/armSolver';
import { startIdle } from './lib/idle';
import { getKnots, rebuildKnots, scrollFor, setNavJump, setScrollGroups, storyTimeAt } from './lib/scrollMap';
import { neonIdles, signPowerOn } from './parts/neon';
import { scenes } from './scenes';
import { HEAD_W, sceneOrigin } from './world';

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

export const isDebug = () => new URLSearchParams(window.location.search).has('debug');

/** Key of the viewport-dependent geometry (the line and flights are rebuilt when it changes). */
function geometryKey(): string {
  const s = safeRange();
  return `${Math.round(s.min)}:${Math.round(s.max)}`;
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
            const target = storyTimeAt(window.scrollY);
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
              gsap.to(stage, {
                opacity: 0,
                duration: 0.14,
                ease: 'power1.out',
                overwrite: true,
                onComplete: () => {
                  if (!released) timeline.progress(time);
                  gsap.to(stage, { opacity: 1, duration: 0.22, ease: 'power1.in' });
                },
              });
            }
            inputs.forEach((ev) => window.addEventListener(ev, interrupt, { passive: true }));
            safety = window.setTimeout(() => release(false), 3000);
            scroll(() => release(true));
          });

          // Arms: placed every frame from the scrubbed hand targets (2-bone IK, joint limits).
          const stopArms = startArmSolver();
          // Idle loops (+ the rare neon flickers); none under reduced motion.
          const idles = reduced ? [] : [...scenes.flatMap((s) => s.idle?.() ?? []), ...neonIdles()];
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
