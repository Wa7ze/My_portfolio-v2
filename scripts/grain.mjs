/**
 * Film grain tile (STORY.md "Performance budget": the film grain is ONE static tiled image, never
 * animated). Writes src/assets/grain.webp: a 256×256 seamless tile of fine light and dark speckles
 * at a low alpha, drawn with plain alpha blending (no mix-blend-mode) over the whole page.
 * Run: node scripts/grain.mjs (only needed when the grain look changes).
 */
import sharp from 'sharp';

const N = 256;
/** Peak speckle alpha (0..255): matched by eye to the old 7% overlay noise. */
const PEAK = 12;
let seed = 0x9e3779b9;
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const buf = Buffer.alloc(N * N * 4);
for (let i = 0; i < N * N; i++) {
  const v = rand() * 2 - 1; // -1 … 1
  const light = v > 0;
  const c = light ? 255 : 0;
  buf[i * 4] = c;
  buf[i * 4 + 1] = c;
  buf[i * 4 + 2] = c;
  buf[i * 4 + 3] = Math.round(Math.abs(v) ** 1.5 * PEAK);
}
await sharp(buf, { raw: { width: N, height: N, channels: 4 } })
  .webp({ lossless: true })
  .toFile('src/assets/grain.webp');
console.log('wrote src/assets/grain.webp');
