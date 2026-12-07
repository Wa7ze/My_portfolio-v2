// Pak contact sheet (dev only): renders src/story/pak/PakHead.tsx in every expression and mood to one
// PNG, on both base tones, for design review. Usage: node scripts/pak-sheet.mjs [out.png] [scale]
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const out = process.argv[2] ?? join(root, 'screenshots/pak-sheet.png');
const SCALE = Number(process.argv[3] ?? 3);

const css = await readFile(join(root, 'src/styles/theme.css'), 'utf8');
const tokens = Object.fromEntries(
  [...css.matchAll(/--color-([\w-]+):\s*(#[0-9a-fA-F]{3,8})\s*;/g)].map((m) => [m[1], m[2]]),
);
const color = (name) => {
  if (name === 'none') return 'none';
  const hex = tokens[name];
  if (!hex) throw new Error(`pak-sheet: no --color-${name}`);
  return hex;
};

const vite = await createServer({
  root,
  logLevel: 'error',
  server: { middlewareMode: true },
  appType: 'custom',
});
let head;
let defs;
try {
  const { PakHead } = await vite.ssrLoadModule('/src/story/pak/PakHead.tsx');
  const { StoryDefs } = await vite.ssrLoadModule('/src/story/parts/Defs.tsx');
  head = (id, props = {}) => renderToStaticMarkup(createElement(PakHead, { id, ...props }));
  defs = renderToStaticMarkup(createElement(StoryDefs));
} finally {
  await vite.close();
}

/** Tailwind classes and var() colours → presentation attributes. */
const bake = (svg) =>
  svg
    .replace(/var\(--color-([\w-]+)\)/g, (_, n) => color(n))
    .replace(/class="([^"]*)"/g, (_, cls) =>
      cls
        .split(/\s+/)
        .map((c) => {
          const f = c.match(/^fill-(.+)$/);
          if (f) return `fill="${color(f[1])}"`;
          const st = c.match(/^stroke-(.+)$/);
          if (st) return `stroke="${color(st[1])}"`;
          return '';
        })
        .filter(Boolean)
        .join(' '),
    );

/** Shows / hides groups by id suffix. */
function state(id, show = [], hide = [], props = {}, extra = (s) => s) {
  let s = head(id, props);
  for (const g of show)
    s = s.replace(new RegExp(`id="${id}-${g}" opacity="0"`), `id="${id}-${g}" opacity="1"`);
  for (const g of hide)
    s = s.replace(new RegExp(`id="${id}-${g}"( opacity="[^"]*")?`), `id="${id}-${g}" opacity="0"`);
  return extra(s);
}

const states = [
  ['neutral', (id) => state(id)],
  ['glasses (client)', (id) => state(id, [], [], { glasses: true })],
  ['happy', (id) => state(id, [], [], { happy: true })],
  ['relieved', (id) => state(id, ['relieved', 'smile'], ['eyes'])],
  [
    'determined',
    (id) =>
      state(id, ['brows'], [], {}, (s) =>
        s.replace(`id="${id}-eyes"`, `id="${id}-eyes" transform="translate(0 -0.9) scale(1 0.78)"`),
      ),
  ],
  ['surprised !', (id) => state(id, ['mouth-o', 'exclaim'])],
  ['talking + headset', (id) => state(id, ['talk', 'headset'])],
  ['sleep (408)', (id) => state(id, ['sleep', 'zzz'], ['face'])],
  ['dizzy (429)', (id) => state(id, ['dizzy'], ['face'])],
  ['startled', (id) => state(id, ['startled'], ['face'])],
  ['wink', (id) => state(id, ['wink'], ['face'])],
  ['lost (404)', (id) => state(id, ['lost'], ['face'])],
];

const CELL_W = 220;
const CELL_H = 230;
const COLS = 6;
const rows = Math.ceil(states.length / COLS);
const tones = ['#0a0a0c', '#1a1a1e', '#faf8f5'];
const W = CELL_W * COLS;
const H = CELL_H * rows * tones.length;
let body = '';
tones.forEach((tone, t) => {
  body += `<rect x="0" y="${t * rows * CELL_H}" width="${W}" height="${rows * CELL_H}" fill="${tone}"/>`;
  states.forEach(([label, render], i) => {
    const cx = (i % COLS) * CELL_W + CELL_W / 2;
    const cy = t * rows * CELL_H + Math.floor(i / COLS) * CELL_H + CELL_H / 2 + 22;
    const id = `p${t}x${i}`;
    body += `<g transform="translate(${cx} ${cy}) scale(1.25)">${render(id)}</g>`;
    body += `<text x="${cx}" y="${cy + 92}" font-family="monospace" font-size="13" text-anchor="middle" fill="${t === 2 ? '#3e3b4a' : '#9a96ac'}">${label}</text>`;
  });
});
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W * SCALE}" height="${H * SCALE}"><defs>${defs.replace(/^<defs>|<\/defs>$/g, '')}</defs>${body}</svg>`;
await sharp(Buffer.from(bake(svg)), { density: 72 * SCALE })
  .png()
  .toFile(out);
console.log(out);
