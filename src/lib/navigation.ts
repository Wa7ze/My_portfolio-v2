import { sectionById, sectionForHash } from '../content/sections';
import type { SectionId } from '../content/types';
import { afterIntro } from './introSignal';
import { navJump } from '../story/lib/scrollMap';
import { jumpToY, offsetTop, scrollToY } from './smoothScroll';

/**
 * Section navigation + URL hash sync (legacy lib/navigation/{nav_controller,hash_sync}.dart).
 * The hash is always written with history.replaceState (never pushState), so in-page navigation
 * does not pollute browser history.
 */
export function replaceHash(hash: string): void {
  const url = `${window.location.pathname}${window.location.search}#${hash}`;
  if (window.location.hash !== `#${hash}`) window.history.replaceState(window.history.state, '', url);
}

/**
 * Jumps to a section (STORY.md "NAVIGATION SYNC"): the page smooth-scrolls to the section's landing,
 * and the story shows that point's frame directly (the scene's FIRST frame for a section that starts
 * a scene) without playing the scenes in between.
 */
function jumpTo(el: Element, fixedMs?: number): void {
  const y = offsetTop(el);
  navJump(y, (done) => scrollToY(y, fixedMs, done));
}

export function goToSection(id: SectionId, fixedMs?: number): void {
  const el = document.getElementById(id);
  if (!el) return;
  // During the on-load intro scrolling is locked: the jump runs as soon as the intro is over.
  afterIntro(() => jumpTo(el, fixedMs));
  cancelPendingHash();
  replaceHash(sectionById(id).hash);
  // Move keyboard focus to the section so Tab continues from there.
  el.focus({ preventScroll: true });
}

let hashTimer = 0;
function cancelPendingHash() {
  window.clearTimeout(hashTimer);
}

/** Debounced (300ms) hash update as the active section changes while scrolling. */
export function onActiveSectionChanged(id: SectionId): void {
  cancelPendingHash();
  hashTimer = window.setTimeout(() => replaceHash(sectionById(id).hash), 300);
}

declare global {
  interface Window {
    /** The URL #hash at load, stashed (and removed from the URL) by index.html's inline script. */
    __initialHash?: string;
  }
}

/** The section named in the URL at load (index.html strips the hash so the browser can't jump). */
function initialTarget() {
  const target = sectionForHash(window.__initialHash ?? window.location.hash);
  return target && target.id !== 'home' ? target : null;
}

/**
 * On load: every load starts at the top. With the intro (full motion) the visitor watches it, then
 * the page smooth-scrolls to the section named in the URL hash. Without it (reduced motion) the page
 * jumps there at once; call again after a layout change (fonts) to re-apply the jump.
 */
export function goToInitialHash({ instant }: { instant: boolean }): void {
  const target = initialTarget();
  if (!target) return;
  const go = () => {
    const el = document.getElementById(target.id);
    if (!el) return;
    if (instant) {
      const y = offsetTop(el);
      navJump(y, (done) => {
        jumpToY(y);
        done();
      });
    } else jumpTo(el);
    replaceHash(target.hash);
  };
  if (instant) go();
  else afterIntro(go);
}
