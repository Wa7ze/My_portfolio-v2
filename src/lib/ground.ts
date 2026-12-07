/**
 * The ground bus: what the gravity-grid ground (components/layout/Ground) needs to know about the
 * story, without the main bundle importing story code. The story camera, the intro and the scene
 * list write here; the ground reads.
 *
 * Geometry (src/story/layout.ts, journey.tsx makeCamera): a MID-layer point at world y Y is on screen
 * at  cy + ppu · (Y − camY − FOCAL_CY);  the BG layer (the walls, and so the grid) pans at 0.6× the
 * camera. `zoom` is the intro's zoom-out around a fixed screen point (the bulb).
 */
export interface GroundView {
  /** Camera y (world units). */
  camY: number;
  /** Screen px per world unit (layout frame). */
  ppu: number;
  /** Screen y of the focal-box centre (FOCAL_CY at camera 0). */
  cy: number;
  /** Base tone of each floor, in scene order (STORY.md "Color system": alternating 0 / 1). */
  tones: readonly (0 | 1)[];
  /** Intro zoom factor (1 = none) around the screen point (zx, zy). */
  zoom: number;
  zx: number;
  zy: number;
}

const view: GroundView = { camY: 0, ppu: 1, cy: 0, tones: [0], zoom: 1, zx: 0, zy: 0 };
const listeners = new Set<() => void>();

export const groundView = (): Readonly<GroundView> => view;

/** Updates the view; listeners run only when something actually changed. */
export function setGroundView(next: Partial<GroundView>): void {
  let changed = false;
  for (const key of Object.keys(next) as (keyof GroundView)[]) {
    const value = next[key];
    if (value === undefined || view[key] === value) continue;
    (view as unknown as Record<string, unknown>)[key] = value;
    changed = true;
  }
  if (changed) listeners.forEach((l) => l());
}

export function subscribeGround(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/* ------------------------------------------------------------------ pings */

const PING = 'portfolio:ground-ping';

/** A ping (empty click, idle heartbeat) ripples through the grid from this screen point. */
export function groundPing(x: number, y: number): void {
  window.dispatchEvent(new CustomEvent(PING, { detail: { x, y } }));
}

export function onGroundPing(handler: (x: number, y: number) => void): () => void {
  const fn = (e: Event) => {
    const { x, y } = (e as CustomEvent<{ x: number; y: number }>).detail;
    handler(x, y);
  };
  window.addEventListener(PING, fn);
  return () => window.removeEventListener(PING, fn);
}
