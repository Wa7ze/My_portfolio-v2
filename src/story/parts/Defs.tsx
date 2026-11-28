import type { CSSProperties } from 'react';
import { THEMES, type Theme } from '../config';
import { FOCAL_CX, FOCAL_CY, H, W } from '../world';

const stop = (color: string, opacity: number): CSSProperties => ({
  stopColor: `var(--color-${color})`,
  stopOpacity: opacity,
});

/** Soft radial glow: dense core, long falloff. Used instead of live blur filters. */
function RadialGlow({ id, color, peak = 0.55 }: { id: string; color: string; peak?: number }) {
  return (
    <radialGradient id={id}>
      <stop offset="0" style={stop(color, peak)} />
      <stop offset="0.35" style={stop(color, peak * 0.4)} />
      <stop offset="0.7" style={stop(color, peak * 0.1)} />
      <stop offset="1" style={stop(color, 0)} />
    </radialGradient>
  );
}

/** Shared gradients for every scene (ids are global: `story-*`). */
const HEART = 'M4 2.2C4 -0.4 0 -0.6 0 2.4C0 4.8 2.6 6.4 4 8C5.4 6.4 8 4.8 8 2.4C8 -0.6 4 -0.4 4 2.2Z';

export function StoryDefs() {
  return (
    <defs>
      <RadialGlow id="story-glow-amber" color="amber" />
      <RadialGlow id="story-glow-cyan" color="cyan" />
      <RadialGlow id="story-glow-green" color="ok" peak={0.7} />
      <RadialGlow id="story-glow-red" color="story-ship" peak={0.6} />
      <RadialGlow id="story-glow-white" color="ink" peak={0.5} />
      {THEMES.map((t) => (
        <RadialGlow key={t} id={`story-glow-${t}`} color={`theme-${t}`} peak={0.6} />
      ))}
      {/* Theme washes: a deep, dark version of each hue over the navy base (STORY.md themes). */}
      {THEMES.map((t) => (
        <linearGradient key={t} id={`story-wash-${t}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={stop(`theme-${t}`, 0.3)} />
          <stop offset="0.55" style={stop(`theme-${t}`, 0.12)} />
          <stop offset="1" style={stop(`theme-${t}`, 0.04)} />
        </linearGradient>
      ))}
      <radialGradient id="story-shadow">
        <stop offset="0" style={stop('navy-950', 0.85)} />
        <stop offset="0.6" style={stop('navy-950', 0.35)} />
        <stop offset="1" style={stop('navy-950', 0)} />
      </radialGradient>
      {/* The meeting shorts: small pink hearts on red (pattern space follows the leg bone). */}
      <pattern id="story-hearts" width={22} height={22} patternUnits="userSpaceOnUse">
        <rect width={22} height={22} className="fill-story-heart-red" />
        <path d={HEART} transform="translate(2 3)" className="fill-story-heart-pink" />
        <path d={HEART} transform="translate(13 14) rotate(-14 4 4)" className="fill-story-heart-pink" />
      </pattern>
      {/* Top-lit shading overlay for bodies and props. */}
      <linearGradient id="story-shade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" style={stop('ink', 0.14)} />
        <stop offset="0.35" style={stop('ink', 0)} />
        <stop offset="1" style={stop('navy-950', 0.45)} />
      </linearGradient>
      <linearGradient id="story-shade-side" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" style={stop('navy-950', 0.35)} />
        <stop offset="0.5" style={stop('navy-950', 0)} />
        <stop offset="1" style={stop('ink', 0.06)} />
      </linearGradient>
      <linearGradient id="story-wall" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" style={stop('navy-950', 1)} />
        <stop offset="1" style={stop('navy-800', 1)} />
      </linearGradient>
      <linearGradient id="story-floor" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" style={stop('navy-700', 1)} />
        <stop offset="0.25" style={stop('navy-900', 1)} />
        <stop offset="1" style={stop('navy-950', 1)} />
      </linearGradient>
      <linearGradient id="story-screen" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" style={stop('navy-700', 1)} />
        <stop offset="1" style={stop('navy-950', 1)} />
      </linearGradient>
      <linearGradient id="story-night" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" style={stop('navy-950', 1)} />
        <stop offset="1" style={stop('navy-600', 1)} />
      </linearGradient>
    </defs>
  );
}

/** Static wall colour behind everything (screen-fixed: it has no features to pan). The floors,
 *  slabs and ceilings are drawn per scene (props `Storey`). */
export function Backdrop() {
  return <rect id="story-backdrop" x={-W} y={-H} width={W * 3} height={H * 3} fill="url(#story-wall)" />;
}

/** Full-frame theme wash for a scene's bg layer: tinted gradient + a key-light glow in the theme hue.
 *  The bg layers fade by camera distance, so washes cross-fade between floors as the camera pans. */
export function ThemeWash({ theme }: { theme: Theme }) {
  return (
    <g>
      <rect x={-2600} y={-500} width={7200} height={2100} fill={`url(#story-wash-${theme})`} />
      <ellipse
        cx={FOCAL_CX + 120}
        cy={FOCAL_CY - 60}
        rx={1100}
        ry={720}
        fill={`url(#story-glow-${theme})`}
        opacity={0.45}
      />
    </g>
  );
}
