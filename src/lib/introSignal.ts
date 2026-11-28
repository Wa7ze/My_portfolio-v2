/**
 * "The on-load intro is over" signal (played, skipped, or never started). Every load starts at the
 * top and plays the intro (index.html sets history.scrollRestoration = 'manual'); a #section in the
 * URL is visited only once this fires.
 */
let done = false;
const listeners = new Set<() => void>();

export function signalIntroDone(): void {
  if (done) return;
  done = true;
  listeners.forEach((cb) => cb());
  listeners.clear();
}

export function afterIntro(cb: () => void): void {
  if (done) cb();
  else listeners.add(cb);
}
