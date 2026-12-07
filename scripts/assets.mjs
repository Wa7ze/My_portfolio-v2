// Asset pipeline. Run with `npm run assets` (`-- --avif` = only the AVIF twins).
// 1. Converts every legacy raster image to WebP AND AVIF (same folder + basename) in two sizes:
//    full (max 1600px wide) and a 480px-wide thumbnail with a `-480` suffix. The site serves AVIF
//    through <picture> with the WebP as the fallback (components/ui/Img.tsx).
// 2. Copies the CV PDF byte-for-byte.
// The site icons (Pak's head) are generated separately: `npm run icons` (scripts/icons.mjs).
// Legacy originals in ./legacy are read-only and never modified.
import { copyFile, mkdir, readdir } from 'node:fs/promises';
import { dirname, extname, join, relative } from 'node:path';
import sharp from 'sharp';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const legacyImages = join(root, 'legacy/assets/images');
const outImages = join(root, 'src/assets/images');
const publicDir = join(root, 'public');

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(
    entries.map((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)])),
  );
  return files.flat();
}

const avifOnly = process.argv.includes('--avif');

async function convertImages() {
  // Only the folders the site still uses: the other projects were removed (user decision 2026-12-06).
  // (src/assets/images/job-applier/ is not from ./legacy: it holds redacted portal screenshots.)
  const KEEP = ['certificates', 'helpdesk-system', 'misc', 'outfitly-app'];
  const files = (await walk(legacyImages)).filter(
    (f) => /\.(png|jpe?g)$/i.test(f) && KEEP.includes(relative(legacyImages, f).split(/[\\/]/)[0] ?? ''),
  );
  for (const file of files) {
    const rel = relative(legacyImages, file);
    const base = join(outImages, rel.slice(0, -extname(rel).length));
    await mkdir(dirname(base), { recursive: true });
    const meta = await sharp(file).metadata();
    const full = () =>
      sharp(file).resize({ width: Math.min(meta.width ?? 1600, 1600), withoutEnlargement: true });
    const thumb = () => sharp(file).resize({ width: 480, withoutEnlargement: true });
    if (!avifOnly) {
      await full().webp({ quality: 80 }).toFile(`${base}.webp`);
      await thumb().webp({ quality: 72 }).toFile(`${base}-480.webp`);
    }
    await full().avif({ quality: 56, effort: 5 }).toFile(`${base}.avif`);
    await thumb().avif({ quality: 52, effort: 5 }).toFile(`${base}-480.avif`);
    console.log(avifOnly ? 'avif' : 'webp + avif', rel);
  }
}

await mkdir(publicDir, { recursive: true });
await convertImages();
if (!avifOnly) {
  await copyFile(join(root, 'legacy/web/cv.pdf'), join(publicDir, 'cv.pdf'));
  console.log('copied cv.pdf');
}
