import { createElement, memo, type CSSProperties, type FC, type ReactNode } from 'react';
import { GuideLine, initialLayerTransform, TravellingHead } from './journey';
import { StoryDefs, ToneWash } from './parts/Defs';
import { scenes } from './scenes';
import type { StoryScene } from './scenes/types';
import { layerId, PARALLAX, STAGE_IDS, type LayerName } from './world';

const VIEWBOX = '0 0 1920 1080';

function layerOf(s: StoryScene, layer: LayerName): FC | undefined {
  return layer === 'bg'
    ? s.layers.Bg
    : layer === 'mid'
      ? s.layers.Mid
      : layer === 'near'
        ? s.layers.Near
        : layer === 'fg'
          ? s.layers.Fg
          : s.layers.Top;
}

/** One scene's layer group, at its STATIC world offset (the camera moves the whole band). */
function Layer({ scene: s, index: i, layer }: { scene: StoryScene; index: number; layer: LayerName }) {
  const C = layerOf(s, layer);
  if (!C && layer !== 'bg') return null;
  return (
    <g
      id={layerId(s.id, layer)}
      data-scene={s.id}
      transform={initialLayerTransform(i, layer)}
      // Rim light on the bodies: the scene's neon (white-hot core; deep outline in light).
      style={{ '--story-rim': `var(--color-tube-${s.neon})` } as CSSProperties}
    >
      {layer === 'bg' && <ToneWash tone={s.tone} />}
      {C && createElement(C)}
    </g>
  );
}

const SceneLayers = ({ layer }: { layer: LayerName }) => (
  <>
    {scenes.map((s, i) => (
      <Layer key={s.id} scene={s} index={i} layer={layer} />
    ))}
  </>
);

/**
 * One band per scene for a layer (bg, mid, near): a change in one scene (a moving character,
 * its breathing) repaints only that scene's band, never the other rendered scenes'.
 */
const SceneBands = ({ layer, k, fade = false }: { layer: LayerName; k: number; fade?: boolean }) => (
  <>
    {scenes.map((s, i) =>
      layerOf(s, layer) || layer === 'bg' ? (
        <Band
          key={s.id}
          id={`story-band-${layer}-${s.id}`}
          k={k}
          scene={s.id}
          fade={fade}
          hidden={fade && i > 0}
        >
          <Layer scene={s} index={i} layer={layer} />
        </Band>
      ) : null,
    )}
  </>
);

/**
 * A composited band: one full-viewport SVG (same viewBox and layout frame as every other band) that
 * the camera pans with a CSS transform, so panning never repaints it (STORY.md "Performance budget").
 * Its content overflows the viewport box (`overflow: visible`) so the floors above and below are
 * already rasterised when they scroll in.
 */
function Band({
  id,
  k,
  scene,
  main = false,
  hidden = false,
  fade = false,
  children,
}: {
  id: string;
  /** Parallax factor (camera px per world unit × k); 0 = screen-fixed. */
  k: number;
  /** Scene of a per-scene band: hidden with that scene (lib/sceneWindow.ts). */
  scene?: string;
  /** The bg bands' tone cross-fade by camera distance. */
  fade?: boolean;
  /** The band whose frame / intro-zoom groups carry the stable ids (checks, debug). */
  main?: boolean;
  /** First paint: faded out (the bg of every floor but the first). */
  hidden?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      id={id}
      data-band={k}
      data-scene={scene}
      data-fade={fade ? '' : undefined}
      className="story-band absolute inset-0"
      style={hidden ? { opacity: 0 } : undefined}
    >
      <svg className="size-full overflow-visible" viewBox={VIEWBOX} preserveAspectRatio="xMidYMid slice">
        <g id={main ? STAGE_IDS.frame : undefined} data-story-frame="">
          <g id={main ? STAGE_IDS.introZoom : undefined} data-intro-zoom="">
            {children}
          </g>
        </g>
      </svg>
    </div>
  );
}

/**
 * Fixed full-viewport layer BEHIND all content (z-story, pointer-events none, hidden from
 * assistive tech). Below 1024px it is dimmed (--story-opacity). Stacked bands (bottom → top):
 *
 *   #story-base     defs (the walls' tone and grid are the ground below the stage: Ground.tsx)
 *   bg × 6          one band per scene (0.6×), so its tone cross-fade is a CSS opacity
 *   line (1×)       the guide line (behind the furniture)
 *   mid × 6 (1×)    one band per scene
 *   head (1×)       Pak's head (#story-frame / #story-intro-zoom live here)
 *   near × n (1×)   one band per scene with a near layer (arms in front of the head)
 *   fg (1.2×)       all fg
 *   dark            the intro's dark screen (screen-fixed)
 *   top (1×)        all top (bulb, flying objects)
 *   vignette
 *
 * Every band repeats the layout frame (#story-frame on the head band: focal box → focal area, RTL
 * mirror; layout.ts) and the intro zoom. The camera (journey.tsx) pans the bands with CSS
 * transforms. Per-scene bands keep a change in one scene from repainting the others.
 */
export const StoryStage = memo(function StoryStage() {
  return (
    <div
      aria-hidden="true"
      // The story is laid out left to right in its own space (Arabic mirrors it, and counter-flips its
      // text): its SVG text must never inherit the page's RTL, which anchors `start` at the far end.
      dir="ltr"
      className="pointer-events-none fixed inset-0 z-story overflow-hidden"
      style={{ opacity: 'var(--story-opacity)' }}
    >
      {/* #story-stage: what nav jumps and rebuilds fade (the dim below 1024px stays on the parent). */}
      <div id="story-stage" className="absolute inset-0">
        <svg
          id="story-base"
          className="absolute inset-0 size-full"
          viewBox={VIEWBOX}
          preserveAspectRatio="xMidYMid slice"
          xmlns="http://www.w3.org/2000/svg"
        >
          <StoryDefs />
        </svg>
        <SceneBands layer="bg" k={PARALLAX.bg} fade />
        <Band id="story-band-line" k={PARALLAX.mid}>
          <GuideLine scenes={scenes} />
        </Band>
        <SceneBands layer="mid" k={PARALLAX.mid} />
        <Band id="story-band-head" k={PARALLAX.mid} main>
          <TravellingHead scenes={scenes} />
        </Band>
        <SceneBands layer="near" k={PARALLAX.mid} />
        <Band id="story-band-fg" k={PARALLAX.fg}>
          <SceneLayers layer="fg" />
        </Band>
        <Band id="story-band-dark" k={0}>
          <rect
            id={STAGE_IDS.introDark}
            x={-6000}
            y={-6000}
            width={14000}
            height={14000}
            className="fill-night-950"
            opacity={0}
          />
        </Band>
        <Band id="story-band-top" k={PARALLAX.mid}>
          <SceneLayers layer="top" />
        </Band>
        {/* Deep dark edges (STORY.md "Neon city"): a screen-fixed vignette so the neon pops. */}
        <div className="absolute inset-0" style={{ background: 'var(--vignette)' }} />
      </div>
    </div>
  );
});
