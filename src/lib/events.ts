/** Tiny app-wide event bus for requests that cross component trees. */
const TERMINAL_TOGGLE = 'portfolio:terminal-toggle';

export function toggleTerminal(): void {
  window.dispatchEvent(new Event(TERMINAL_TOGGLE));
}

export function onToggleTerminal(handler: () => void): () => void {
  window.addEventListener(TERMINAL_TOGGLE, handler);
  return () => window.removeEventListener(TERMINAL_TOGGLE, handler);
}

/* ------------------------------------------------------------------ Pak's moods */

/**
 * Interactive moods of the story's Pak (story/pak/moods.ts), fired by the interaction layer:
 * sleep = 408 idle timeout, wake = connection re-established, dizzy = 429 rate limit,
 * wink = an external link opened.
 */
export type PakMood = 'sleep' | 'wake' | 'dizzy' | 'wink';
const PAK_MOOD = 'portfolio:pak-mood';

export function emitPakMood(mood: PakMood): void {
  window.dispatchEvent(new CustomEvent<PakMood>(PAK_MOOD, { detail: mood }));
}

export function onPakMood(handler: (mood: PakMood) => void): () => void {
  const fn = (e: Event) => handler((e as CustomEvent<PakMood>).detail);
  window.addEventListener(PAK_MOOD, fn);
  return () => window.removeEventListener(PAK_MOOD, fn);
}
