// Pre-renders Pak's 3D sprites from the shared model (src/pak3d/pakModel.ts) and writes:
//   src/assets/pak/<layer>-<i>@<1|2>x.webp       one image per layer and turn angle (i = 0..4, left → right)
//   src/pak3d/sprites.json                       frame box + per-angle placement of the live LED face,
//                                                the LED bytes and the antenna pivot (SVG units)
//   public/favicon*.png|svg, apple-touch-icon.png, icons/*   the site icons (3D, eyes and bytes on)
// Layers: base (shell, rim, visor, cap, ports), antenna, glasses, headset. Accessories are drawn with
// the head as a depth mask, so the parts the head hides stay hidden.
//   src/assets/pak/tv-antenna@2x.webp|avif      Pak TV: the antenna on the slim TV head (the image shows on
//                                                the visor), and src/pak3d/tv.json, where its visor,
//                                                side ports and cap sit (SVG units)
// Usage: npm run pak:sprites            (needs Chrome; renders headless with SwiftShader WebGL)
//        node scripts/pak-sprites.mjs --preview <dir>   one PNG per layer/angle, nothing written to src
//        node scripts/pak-sprites.mjs --tv              only the Pak TV head and tv.json
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { createServer } from 'vite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const previewAt = process.argv.includes('--preview')
  ? process.argv[process.argv.indexOf('--preview') + 1]
  : null;
export const YAWS = [-30, -15, 0, 15, 30];
const LAYERS = {
  base: { layers: ['base'] },
  antenna: { layers: ['antenna'], mask: ['base'] },
  glasses: { layers: ['glasses'], mask: ['base', 'antenna'] },
  headset: { layers: ['headset'], mask: ['base', 'antenna'] },
};
/** Supersampling: render at 2× the output and downscale. */
const SS = 2;

