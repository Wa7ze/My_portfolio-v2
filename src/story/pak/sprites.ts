import { gsap } from '../../lib/gsap';
import { getTier } from '../../lib/quality';
import sprites from '../../pak3d/sprites.json';

/*
 * Pak's 3D look (STORY.md "Art direction"): the shared model (src/pak3d/pakModel.ts) pre-rendered by
 * `npm run pak:sprites` into one small image per layer and turn angle (five angles, left → right).
 * PakHead stacks a layer's five images and shows one: turning is an opacity step, so only the visible
 * image is ever painted. The LED face and bytes stay live 2D groups, fitted onto the turned visor /
 * cap with each angle's placement.
 */
export type SpriteLayer = 'base' | 'antenna' | 'glasses' | 'headset';

const FILES = import.meta.glob<string>('../../assets/pak/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});

/** The image of one layer at angle index `i`: 2× on the HIGH tier, 1× below (the baked-art rule). */
export function spriteUrl(layer: SpriteLayer, i: number): string {
  const scale = getTier() === 'high' ? 2 : 1;
  const url = FILES[`../../assets/pak/${layer}-${i}@${scale}x.webp`];
  if (!url) throw new Error(`Pak sprites: missing ${layer}-${i}@${scale}x.webp (run npm run pak:sprites)`);
  return url;
}

export const FRAME = sprites.frame;
export const YAWS = sprites.yaws;
/** The angle Pak faces by default (front). */
export const FRONT = 0;

/** The angle-driven groups of a head. */
export const yawIds = (id: string) => ({
  frames: `#${id} [data-yaw-frame]`,
  frame: (i: number) => `#${id} [data-yaw-frame="${i}"]`,
  face: `#${id}-yaw-face`,
  cap: `#${id}-yaw-cap`,
});

/** The placement of every angle-driven group at `yaw` (one of YAWS). */
export function yawVars(yaw: number) {
  const i = YAWS.indexOf(yaw);
  const p = sprites.placements[i];
  if (!p) throw new Error(`Pak sprites: no frame for yaw ${yaw}`);
  const [scaleX = 1, , , , faceX = 0] = p.face;
  const capX = p.bytes[1]?.[0] ?? 0;
  // The placement is written as the group's own transform matrix (scale about x = 0, then the shift),
  // through the attribute: never GSAP's x / scaleX / svgOrigin, whose origin compensation adds a little
  // offset on every turn (the face crept off the visor after a few turns back and forth).
  const m = (x: number) => `matrix(${scaleX},0,0,1,${x},0)`;
  return {
    index: i,
    face: { attr: { transform: m(faceX) } },
    cap: { attr: { transform: m(capX) } },
  };
}

/** Sets a head's angle now (outside the timeline: the travelling head's ticker, the review page). */
export function setYawNow(id: string, yaw: number): void {
  const v = yawVars(yaw);
  const ids = yawIds(id);
  gsap.set(ids.frames, { opacity: 0 });
  gsap.set(ids.frame(v.index), { opacity: 1 });
  gsap.set(ids.face, v.face);
  gsap.set(ids.cap, v.cap);
}

/** Turns a head to `yaw` at story time `at` on the scrubbed timeline (a step: rewinds exactly). */
export function setYaw(tl: gsap.core.Timeline, id: string, yaw: number, at: number): void {
  const v = yawVars(yaw);
  const ids = yawIds(id);
  tl.set(ids.frames, { opacity: 0 }, at)
    .set(ids.frame(v.index), { opacity: 1 }, at)
    .set(ids.face, v.face, at)
    .set(ids.cap, v.cap, at);
}
