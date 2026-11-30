/**
 * Story world geometry. The stage shows a 1920×1080 viewBox. The story is a tall "building
 * cross-section": scene i is one floor at world y ∈ [i·H, (i+1)·H], and a scroll-scrubbed camera pans
 * DOWN between floors (STORY.md "Layout"). Scene files draw in LOCAL coordinates (0..1920 × 0..1080).
 *
 * Every scene keeps its main point (character, key object, key action) inside FOCAL. layout.ts places
 * that box in the story's focal area of the viewport (right side; left in RTL), scaled to fit.
 */
export const W = 1920;
export const H = 1080;
/** Floor surface of every room (local y); the slab between floors spans FLOOR_Y + 40 … H. */
export const FLOOR_Y = 840;
export const DESK_Y = 640;

/** The focal box every scene's main point must stay inside (local coordinates). */
export const FOCAL = { x: 580, y: 250, w: 760, h: 590 } as const;
export const FOCAL_CX = FOCAL.x + FOCAL.w / 2;
export const FOCAL_CY = FOCAL.y + FOCAL.h / 2;

/** Pak's head at scale 1: 110 wide, 86 tall, drawn around (0, 0). */
export const HEAD_W = 110;
export const HEAD_H = 86;

/** Parallax factors of the three scene layers, relative to the camera. */
export const PARALLAX = { bg: 0.6, mid: 1, fg: 1.2 } as const;

export interface Pt {
  x: number;
  y: number;
}

/** World y of scene i's top edge. */
export const sceneOrigin = (index: number) => index * H;

/** Stable DOM ids for the stage structure. */
export const STAGE_IDS = {
  frame: 'story-frame',
  introZoom: 'story-intro-zoom',
  introDark: 'story-intro-dark',
  journey: 'story-journey',
  line: 'story-line',
  guideLine: 'guide-line',
  guideTravelled: 'guide-line-travelled',
  guideGlow: 'guide-line-glow',
  guideHalo: 'guide-line-halo',
  head: 'pak',
} as const;

export type LayerName = 'bg' | 'mid' | 'near' | 'fg' | 'top';
export const layerId = (sceneId: string, layer: LayerName) => `${sceneId}-layer-${layer}`;
