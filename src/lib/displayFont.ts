/**
 * The display face (Unbounded: the name and the section headings, ~50 kB for Latin) is fetched at the
 * boot hand-off rather than with the page. Nothing on the first screen needs it (the hero name waits
 * behind the intro, every other heading sits below the fold), so it never competes with the first
 * paint. Until it arrives, 'Unbounded Fallback' (styles/global.css) breaks the same lines, so the swap
 * moves nothing.
 */
let requested = false;

export function loadDisplayFont(): void {
  if (requested) return;
  requested = true;
  import('@fontsource-variable/unbounded').catch(() => {
    requested = false; // offline: the fallback stays, a later call may retry
  });
}
