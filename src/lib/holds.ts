/**
 * Section holds (STORY.md "PACING"): the gaps between content sections are short, so the page would
 * scroll less than STORY_SCROLL_VH; the missing scroll is spent in HOLDS, where the content pauses
 * (nested `position: sticky` stacks, src/components/layout/StoryHold.tsx) while the story keeps
 * playing at its usual speed per scrolled pixel.
 *
 * Sticky elements report their CURRENT (shifted) position, so anything that needs to know where to
 * scroll to reads positions through this module instead of getBoundingClientRect().
 */

export interface Hold {
  /** The sticky stack. */
  stack: HTMLElement;
  /** Its document top with every hold collapsed (sticky off). */
  staticTop: number;
  /** Viewport y at which it sticks (CSS `top`). */
  top: number;
  /** Scroll length of the hold (px). */
  length: number;
}

let holds: Hold[] = [];

export function setHolds(next: Hold[]): void {
  holds = next;
}

export function getHolds(): readonly Hold[] {
  return holds;
}

/** Runs `read` with every hold stack laid out statically (no paint happens in between). */
export function withHoldsStatic<T>(read: () => T): T {
  const root = document.documentElement;
  const was = root.classList.contains('holds-static');
  root.classList.add('holds-static');
  try {
    return read();
  } finally {
    if (!was) root.classList.remove('holds-static');
  }
}

/**
 * Viewport y of a point at static document y `y` (inside the given stacks) at scroll `s`.
 * Stacks are nested outermost first in `holds` order of containment, so each one's natural position
 * includes the shift of the stacks around it.
 */
function visualY(y: number, s: number, inside: Hold[]): number {
  let shift = 0;
  for (const h of inside) {
    const natural = h.staticTop - s + shift;
    shift += Math.min(h.length, Math.max(0, h.top - natural));
  }
  return y - s + shift;
}

/** Stacks containing `el`, outermost first. */
function stacksOf(el: Element): Hold[] {
  return holds
    .filter((h) => h.stack.contains(el))
    .sort((a, b) => (a.stack.contains(b.stack) ? -1 : b.stack.contains(a.stack) ? 1 : 0));
}

/** The scroll position that puts the top of `el` at the top of the viewport. */
export function scrollTopFor(el: Element): number {
  const y = withHoldsStatic(() => el.getBoundingClientRect().top + window.scrollY);
  const inside = stacksOf(el);
  if (!inside.length) return y;
  const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  // visualY is non-increasing in s: binary search for the first s where the top reaches 0.
  let lo = 0;
  let hi = max;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (visualY(y, mid, inside) > 0) lo = mid;
    else hi = mid;
  }
  return Math.round(hi);
}
