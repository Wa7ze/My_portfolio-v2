import { useSyncExternalStore } from 'react';

/*
 * Adaptive quality tiers (STORY.md "Performance budget": HIGH / MEDIUM / LOW).
 *
 * - The starting tier comes from device hints (cores, memory, screen pixels, pointer, reduced motion).
 * - A frame-rate monitor runs during the first seconds and while the page scrolls: if the frame rate
 *   stays under ~50 fps for 2 s, the tier drops one step. It never goes back up during the visit.
 * - `<html data-tier>` drives the CSS side (backdrop-filter, grain, glow strokes); the story reads
 *   `getTier()` / `subscribeTier()` (idle update rate, which idles run, cursor resolution, smoothing).
 * - The story itself (characters, travel, timing, nav sync) is identical on every tier: only the
 *   decoration scales down.
 * - Under ?debug the tier can be forced (persisted in localStorage); a forced tier never auto-drops.
 */
export type Tier = 'high' | 'medium' | 'low';
export const TIERS: readonly Tier[] = ['high', 'medium', 'low'];
const OVERRIDE_KEY = 'perf.tier';

/** Idle loops' minimum update interval per tier (seconds; 0 = every frame). */
export const IDLE_INTERVAL: Record<Tier, number> = { high: 0, medium: 1 / 30, low: 1 / 30 };

const isDebug = () => new URLSearchParams(window.location.search).has('debug');

function readOverride(): Tier | null {
  if (!isDebug()) return null;
  try {
    const v = window.localStorage.getItem(OVERRIDE_KEY);
    return v && (TIERS as readonly string[]).includes(v) ? (v as Tier) : null;
  } catch {
    return null;
  }
}

/** Starting tier from device hints. */
export function hintedTier(): Tier {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const cores = nav.hardwareConcurrency || 4;
  const memory = nav.deviceMemory ?? 8;
  const pixels = window.screen.width * window.screen.height * window.devicePixelRatio ** 2;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  if (cores <= 2 || memory <= 2) return 'low';
  if (cores <= 4 || memory <= 4 || coarse || pixels > 2560 * 1600 * 1.5) return 'medium';
  return 'high';
}

let override = readOverride();
let auto: Tier = 'high';
let tier: Tier = 'high';
const listeners = new Set<() => void>();
/** Tier changes, for the ?debug overlay and checks. */
export const tierLog: { at: number; from: Tier; to: Tier; fps: number; reason: string }[] = [];

function apply(next: Tier, fps = 0, reason = '') {
  if (next !== tier) tierLog.push({ at: Math.round(performance.now()), from: tier, to: next, fps, reason });
  tier = next;
  document.documentElement.dataset.tier = next;
  listeners.forEach((l) => l());
}

export const getTier = (): Tier => tier;
export const getTierOverride = (): Tier | null => override;

export function subscribeTier(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useTier(): Tier {
  return useSyncExternalStore(subscribeTier, getTier);
}

/** Forces a tier (?debug); null = automatic again. */
export function setTierOverride(next: Tier | null): void {
  override = next;
  try {
    if (next) window.localStorage.setItem(OVERRIDE_KEY, next);
    else window.localStorage.removeItem(OVERRIDE_KEY);
  } catch {
    /* storage unavailable: the override still applies to this visit */
  }
  apply(next ?? auto, 0, next ? 'override' : 'auto');
}

/* ------------------------------------------------------------------ frame-rate monitor */

/** Under this frame rate (sustained) the tier drops. */
const MIN_FPS = 50;
/** Seconds of measured frames that decide a drop. */
const WINDOW_S = 2;
/** Seconds after start that are always measured (then only while scrolling). */
const STARTUP_S = 6;
/** A scroll keeps the monitor measuring this long. */
const SCROLL_HOLD_MS = 400;

/** Live frame rate (smoothed), for the ?debug meter. */
export const fpsNow = { value: 0 };

let started = false;

/** Applies the starting tier and starts the frame-rate monitor (idempotent). */
export function startQuality(): void {
  if (started) return;
  started = true;
  auto = hintedTier();
  apply(override ?? auto, 0, override ? 'override' : 'hints');

  let lastScroll = -Infinity;
  window.addEventListener('scroll', () => (lastScroll = performance.now()), { passive: true });

  const t0 = performance.now();
  let booting = true;
  let prev = 0;
  let measured = 0;
  let frames = 0;
  const frame = (now: number) => {
    requestAnimationFrame(frame);
    const dt = prev ? now - prev : 0;
    prev = now;
    if (dt <= 0 || dt > 250 || document.hidden) return; // tab switches, stalls of a hidden page
    fpsNow.value = fpsNow.value ? fpsNow.value * 0.9 + (1000 / dt) * 0.1 : 1000 / dt;
    // Measure only while the boot loader is gone, during start-up or while scrolling.
    if (booting) booting = document.getElementById('boot') !== null;
    const watching = now - t0 < STARTUP_S * 1000 + 3000 || now - lastScroll < SCROLL_HOLD_MS;
    if (booting || !watching || override || auto === 'low') {
      measured = 0;
      frames = 0;
      return;
    }
    measured += dt;
    frames += 1;
    if (measured < WINDOW_S * 1000) return;
    const fps = (frames * 1000) / measured;
    measured = 0;
    frames = 0;
    if (fps >= MIN_FPS) return;
    auto = TIERS[Math.min(TIERS.length - 1, TIERS.indexOf(auto) + 1)] ?? 'low';
    apply(auto, Math.round(fps), 'fps');
  };
  requestAnimationFrame(frame);
}
