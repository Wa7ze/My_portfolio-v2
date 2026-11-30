/**
 * Story tuning constants (STORY.md "Architecture": SMOOTHED SCRUB).
 *
 * STORY_SCRUB_SMOOTHING: seconds the scrubbed master timeline takes to catch up with the scroll
 * position (ScrollTrigger `scrub: <seconds>`). LENIS_LERP: Lenis' own scroll smoothing (0..1, higher =
 * snappier). The two stack, so they are tuned together; ?debug has live sliders for both.
 */
// Pass 4 (PACING): a moderate scrub in STORY.md's 1.2–1.5 band; tuned with `shoot-story.mjs feel`.
export const STORY_SCRUB_SMOOTHING = 1.3;
export const LENIS_LERP = 0.1;

/**
 * PACING: total scrollable length of the page, in viewport heights. Story progress maps 1:1 onto it,
 * so every section gets (range × this) vh of scroll at EVERY viewport and locale. The content is
 * held to this length by short gaps plus HOLDS where the content pauses (src/lib/holds.ts), never by
 * speeding the story up.
 */
export const STORY_SCROLL_VH = 30;
/** Gap between two content sections (vh): half the old spacing, taller than the header. */
export const STORY_GAP_VH = 0.24;
/** How much of the next section peeks in at the bottom while a section holds (vh). */
export const STORY_PEEK_VH = 0.14;

/** Base tone of a section / scene: alternating black / grey (dark), sugar white / darker grey (light). */
export type Tone = 0 | 1;

/** Debug-only persistence of the tuning sliders. */
export const TUNING_KEYS = { scrub: 'story.scrub', lerp: 'story.lerp' } as const;

export function debugTuning(): { scrub: number; lerp: number } {
  const read = (k: string, d: number) => {
    try {
      const v = Number(window.localStorage.getItem(k));
      return Number.isFinite(v) && v > 0 ? v : d;
    } catch {
      return d;
    }
  };
  const debug = new URLSearchParams(window.location.search).has('debug');
  return debug
    ? { scrub: read(TUNING_KEYS.scrub, STORY_SCRUB_SMOOTHING), lerp: read(TUNING_KEYS.lerp, LENIS_LERP) }
    : { scrub: STORY_SCRUB_SMOOTHING, lerp: LENIS_LERP };
}
