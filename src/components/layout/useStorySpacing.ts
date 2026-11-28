import { useLayoutEffect } from 'react';
import { ScrollTrigger } from '../../lib/gsap';
import { refreshScrollStore } from '../../state/scrollStore';
import { STORY_GAP_MIN_VH, STORY_SCROLL_VH } from '../../story/config';

/** Keeps `--story-gap` up to date (content resizes, viewport resizes, locale switches). */
export function useStorySpacing() {
  useLayoutEffect(() => {
    const root = document.documentElement;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const vh = window.innerHeight;
        const gaps = [...document.querySelectorAll<HTMLElement>('.story-gap')];
        if (!gaps.length) return;
        const gapTotal = gaps.reduce((sum, g) => sum + g.offsetHeight, 0);
        const content = document.documentElement.scrollHeight - gapTotal;
        const target = (STORY_SCROLL_VH + 1) * vh; // scrollable length + one viewport
        const gap = Math.max(STORY_GAP_MIN_VH * vh, (target - content) / gaps.length);
        const next = `${Math.round(gap)}px`;
        if (root.style.getPropertyValue('--story-gap') === next) return;
        root.style.setProperty('--story-gap', next);
        ScrollTrigger.refresh();
        refreshScrollStore();
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    const main = document.getElementById('main');
    const footer = document.getElementById('footer');
    if (main) ro.observe(main);
    if (footer) ro.observe(footer);
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);
}
