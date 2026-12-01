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
 * PACING (STORY.md "SCENES ARE TIED TO CONTENT SECTIONS"): no pinning and no extra scroll. Story time
 * is mapped onto the real section positions (story/lib/scrollMap.ts). A scene's own action keeps at
 * least this share of the scroll between its landing and the next one (short sections).
 */
export const STORY_MIN_OWN = 0.4;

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

/** Story time a neon sign's power-on takes (two blinks, then steady), ending as its scene starts. */
export const SIGN_POWER_ON = 0.01;
