import { memo, type CSSProperties, type FC } from 'react';
import { GuideLine, initialLayerTransform, TravellingHead } from './journey';
import { Backdrop, StoryDefs, ThemeWash } from './parts/Defs';
import { scenes } from './scenes';
import { layerId, STAGE_IDS, type LayerName } from './world';

type Layer = LayerName;

function SceneLayer({ layer }: { layer: Layer }) {
  return (
    <>
      {scenes.map((s, i) => {
        const C: FC | undefined =
          layer === 'bg'
            ? s.layers.Bg
            : layer === 'mid'
              ? s.layers.Mid
              : layer === 'near'
                ? s.layers.Near
                : layer === 'fg'
                  ? s.layers.Fg
                  : s.layers.Top;
        return C || layer === 'bg' ? (
          <g
            key={`${s.id}-${layer}`}
            id={layerId(s.id, layer)}
            data-scene={s.id}
            transform={initialLayerTransform(i, layer)}
            opacity={layer === 'bg' && i > 0 ? 0 : undefined}
            // Rim light on the bodies takes the scene's theme colour.
            style={{ '--story-rim': `var(--color-theme-${s.theme})` } as CSSProperties}
          >
            {layer === 'bg' && <ThemeWash theme={s.theme} />}
            {C && <C />}
          </g>
        ) : null;
      })}
    </>
  );
}

/**
 * Fixed full-viewport layer BEHIND all content (z-story, pointer-events none, hidden from
 * assistive tech) holding one full-screen SVG. Below 1024px it is dimmed (--story-opacity).
 *
 *   backdrop (screen-fixed wall)
 *   #story-frame   layout transform: focal box → the story's focal area, mirrored in RTL (layout.ts)
 *     #story-intro-zoom   only the intro animates it
 *       all bg (0.6×) → guide line (behind the furniture) → all mid (1×) → Pak's head
 *       → all near (1×; the characters' near / right arms, in front of the head)
 *       → all fg (1.2×) → intro dark screen → all top (1×; bulb, flying objects)
 * The camera (journey.tsx) pans every layer vertically.
 */
export const StoryStage = memo(function StoryStage() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-story overflow-hidden"
      style={{ opacity: 'var(--story-opacity)' }}
    >
      <svg
        id="story-stage"
        className="size-full"
        viewBox="0 0 1920 1080"
        preserveAspectRatio="xMidYMid slice"
        xmlns="http://www.w3.org/2000/svg"
      >
        <StoryDefs />
        <Backdrop />
        <g id={STAGE_IDS.frame}>
          <g id={STAGE_IDS.introZoom}>
            <SceneLayer layer="bg" />
            <GuideLine scenes={scenes} />
            <SceneLayer layer="mid" />
            <TravellingHead scenes={scenes} />
            <SceneLayer layer="near" />
            <SceneLayer layer="fg" />
            <rect
              id={STAGE_IDS.introDark}
              x={-6000}
              y={-6000}
              width={14000}
              height={14000}
              className="fill-navy-950"
              opacity={0}
            />
            <SceneLayer layer="top" />
          </g>
        </g>
      </svg>
    </div>
  );
});
