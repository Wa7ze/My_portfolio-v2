/* eslint-disable react-refresh/only-export-components -- a dev-only entry page, not a module */
import '../styles/global.css';
import { useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { gsap } from '../lib/gsap';
import { PakHead, pakIds } from '../story/pak/PakHead';
import { setYawNow, YAWS } from '../story/pak/sprites';
import { StoryDefs } from '../story/parts/Defs';

/*
 * Dev-only review sheet for the 3D Pak (tools/pak-review.html, captured by scripts/pak-review.mjs):
 * the real PakHead with its sprites, at every turn angle and in each face, mood and accessory.
 * Never part of the build.
 */
type Look = {
  label: string;
  yaw: number;
  on?: string[];
  off?: string[];
  glasses?: boolean;
  headset?: boolean;
};

const ANGLES: Look[] = YAWS.map((yaw) => ({ label: `${yaw > 0 ? '+' : ''}${yaw}°`, yaw }));
const FACES: Look[] = [
  { label: 'neutral', yaw: 0 },
  { label: 'happy', yaw: 0, on: ['happy', 'smile'], off: ['eyes'] },
  { label: 'surprised', yaw: 0, on: ['mouthO'] },
  { label: 'determined', yaw: 0, on: ['brows'] },
  { label: 'relieved', yaw: 0, on: ['relieved'], off: ['eyes'] },
  { label: 'talking', yaw: 0, on: ['talk'] },
];
const MOODS: Look[] = [
  { label: 'sleep', yaw: 0, on: ['sleep', 'zzz'], off: ['face'] },
  { label: 'startled', yaw: 0, on: ['startled'], off: ['face'] },
  { label: 'dizzy', yaw: 0, on: ['dizzy'], off: ['face'] },
  { label: 'wink', yaw: 0, on: ['wink'], off: ['face'] },
  { label: 'flying', yaw: 15, on: ['fly', 'flyBytes'] },
  { label: 'lost (404)', yaw: 0, on: ['lost'], off: ['face'] },
];
const GEAR: Look[] = [
  { label: 'glasses', yaw: 0, glasses: true },
  { label: 'glasses −30°', yaw: -30, glasses: true },
  { label: 'headset', yaw: 0, headset: true },
  { label: 'headset +30°', yaw: 30, headset: true, on: ['talk'] },
  { label: 'client, happy', yaw: 15, glasses: true, on: ['happy', 'smile'], off: ['eyes'] },
  { label: 'dev, focused', yaw: 30, on: ['brows'] },
];
const ROWS: [string, Look[]][] = [
  ['Turn angles', ANGLES],
  ['Faces', FACES],
  ['Moods', MOODS],
  ['Accessories', GEAR],
];

function Cell({ id, look }: { id: string; look: Look }) {
  useLayoutEffect(() => {
    const ids = pakIds(id) as Record<string, string>;
    setYawNow(id, look.yaw);
    for (const k of look.on ?? []) if (ids[k]) gsap.set(ids[k], { opacity: 1 });
    for (const k of look.off ?? []) if (ids[k]) gsap.set(ids[k], { opacity: 0 });
    if (look.headset) gsap.set(ids.headset ?? '', { opacity: 1 });
  }, [id, look]);
  return (
    <figure style={{ margin: 0, textAlign: 'center' }}>
      <svg viewBox="-88 -96 176 160" width={220} height={200} aria-hidden="true">
        <StoryDefs />
        <PakHead id={id} glasses={!!look.glasses} />
      </svg>
      <figcaption style={{ font: '13px var(--font-mono)', color: 'var(--color-fg-2)' }}>
        {look.label}
      </figcaption>
    </figure>
  );
}

function Sheet() {
  return (
    <main style={{ padding: 24, background: 'var(--color-base-1)', display: 'grid', gap: 18 }}>
      {ROWS.map(([title, looks], r) => (
        <section key={title}>
          <h2 style={{ font: '600 15px var(--font-body)', color: 'var(--color-fg)', margin: '0 0 6px' }}>
            {title}
          </h2>
          <div style={{ display: 'flex', gap: 8 }}>
            {looks.map((look, c) => (
              <Cell key={look.label} id={`review-${r}-${c}`} look={look} />
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<Sheet />);
