import Lenis from 'lenis';
import { gsap, ScrollTrigger } from './gsap';
import { debugTuning } from '../story/config';
import { landingY } from '../story/lib/scrollMap';
import { easeInOutCubic, MOTION, prefersReducedMotion } from './motion';
import { getTier, subscribeTier } from './quality';

/** LOW quality tier: less scroll smoothing (STORY.md "Performance budget"). */
const LOW_TIER_LERP = 0.16;
const tierLerp = () =>
  getTier() === 'low' ? Math.max(LOW_TIER_LERP, debugTuning().lerp) : debugTuning().lerp;

let lenis: Lenis | null = null;

/**
 * Lenis smooth scrolling, synced with ScrollTrigger:
 *  - lenis.on('scroll', ScrollTrigger.update)
 *  - Lenis driven by gsap.ticker (one RAF loop for everything)
 *  - gsap.ticker.lagSmoothing(0)
 * Skipped entirely under prefers-reduced-motion (native scrolling, ScrollTrigger still works).
 */
export function initSmoothScroll(): Lenis | null {
  if (lenis || prefersReducedMotion()) return lenis;
  // Lerp from the story tuning (debug sliders may override it; see src/story/config.ts).
  lenis = new Lenis({ autoRaf: false, anchors: false, lerp: tierLerp() });
  subscribeTier(() => {
    if (lenis) lenis.options.lerp = tierLerp();
  });
  lenis.on('scroll', ScrollTrigger.update);
  // Prioritized: Lenis writes the scroll BEFORE GSAP renders the frame's tweens, so the scroll
  // write never forces a synchronous style + layout of a DOM GSAP just dirtied (perf budget).
  gsap.ticker.add((time) => lenis?.raf(time * 1000), false, true);
  gsap.ticker.lagSmoothing(0);
  return lenis;
}

export function getLenis(): Lenis | null {
  return lenis;
}

/**
 * The current scroll position, without forcing a layout while Lenis drives the page: Lenis' own
 * value then (reading window.scrollY makes Chrome update style + layout synchronously). Any other
 * scroll (scrollbar drag, find-in-page, window.scrollTo) reads the real position: Lenis only learns
 * about those in its own scroll listener, which may run after the caller's.
 */
export function currentScroll(): number {
  return lenis && lenis.isScrolling === 'smooth' ? lenis.scroll : window.scrollY;
}

function maxScroll(): number {
  return Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
}

/**
 * The scroll position a jump to `el` lands on: its top at the viewport top; for a section that
 * starts a story scene, exactly that scene's first frame (story/lib/scrollMap.ts).
 */
export function offsetTop(el: Element): number {
  return landingY(el);
}

/**
 * Scroll to a Y position. Duration scales with distance between the legacy 700–1100ms bounds
 * (ease in-out cubic) unless `fixedMs` is given; reduced motion jumps instantly.
 */
export function scrollToY(y: number, fixedMs?: number, onComplete?: () => void): void {
  const target = Math.min(Math.max(0, y), maxScroll());
  if (!lenis) {
    window.scrollTo({ top: target, behavior: 'instant' });
    onComplete?.();
    return;
  }
  const max = maxScroll();
  const fraction = max > 0 ? Math.min(1, Math.abs(target - window.scrollY) / max) : 0;
  const ms = fixedMs ?? MOTION.navScrollMin + (MOTION.navScrollMax - MOTION.navScrollMin) * fraction;
  lenis.scrollTo(target, { duration: ms / 1000, easing: easeInOutCubic, onComplete: () => onComplete?.() });
}

export function scrollToElement(el: Element, fixedMs?: number): void {
  scrollToY(offsetTop(el), fixedMs);
}

/** Instant jump, bypassing smoothing (initial hash, debug slider). */
export function jumpToY(y: number): void {
  if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
  else window.scrollTo({ top: y, behavior: 'instant' });
}
