/**
 * Scroll ↔ story time (STORY.md "Architecture": SCENES ARE TIED TO CONTENT SECTIONS).
 *
 * The story keeps its authored time (0..1: each scene's `head.arrive` / `head.depart` and every beat
 * in between). This module maps page scroll onto that time piecewise-linearly, with knots measured
 * from the REAL section positions (no pinning, no extra scroll):
 *
 *   story time:  arrive(g) ── own action ──► depart(g) ──── trip ────► arrive(g+1)
 *   scroll:      landing(g) ──────────────► leave(g)  ─ gap + 1 vh ─► landing(g+1)
 *
 * - landing(g): the scroll that puts the group's first section top at the viewport top. It is also
 *   the nav target, so a nav jump and a manual scroll to a section show the same (first) frame.
 * - leave(g): the scroll where the group's last section's bottom edge reaches the viewport bottom
 *   (the gap starts to show), but never less than `minOwn` of the way to the next landing, so short
 *   sections keep room for their own beats.
 * - S0 starts at scroll 0; the last group runs to the bottom of the page (time 1).
 */
import { layoutBottom, layoutTop } from '../../lib/layoutTop';

export interface ScrollGroup {
  /** Scene id. */
  id: string;
  /** Content section ids of the group, in page order (missing / hidden ones are skipped). */
  sections: readonly string[];
  /** Story time at which the scene starts (the head has landed). */
  arrive: number;
  /** Story time at which the trip to the next scene starts (absent for the last scene). */
  depart?: number;
  /** Minimum share of the distance to the next landing kept for the scene's own action. */
  minOwn: number;
}

export interface Knots {
  /** Scroll positions (px), non-decreasing. */
  s: number[];
  /** Story times, increasing. */
  t: number[];
  /** Per group: landing scroll + story time at landing. */
  groups: { id: string; landing: number; leave: number | null; arrive: number; first: string }[];
}

/** The last group keeps at least this much of its own scroll (viewport heights). */
const LAST_RESERVE_VH = 0.5;

let groups: readonly ScrollGroup[] = [];
let knots: Knots = { s: [0, 1], t: [0, 1], groups: [] };

export const maxScroll = () => Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

// From layout, not getBoundingClientRect: the intro's slide-in transform must not leak into the knots.
const docTop = layoutTop;
const docBottom = layoutBottom;

export function setScrollGroups(next: readonly ScrollGroup[]): void {
  groups = next;
  rebuildKnots();
}

/** Re-measures the knots from the DOM (call after any layout change; ScrollTrigger 'refresh'). */
export function rebuildKnots(): Knots {
  const vh = window.innerHeight;
  const max = maxScroll();
  const live = groups
    .map((g) => ({
      g,
      els: g.sections.map((id) => document.getElementById(id)).filter((e): e is HTMLElement => !!e),
    }))
    .filter((x) => x.els.length > 0);
  if (!live.length) return knots;

  const n = live.length;
  const landing = live.map(({ els }, i) => {
    if (i === 0) return 0;
    const cap = i === n - 1 ? max - LAST_RESERVE_VH * vh : max;
    return Math.max(0, Math.min(docTop(els[0] as HTMLElement), cap));
  });
  // Never decreasing (tiny layouts).
  for (let i = 1; i < n; i++) landing[i] = Math.max(landing[i] as number, landing[i - 1] as number);

  const s: number[] = [];
  const t: number[] = [];
  const out: Knots['groups'] = [];
  live.forEach(({ g, els }, i) => {
    const L = landing[i] as number;
    s.push(L);
    t.push(g.arrive);
    let leave: number | null = null;
    const next = landing[i + 1];
    if (g.depart !== undefined && next !== undefined) {
      const natural = docBottom(els[els.length - 1] as HTMLElement) - vh;
      const floor = L + g.minOwn * (next - L);
      leave = Math.min(next, Math.max(L, natural, floor));
      s.push(leave);
      t.push(g.depart);
    }
    out.push({ id: g.id, landing: L, leave, arrive: g.arrive, first: els[0]?.id ?? '' });
  });
  s.push(Math.max(max, s[s.length - 1] ?? 0));
  t.push(1);
  knots = { s, t, groups: out };
  return knots;
}

export function getKnots(): Knots {
  return knots;
}

/** Story time at scroll `y`. */
export function storyTimeAt(y: number): number {
  const { s, t } = knots;
  if (y <= (s[0] ?? 0)) return t[0] ?? 0;
  for (let i = 1; i < s.length; i++) {
    const s1 = s[i] as number;
    if (y <= s1) {
      const s0 = s[i - 1] as number;
      const t0 = t[i - 1] as number;
      const t1 = t[i] as number;
      return s1 > s0 ? t0 + ((t1 - t0) * (y - s0)) / (s1 - s0) : t1;
    }
  }
  return t[t.length - 1] ?? 1;
}

/** Scroll position at story time `time` (the inverse map; flat spans resolve to their start). */
export function scrollFor(time: number): number {
  const { s, t } = knots;
  if (time <= (t[0] ?? 0)) return s[0] ?? 0;
  for (let i = 1; i < t.length; i++) {
    const t1 = t[i] as number;
    if (time <= t1) {
      const t0 = t[i - 1] as number;
      const s0 = s[i - 1] as number;
      const s1 = s[i] as number;
      return t1 > t0 ? s0 + ((s1 - s0) * (time - t0)) / (t1 - t0) : s0;
    }
  }
  return s[s.length - 1] ?? 0;
}

/**
 * The scroll position a nav jump lands on for `el`: the group landing when `el` starts a scene
 * group (so the scene shows its first frame), otherwise its top at the viewport top.
 */
export function landingY(el: Element): number {
  const g = knots.groups.find((x) => x.first === el.id);
  if (g) return g.landing;
  return Math.max(0, Math.min(docTop(el), maxScroll()));
}

/* ------------------------------------------------------------------ nav jumps
 * The story registers how it jumps (useStoryProgress): it freezes the scrub, cross-fades the stage
 * to the target frame, then lets the page scroll. Without a story (not mounted yet) the page just
 * scrolls. */

export type NavJump = (time: number, scroll: (done: () => void) => void) => void;
let navJumpImpl: NavJump | null = null;

export function setNavJump(fn: NavJump | null): void {
  navJumpImpl = fn;
}

/** Scrolls to `y` (via `scroll`) while the story shows the frame at `y` directly. */
export function navJump(y: number, scroll: (done: () => void) => void): void {
  if (navJumpImpl) navJumpImpl(storyTimeAt(y), scroll);
  else scroll(() => {});
}
