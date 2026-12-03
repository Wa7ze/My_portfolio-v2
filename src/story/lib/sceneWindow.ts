/*
 * Render window (STORY.md "Performance budget": only the ACTIVE scene and its direct neighbours are
 * rendered). The camera reports the floor it is on; every scene outside active ± 1 gets
 * `display: none` on its layer groups and bg band, and its idle loops, idle-driver channels and arms
 * are skipped (lib/idle.ts, lib/armSolver.ts, useStoryProgress).
 *
 * The master timeline still owns every scrubbed tween, so scrubbing and nav jumps are unchanged: a
 * hidden scene simply costs nothing to paint, and it is shown again (already on the right frame) as
 * soon as the camera comes within one floor of it.
 */
let ids: readonly string[] = [];
/**
 * While the story builds, the window is only recorded, not applied: hiding scenes in the middle of
 * the build would make every later measurement (getBBox, origins) re-run style + layout for the whole
 * stage. releaseSceneWindow() applies it once the build is done.
 */
let held = false;
let applied = -1;
/** The bake run (scripts/bake-story.mjs, `?bake`) keeps every scene rendered. */
const ALL_LIVE = new URLSearchParams(window.location.search).has('bake');
let active = -1;
const live = new Set<string>();
const listeners = new Set<() => void>();

/** Registers the scene ids in world order (called on every story build). */
export function initSceneWindow(sceneIds: readonly string[]): void {
  ids = sceneIds;
  active = -1;
  applied = -1;
  held = true;
  live.clear();
  ids.forEach((id) => live.add(id));
  // Everything rendered while the story (re)builds: scenes may measure their own geometry.
  document.querySelectorAll<HTMLElement | SVGElement>('[data-scene]').forEach((el) => {
    el.style.display = '';
  });
}

/** Whether a scene is rendered (null = not part of a scene: always). */
export const isSceneLive = (id: string | null): boolean => id === null || live.has(id);

/** The floor the camera is on (index into the scenes). */
export const activeScene = (): number => active;

export function onSceneWindow(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Shows / hides the scenes for the floor at index `index` (no-op while it is unchanged). */
export function setActiveScene(index: number): void {
  if (index === active || !ids.length) return;
  active = index;
  if (!held) apply();
}

/** Applies the window recorded during the build (see `held`). */
export function releaseSceneWindow(): void {
  held = false;
  apply();
}

function apply() {
  if (active < 0 || active === applied) return;
  applied = active;
  const index = active;
  if (ALL_LIVE) {
    listeners.forEach((l) => l());
    return;
  }
  live.clear();
  ids.forEach((id, i) => {
    const on = Math.abs(i - index) <= 1;
    if (on) live.add(id);
    const display = on ? '' : 'none';
    document.querySelectorAll<HTMLElement | SVGElement>(`[data-scene="${id}"]`).forEach((el) => {
      if (el.style.display !== display) el.style.display = display;
    });
  });
  listeners.forEach((l) => l());
}
