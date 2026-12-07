import { PakHead } from '../story/pak/PakHead';
import { StoryDefs } from '../story/parts/Defs';

/**
 * The 404 page's 2D Pak (the site's own SVG head in its "lost" mood): shown while the 3D model loads,
 * and instead of it when WebGL is unavailable.
 */
export function LostPak2D() {
  return (
    <svg viewBox="-95 -105 190 190" className="size-full" aria-hidden="true">
      <StoryDefs />
      <PakHead id="lost-pak" lost scale={1.15} />
    </svg>
  );
}
