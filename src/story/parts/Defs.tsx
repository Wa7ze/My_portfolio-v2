import type { CSSProperties } from 'react';
import type { Tone } from '../config';
import { H, W } from '../world';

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

const RAINBOW = ['story-ship', 'amber', 'ok', 'cyan', 'story-rgb-violet', 'story-rgb-pink'] as const;

export function StoryDefs() {
  return (
    <defs>
      <RadialGlow id="story-glow-amber" color="amber" />
      <RadialGlow id="story-glow-cyan" color="cyan" />
      <RadialGlow id="story-glow-green" color="ok" peak={0.7} />
      <RadialGlow id="story-glow-red" color="story-ship" peak={0.6} />
      <RadialGlow id="story-glow-white" color="ink" peak={0.5} />
      {/* Neon halos (STORY.md "Neon city": the palette colours are halo tints, never solid fills). */}
      {(['pink', 'violet', 'lime'] as const).map((c) => (
        <RadialGlow key={c} id={`story-glow-${c}`} color={`halo-${c}`} peak={0.6} />
      ))}
      {/* Room light pools: a soft halo that stays faint on both base tones. */}
      <radialGradient id="story-shadow">
        <stop offset="0" style={stop('env-shadow', 0.8)} />
        <stop offset="0.6" style={stop('env-shadow', 0.3)} />
        <stop offset="1" style={stop('env-shadow', 0)} />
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
        <stop offset="1" style={stop('night-950', 0.45)} />
      </linearGradient>
      <linearGradient id="story-shade-side" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" style={stop('night-950', 0.35)} />
        <stop offset="0.5" style={stop('night-950', 0)} />
        <stop offset="1" style={stop('ink', 0.06)} />
      </linearGradient>
      <linearGradient id="story-floor" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" style={stop('env-floor-hi', 1)} />
        <stop offset="0.25" style={stop('env-floor', 1)} />
        <stop offset="1" style={stop('env-floor-lo', 1)} />
      </linearGradient>
      <linearGradient id="story-screen" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" style={stop('night-700', 1)} />
        <stop offset="1" style={stop('night-950', 1)} />
      </linearGradient>
      {/* ---- Props (pass 6) ---- */}
      <linearGradient id="story-foil" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" style={stop('story-foil-hi', 1)} />
        <stop offset="0.45" style={stop('story-foil', 1)} />
        <stop offset="1" style={stop('story-foil-deep', 1)} />
      </linearGradient>
      <linearGradient id="story-cells" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" style={stop('story-cell-hi', 1)} />
        <stop offset="1" style={stop('story-cell', 1)} />
      </linearGradient>
      <linearGradient id="story-glint" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" style={stop('ink', 0)} />
        <stop offset="0.5" style={stop('ink', 0.85)} />
        <stop offset="1" style={stop('ink', 0)} />
      </linearGradient>
      <linearGradient id="story-case" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" style={stop('story-case', 1)} />
        <stop offset="1" style={stop('story-case-shade', 1)} />
      </linearGradient>
      <linearGradient id="story-glass" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" style={stop('ink', 0.16)} />
        <stop offset="0.3" style={stop('ink', 0.02)} />
        <stop offset="0.62" style={stop('ink', 0)} />
        <stop offset="0.7" style={stop('ink', 0.1)} />
        <stop offset="1" style={stop('ink', 0.02)} />
      </linearGradient>
      <linearGradient id="story-wire-sheen" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" style={stop('cyan-soft', 1)} />
        <stop offset="1" style={stop('ink', 1)} />
      </linearGradient>
      {/* RGB rainbow: two identical cycles across 0..2 (slid by one cycle on an idle loop). */}
      <linearGradient id="story-rainbow" x1="0" y1="0" x2="1" y2="0">
        {Array.from({ length: 13 }, (_, i) => (
          <stop key={i} offset={i / 12} style={stop(RAINBOW[i % RAINBOW.length] ?? 'cyan', 1)} />
        ))}
      </linearGradient>
      {/* The finished product (parts/product.tsx). */}
      <linearGradient id="story-prod-bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" style={stop('night-950', 1)} />
        <stop offset="0.6" style={stop('story-product-bg', 1)} />
        <stop offset="1" style={stop('story-product-violet', 0.85)} />
      </linearGradient>
      <linearGradient id="story-prod-btn" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" style={stop('amber', 1)} />
        <stop offset="1" style={stop('orange', 1)} />
      </linearGradient>
      <linearGradient id="story-prod-accent" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" style={stop('cyan', 1)} />
        <stop offset="1" style={stop('violet', 1)} />
      </linearGradient>
      <linearGradient id="story-prod-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" style={stop('story-product-violet', 1)} />
        <stop offset="0.55" style={stop('orange', 1)} />
        <stop offset="1" style={stop('amber-soft', 1)} />
      </linearGradient>
      {(
        [
          ['cyan', 'blue'],
          ['ok', 'cyan'],
          ['amber', 'story-ship'],
        ] as const
      ).map(([a, b], i) => (
        <linearGradient key={i} id={`story-prod-card-${i}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={stop(a, 1)} />
          <stop offset="1" style={stop(b, 1)} />
        </linearGradient>
      ))}
      <linearGradient id="story-night" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" style={stop('night-950', 1)} />
        <stop offset="1" style={stop('night-600', 1)} />
      </linearGradient>
    </defs>
  );
}

/** Screen-fixed base behind everything (tone 0; the scene washes paint each floor's own tone). */
export function Backdrop() {
  return <rect id="story-backdrop" x={-W} y={-H} width={W * 3} height={H * 3} className="fill-base-0" />;
}

/**
 * A scene's base tone (STORY.md "Color system": floors alternate black / grey, sugar white / darker
 * grey). The bg layers fade by camera distance, so adjacent tones blend softly as the camera pans
 * between floors: no hard line. (The deep dark edges are a screen-fixed vignette over the stage.)
 */
export function ToneWash({ tone }: { tone: Tone }) {
  return (
    <g data-tone-wash={tone}>
      <rect x={-2600} y={-500} width={7200} height={2100} className={tone ? 'fill-base-1' : 'fill-base-0'} />
    </g>
  );
}
