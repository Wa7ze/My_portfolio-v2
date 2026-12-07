import { lazy, Suspense, useEffect } from 'react';
import { ConsentBanner } from './components/interaction/ConsentBanner';
import { CustomCursor } from './components/interaction/CustomCursor';
import { EffectsLayer } from './components/interaction/EffectsLayer';
import { NeonScrollbar } from './components/interaction/NeonScrollbar';
import { TerminalLauncher } from './components/interaction/TerminalLauncher';
import { useClickRouter } from './components/interaction/useClickRouter';
import { useIdleWatcher } from './components/interaction/useIdleWatcher';
import { Ground } from './components/layout/Ground';
import { LatencyCounter } from './components/layout/LatencyCounter';
import { NavBar } from './components/layout/NavBar';
import { SkipLink } from './components/layout/SkipLink';
import { StorySpacer } from './components/layout/StorySpacer';
import { About } from './components/sections/About';
import { Approach } from './components/sections/Approach';
import { Contact } from './components/sections/Contact';
import { Experience } from './components/sections/Experience';
import { Footer } from './components/sections/Footer';
import { Hero } from './components/sections/Hero';
import { Projects } from './components/sections/Projects';
import { Skills } from './components/sections/Skills';
import { LightboxProvider } from './components/ui/Lightbox';
import { gsap, ScrollTrigger } from './lib/gsap';
import { isPhoneLite, prefersReducedMotion } from './lib/motion';
import { goToInitialHash, onActiveSectionChanged } from './lib/navigation';
import { initSmoothScroll } from './lib/smoothScroll';
import { EffectsProvider } from './state/effects';
import { LocaleProvider } from './state/locale';
import { getScrollState, refreshScrollStore, startScrollStore, subscribeScroll } from './state/scrollStore';
import { startBuildIns } from './lib/buildIn';
import { loadDisplayFont } from './lib/displayFont';
import { signalIntroDone } from './lib/introSignal';
import { markStoryReady, whenStoryReady } from './lib/storyReady';

/** The story (stage, timeline, ?debug overlay): a lazy chunk, so the content shell comes first. */
const StoryRoot = lazy(() => import('./story/StoryRoot'));

declare global {
  interface Window {
    bootDone?: () => void;
  }
}

export function App() {
  return (
    <LocaleProvider>
      <EffectsProvider>
        <LightboxProvider>
          <Site />
        </LightboxProvider>
      </EffectsProvider>
    </LocaleProvider>
  );
}

function Site() {
  useStartup();
  useClickRouter();
  useIdleWatcher();

  return (
    <>
      {/* The whole site sits on the gravity grid: below the story, which stands in front of it. */}
      <Ground ticker={gsap.ticker} />
      {/* Phones get no story (lib/motion.ts "phone lite"): its chunk never loads. */}
      {!isPhoneLite() && (
        <Suspense fallback={null}>
          <StoryRoot />
        </Suspense>
      )}
      <SkipLink />
      <NavBar />
      {/* No pinning (STORY.md): sections and short gaps in normal flow. Each scene is tied to its
          section's real position (story/lib/scrollMap.ts); trips play while the gaps scroll by. */}
      <div data-intro-hide className="relative z-content">
        <main id="main" tabIndex={-1} className="outline-none">
          <Hero />
          <StorySpacer />
          <About />
          <StorySpacer />
          <Skills />
          <StorySpacer />
          <Projects />
          <Approach />
          <StorySpacer />
          <Experience />
          <StorySpacer />
          <Contact />
        </main>
        <StorySpacer />
        <Footer />
      </div>
      <LatencyCounter />
      <EffectsLayer />
      <NeonScrollbar />
      <ConsentBanner />
      <TerminalLauncher />
      <CustomCursor />
      <div className="grain" aria-hidden="true" />
    </>
  );
}

/** Smooth scroll, scroll store, initial hash jump, hash sync, and boot-loader hand-off. */
function useStartup() {
  useEffect(() => {
    initSmoothScroll();
    startScrollStore();

    let last = getScrollState().active;
    const unsubscribe = subscribeScroll(() => {
      const { active } = getScrollState();
      if (active !== last) {
        last = active;
        onActiveSectionChanged(active);
      }
    });

    // Every load starts at the top (index.html: scrollRestoration = 'manual'). A #section in the URL
    // is visited after the intro (smooth), or at once under reduced motion (no intro).
    const instant = prefersReducedMotion();
    // The boot loader stays up until the story chunk has mounted (its intro takes the screen first).
    let raf = 0;
    let cancelled = false;
    // Phone lite: no story to wait for, and no intro to play.
    const lite = isPhoneLite();
    if (lite) markStoryReady();
    void whenStoryReady().then(({ timedOut }) => {
      if (cancelled) return;
      // The first screen is up: the display face loads while the intro plays.
      loadDisplayFont();
      // The sections build themselves in as they are reached (after the intro).
      startBuildIns();
      if (timedOut || lite) signalIntroDone(); // no story: nothing will play an intro
      raf = requestAnimationFrame(() => {
        goToInitialHash({ instant });
        ScrollTrigger.refresh();
        refreshScrollStore();
        window.bootDone?.();
      });
    });
    // Web fonts change layout height: once they are in, re-measure and, unless the visitor has
    // already scrolled, re-apply an instant initial #hash jump (the target may have moved).
    let userScrolled = false;
    const markScrolled = () => (userScrolled = true);
    const inputs = ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const;
    inputs.forEach((ev) => window.addEventListener(ev, markScrolled, { once: true, passive: true }));
    void document.fonts?.ready.then(() => {
      if (!userScrolled && instant) goToInitialHash({ instant });
      ScrollTrigger.refresh();
      refreshScrollStore();
    });

    // Section sizes change with text reflow (fonts, language switch, viewport): re-measure the story's
    // section knots (ScrollTrigger 'refresh') and the scroll store.
    let reflow = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(reflow);
      reflow = requestAnimationFrame(() => {
        ScrollTrigger.refresh();
        refreshScrollStore();
      });
    });
    document.querySelectorAll('main section, #footer').forEach((el) => ro.observe(el));

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      cancelAnimationFrame(reflow);
      ro.disconnect();
      unsubscribe();
      inputs.forEach((ev) => window.removeEventListener(ev, markScrolled));
    };
  }, []);
}
