import { useSyncExternalStore } from 'react';
import { visibleSections } from '../content/sections';
import type { SectionId } from '../content/types';
import { layoutTop } from '../lib/layoutTop';
import { currentScroll } from '../lib/smoothScroll';

/**
 * Single shared scroll state (legacy lib/scroll/scroll_progress.dart): page progress, active
 * section, which sections have been revealed, and the end-of-page "teardown" flag.
 * An external store so only subscribers re-render on scroll, not the whole app.
 */
export interface ScrollState {
  progress: number;
  active: SectionId;
  revealed: ReadonlySet<SectionId>;
  ended: boolean;
  roundTripMs: number | null;
}

const LOOKAHEAD = 0.4; // fraction of viewport height (legacy _activeLayerLookahead)
const END_TRIGGER_PX = 40;
const END_REARM_PX = 400;

let state: ScrollState = {
  progress: 0,
  active: 'home',
  revealed: new Set<SectionId>(['home']),
  ended: false,
  roundTripMs: null,
};
const listeners = new Set<() => void>();

function emit(next: ScrollState) {
  state = next;
  listeners.forEach((l) => l());
}

export const latencyMs = (progress: number) => Math.round(12 + progress * 1368);

/**
 * Section document tops + the scroll range, cached: read only when the layout changes (resize, the
 * ResizeObserver, a refresh), never per scroll frame, so scrolling forces no layout (perf budget).
 */
let layout: { max: number; vh: number; tops: [SectionId, number][] } | null = null;
function readLayout() {
  layout = {
    max: Math.max(0, document.documentElement.scrollHeight - window.innerHeight),
    vh: window.innerHeight,
    // Layout positions (lib/layoutTop.ts): the intro's slide-in transform never leaks in.
    tops: visibleSections.flatMap((s) => {
      const el = document.getElementById(s.id);
      return el ? [[s.id, layoutTop(el)] as [SectionId, number]] : [];
    }),
  };
  return layout;
}

function measure() {
  const scrollY = currentScroll();
  const { max, vh, tops } = layout ?? readLayout();
  const progress = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;

  const threshold = scrollY + vh * LOOKAHEAD;
  let active: SectionId = 'home';
  let revealed = state.revealed;
  for (const [id, docTop] of tops) {
    const top = docTop - scrollY;
    // Reveal as soon as any of it is on screen (the next section peeks in at the bottom).
    if (top < vh && !revealed.has(id)) revealed = new Set([...revealed, id]);
    if (docTop <= threshold) active = id;
  }

  let { ended, roundTripMs } = state;
  const fromEnd = max - scrollY;
  if (!ended && max > 0 && fromEnd <= END_TRIGGER_PX) {
    ended = true;
    roundTripMs = 12 + progress * 1368;
  } else if (ended && fromEnd >= END_REARM_PX) {
    ended = false;
  }

  if (
    progress !== state.progress ||
    active !== state.active ||
    revealed !== state.revealed ||
    ended !== state.ended
  ) {
    emit({ progress, active, revealed, ended, roundTripMs });
  }
}

let started = false;
let frame = 0;
function relayout() {
  layout = null;
  schedule();
}
function schedule() {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    measure();
  });
}

/** Start listening (idempotent). Called once from App. */
export function startScrollStore(): void {
  if (started) return;
  started = true;
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', relayout);
  new ResizeObserver(relayout).observe(document.body);
  schedule();
}

/** Force a section into the revealed set (used when jumping straight to a hash). */
export function refreshScrollStore(): void {
  readLayout();
  measure();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useScrollState<T>(select: (s: ScrollState) => T): T {
  return useSyncExternalStore(subscribe, () => select(state));
}

export function getScrollState(): ScrollState {
  return state;
}

export function subscribeScroll(listener: () => void): () => void {
  return subscribe(listener);
}