const server = await createServer({ root, logLevel: 'error', server: { port: 5199, strictPort: false } });
await server.listen();
const url = `http://localhost:${server.config.server.port}/tools/pak-render.html`;
const browser = await chromium.launch({
  executablePath: CHROME,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('pageerror:', e.message));
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
  const frame = await page.evaluate(() => window.pakFrame);
  const shot = async (req) =>
    Buffer.from((await page.evaluate((r) => window.pakRender(r), req)).split(',')[1], 'base64');

  const tvOnly = process.argv.includes('--tv');
  /** Pak TV: one big front render (about 900 / 1800 px wide) and its measurements. */
  const tv = async () => {
    const outDir = join(root, 'src/assets/pak');
    await mkdir(outDir, { recursive: true });
    // 2x only: the TV head is shown large (about 900–2400 px wide).
    for (const [scale, px] of [[2, 1800]]) {
      const k = px / frame.w;
      const w = Math.round(frame.w * k);
      const h = Math.round(frame.h * k);
      // Pak TV's face is drawn live (a slim LED edge round the screen); only his antenna is rendered.
      for (const [part, req] of [['tv-antenna', { layers: ['antenna'], mask: ['base'] }]]) {
        const png = await shot({ ...req, yaw: 0, scale: k * SS });
        const img = sharp(png).resize(w, h);
        await img
          .clone()
          .webp({ quality: 86, alphaQuality: 100 })
          .toFile(join(outDir, `${part}@${scale}x.webp`));
        await img
          .clone()
          .avif({ quality: 60 })
          .toFile(join(outDir, `${part}@${scale}x.avif`));
        console.log(part, `${scale}x`, w, h);
      }
    }
    const m = await page.evaluate(() => window.pakTv());
    const round = (o) =>
      o && Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v * 100) / 100]));
    await writeFile(
      join(root, 'src/pak3d/tv.json'),
      JSON.stringify(
        { frame, ...Object.fromEntries(Object.entries(m).map(([k, v]) => [k, round(v)])) },
        null,
        2,
      ) + '\n',
    );
    console.log('tv.json written');
  };

  if (tvOnly) await tv();
  else if (previewAt) {
    await mkdir(previewAt, { recursive: true });
    for (const [name, req] of Object.entries(LAYERS))
      for (const yaw of YAWS)
        await writeFile(join(previewAt, `${name}_${yaw}.png`), await shot({ ...req, yaw, scale: 4 }));
    for (const yaw of YAWS)
      await writeFile(
        join(previewAt, `full_${yaw}.png`),
        await shot({ layers: ['base', 'antenna', 'bytes', 'eyes'], yaw, scale: 4 }),
      );
    console.log('preview written to', previewAt);
  } else {
    const outDir = join(root, 'src/assets/pak');
    await mkdir(outDir, { recursive: true });
    // One small image per layer and angle (only the visible one is painted: an atlas clipped to a
    // frame repainted the whole strip on every frame the head moved).
    for (const [name, req] of Object.entries(LAYERS)) {
      for (const scale of [1, 2]) {
        const fw = Math.round(frame.w * scale);
        const fh = Math.round(frame.h * scale);
        for (const [i, yaw] of YAWS.entries()) {
          const png = await shot({ ...req, yaw, scale: scale * SS });
          await sharp(png)
            .resize(fw, fh)
            .webp({ quality: 88, alphaQuality: 100 })
            .toFile(join(outDir, `${name}-${i}@${scale}x.webp`));
        }
        console.log('frames', name, `${scale}x`);
      }
    }
    const placements = [];
    for (const yaw of YAWS) placements.push(await page.evaluate((y) => window.pakMeasure(y), yaw));
    const round = (v) => (Array.isArray(v) ? v.map(round) : v === null ? null : Math.round(v * 1000) / 1000);
    await writeFile(
      join(root, 'src/pak3d/sprites.json'),
      JSON.stringify(
        {
          frame,
          yaws: YAWS,
          placements: placements.map((p) => ({
            yaw: p.yaw,
            face: round(p.face),
            bytes: round(p.bytes),
            antenna: round(p.antenna),
          })),
        },
        null,
        2,
      ) + '\n',
    );
    console.log('placements written');

    // Site icons: the full head (eyes and bytes on), front, on transparent or the dark base tone.
    const icon = await shot({ layers: ['base', 'antenna', 'bytes', 'eyes'], yaw: -12, scale: 8 });
    const trimmed = await sharp(icon).trim({ threshold: 1 }).png().toBuffer();
    const pub = join(root, 'public');
    const make = async (file, size, pad, bg) => {
      const inner = Math.round(size * (1 - 2 * pad));
      const head = await sharp(trimmed)
        .resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .png()
        .toBuffer();
      const base = bg ? { r: 10, g: 10, b: 12, alpha: 1 } : { r: 0, g: 0, b: 0, alpha: 0 };
      await mkdir(dirname(join(pub, file)), { recursive: true });
      await sharp({ create: { width: size, height: size, channels: 4, background: base } })
        .composite([{ input: head, gravity: 'centre' }])
        .png()
        .toFile(join(pub, file));
      console.log('icon', file);
    };
    await make('favicon-16.png', 16, 0, false);
    await make('favicon.png', 32, 0.02, false);
    await make('apple-touch-icon.png', 180, 0.14, true);
    await make('icons/Icon-192.png', 192, 0.14, true);
    await make('icons/Icon-512.png', 512, 0.14, true);
    await make('icons/Icon-maskable-192.png', 192, 0.24, true);
    await make('icons/Icon-maskable-512.png', 512, 0.24, true);
    // favicon.svg: the 64 px render wrapped in an SVG (browsers that prefer SVG icons get the 3D head too).
    const png64 = await sharp(trimmed)
      .resize(64, 64, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();
    await writeFile(
      join(pub, 'favicon.svg'),
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><image width="64" height="64" href="data:image/png;base64,${png64.toString('base64')}"/></svg>\n`,
    );
    console.log('icon favicon.svg');
    await tv();
  }
} finally {
  await browser.close();
  await server.close();
}
