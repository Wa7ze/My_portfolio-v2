import { useLayoutEffect } from 'react';
import { ScrollTrigger } from '../../lib/gsap';
import { setHolds, withHoldsStatic, type Hold } from '../../lib/holds';
import { refreshScrollStore } from '../../state/scrollStore';
import { STORY_GAP_VH, STORY_PEEK_VH, STORY_SCROLL_VH } from '../../story/config';

/** Smallest gap (px): taller than the header, so the previous section is gone while reading. */
const GAP_MIN_PX = 96;

/**
 * Sizes the gaps and holds (STORY.md "PACING"):
 * - gap G between sections: STORY_GAP_VH;
 * - each hold stack sticks at T = min(header + 16, vh − peek − G − section height): a tall section
 *   holds with its end on screen and the next section peeking in at the bottom (T < 0); a short one
 *   holds with its top just under the header (so the previous section is gone above it);
 * - the holds share the scroll the page is missing, so it scrolls exactly STORY_SCROLL_VH viewport
 *   heights: the story's speed per scrolled pixel never changes.
 * Re-runs on content / viewport / locale changes, then refreshes ScrollTrigger.
 */
export function useStorySpacing() {
  useLayoutEffect(() => {
    const root = document.documentElement;
    let frame = 0;
    let signature = '';

    const layout = () => {
      const vh = window.innerHeight;
      const stacks = [...document.querySelectorAll<HTMLElement>('.story-hold-stack')];
      const rooms = stacks.map((s) => s.nextElementSibling as HTMLElement);
      if (!stacks.length) return;
      const gap = Math.max(GAP_MIN_PX, Math.round(STORY_GAP_VH * vh));
      const peek = Math.round(STORY_PEEK_VH * vh);
      const header = document.querySelector('header')?.getBoundingClientRect().height ?? 64;
      root.style.setProperty('--story-gap', `${gap}px`);

      // 1. Hold lengths: share the missing scroll equally.
      const roomTotal = rooms.reduce((sum, r) => sum + r.offsetHeight, 0);
      const natural = withHoldsStatic(() => root.scrollHeight) - roomTotal;
      const target = (STORY_SCROLL_VH + 1) * vh; // scrollable length + one viewport
      const each = Math.max(0, Math.round((target - natural) / stacks.length));
      rooms.forEach((r, i) => {
        // The last room absorbs rounding so the total is exact.
        const len = i === rooms.length - 1 ? Math.max(0, target - natural - each * (rooms.length - 1)) : each;
        r.style.height = `${len}px`;
      });

      // 2. Stick points, from the static layout.
      const holds: Hold[] = withHoldsStatic(() =>
        stacks.map((stack, i) => {
          const sr = stack.getBoundingClientRect();
          const lead = [...stack.children].find((c) => c.classList.contains('story-gap'));
          const leadHeight = lead ? lead.getBoundingClientRect().top - sr.top : sr.height;
          // The peek counts from the next section's CONTENT (past its top padding).
          const next = lead?.nextElementSibling;
          const nextSection = next?.matches('section, footer')
            ? next
            : next?.querySelector('section, footer');
          const pad = nextSection ? parseFloat(getComputedStyle(nextSection).paddingTop) || 0 : 0;
          const top = Math.round(Math.min(header + 16, vh - peek - pad - gap - leadHeight));
          return { stack, staticTop: sr.top + window.scrollY, top, length: rooms[i]?.offsetHeight ?? 0 };
        }),
      );
      holds.forEach((h) => (h.stack.style.top = `${h.top}px`));
      setHolds(holds);

      const next = holds.map((h) => `${h.top}:${h.length}`).join(',') + `|${gap}`;
      if (next === signature) return;
      signature = next;
      ScrollTrigger.refresh();
      refreshScrollStore();
    };

    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(layout);
    };
    layout();
    const ro = new ResizeObserver(measure);
    document.querySelectorAll('main section, #footer').forEach((el) => ro.observe(el));
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);
}
