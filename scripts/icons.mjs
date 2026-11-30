// Site icons = Pak's main head. Run with `npm run icons` (re-run after changing PakHead).
// 1. Loads src/story/pak/PakHead.tsx through Vite's SSR loader and renders <PakHead> (neutral
//    expression, no glasses) to static SVG markup.
// 2. Resolves its Tailwind fill-/stroke- classes to the hex values in src/styles/theme.css, drops
//    the hidden expression groups and the glow, and crops to the head.
// 3. Writes public/favicon.svg and every PNG size with sharp.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const publicDir = join(root, 'public');

// --- theme tokens -------------------------------------------------------------------------------
const css = await readFile(join(root, 'src/styles/theme.css'), 'utf8');
const tokens = Object.fromEntries(
  [...css.matchAll(/--color-([\w-]+):\s*(#[0-9a-fA-F]{3,8})\s*;/g)].map((m) => [m[1], m[2]]),
);
const color = (name) => {
  const hex = tokens[name];
  if (!hex) throw new Error(`icons: no --color-${name} in theme.css`);
  return hex;
};

// --- render PakHead -----------------------------------------------------------------------------
const vite = await createServer({
  root,
  logLevel: 'error',
  server: { middlewareMode: true },
  appType: 'custom',
});
let markup;
try {
  const { PakHead, PAK } = await vite.ssrLoadModule('/src/story/pak/PakHead.tsx');
  markup = { svg: renderToStaticMarkup(createElement(PakHead, { id: 'pak' })), w: PAK.w, h: PAK.h };
} finally {
  await vite.close();
}

/** Drops every element (and its subtree) whose opacity is 0, or whose fill is a story gradient. */
function dropHidden(svg) {
  const out = [];
  let skip = 0;
  for (const tok of svg.match(/<[^>]+>|[^<]+/g) ?? []) {
    const selfClosing = tok.endsWith('/>');
    const closing = tok.startsWith('</');
    const opening = tok.startsWith('<') && !closing && !selfClosing;
    if (skip) {
      if (opening) skip++;
      else if (closing) skip--;
      continue;
    }
    const hidden = /\sopacity="0"/.test(tok) || /fill="url\(#/.test(tok);
    if (tok.startsWith('<') && !closing && hidden) {
      if (opening) skip = 1;
      continue;
    }
    out.push(tok);
  }
  return out.join('');
}

/** Tailwind classes → presentation attributes; hidden groups and the glow removed. */
function bake(svg) {
  const s = dropHidden(svg).replace(/ id="[^"]*"/g, '');
  return s.replace(/class="([^"]*)"/g, (_, cls) =>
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
}

const head = bake(markup.svg);

const { w } = markup;
/**
 * Square icon SVG. `pad` = margin around the head (fraction of the side), `bg` = dark tile or none,
 * `stroke` = outline width (thicker for 16/32px so the shell reads).
 */
function iconSvg({ pad, bg, rounded = false, stroke = 2.5 }) {
  const side = w / (1 - 2 * pad);
  const half = side / 2;
  const body = head.replace(/stroke-width="2.5"/g, `stroke-width="${stroke}"`);
  const tile = bg
    ? `<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${color('night-800')}"/><stop offset="1" stop-color="${color('night-950')}"/></linearGradient></defs>
  <rect x="${-half}" y="${-half}" width="${side}" height="${side}" rx="${rounded ? side * 0.22 : 0}" fill="url(#bg)"/>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-half} ${-half} ${side} ${side}">
  ${tile}
  ${body}
</svg>`;
}

await mkdir(join(publicDir, 'icons'), { recursive: true });
const favicon = iconSvg({ pad: 0.03 });
await writeFile(join(publicDir, 'favicon.svg'), favicon);
console.log('icon favicon.svg');

const jobs = [
  ['favicon-16.png', iconSvg({ pad: 0.0, stroke: 9 }), 16],
  ['favicon.png', iconSvg({ pad: 0.02, stroke: 6 }), 32],
  ['apple-touch-icon.png', iconSvg({ pad: 0.14, bg: true }), 180],
  ['icons/Icon-192.png', iconSvg({ pad: 0.14, bg: true, rounded: true }), 192],
  ['icons/Icon-512.png', iconSvg({ pad: 0.14, bg: true, rounded: true }), 512],
  ['icons/Icon-maskable-192.png', iconSvg({ pad: 0.24, bg: true }), 192],
  ['icons/Icon-maskable-512.png', iconSvg({ pad: 0.24, bg: true }), 512],
];
for (const [name, svg, size] of jobs) {
  await sharp(Buffer.from(svg), { density: 600 })
    .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toFile(join(publicDir, name));
  console.log('icon', name);
}
