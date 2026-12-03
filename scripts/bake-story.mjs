/**
 * Bake the story's static art (STORY.md "Performance budget": static scene artwork is pre-rendered to
 * images at build time; only moving parts stay live SVG). Runtime side: src/story/lib/baked.ts.
 *
 *   npm run build && npx vite preview --port 4173 &   (any served build)
 *   node scripts/bake-story.mjs [base=http://localhost:4173/]
 *   npm run build                                       (again: the manifest is bundled)
 *
 * 1. Loads the site with `?bake` (every scene rendered, nothing baked) and records, from the first
 *    script on, every element whose attributes / style change (MutationObserver) plus every GSAP
 *    target, while it plays the intro, scrolls the whole story down and up, and idles.
 * 2. Inside each scene layer, a RUN is a maximal sequence of consecutive siblings whose subtrees never
 *    changed (they may sit inside a moving group: the image goes in the same parent). Excluded: defs
 *    and paint servers, ids referenced by url(#…) / href, `data-unmirror` (real text in RTL), tiny runs.
 * 3. Each run is cloned into an isolated SVG (its ancestors' classes / inherited styles kept, their
 *    transforms and opacity not: those still apply live), rendered at 2 px per unit with a transparent
 *    background, trimmed to its pixels, and written as WebP @2x and @1x per theme to
 *    public/story/baked/, with src/story/baked/manifest.json (position, size, markup hash).
 * Re-run after any change to the scene art: a run whose markup no longer matches stays live SVG.
 */
import { createHash } from 'node:crypto';
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const base = process.argv[2] ?? 'http://localhost:4173/';
const OUT = 'public/story/baked';
const MANIFEST = 'src/story/baked/manifest.json';
const SCALE = 2;
/** Runs smaller than this (nodes) are not worth an image. */
const MIN_NODES = 4;
/** Padding (local units) around a run's fill box before trimming: strokes, round caps, glows. */
const PAD = 60;
/**
 * Worth an image only when it removes enough nodes for its pixels: big, sparse runs (room shells,
 * floors that run far past the viewport: a few nodes over thousands of units) stay live SVG.
 */
const MAX_AREA_PER_NODE = 12000; // local units² per removed node
const MAX_AREA = 900 * 900;

const browser = await chromium.launch({ executablePath: CHROME });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript(() => {
  localStorage.setItem('theme', 'dark');
  window.__mut = new Set();
  new MutationObserver((list) => list.forEach((m) => window.__mut.add(m.target))).observe(document, {
    subtree: true,
    attributes: true,
  });
});
await page.goto(`${base}?bake&debug`);
await page.waitForFunction(
  () =>
    !document.getElementById('boot') &&
    document.documentElement.dataset.intro !== 'playing' &&
    window.__story,
  null,
  { timeout: 30000 },
);
await page.waitForTimeout(1500);

/* ------------------------------------------------------------------ 1. play everything */
const max = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
for (let y = 0; y < max + 400; y += 90) {
  await page.mouse.wheel(0, 90);
  await page.waitForTimeout(30);
}
await page.waitForTimeout(3000);
for (let y = max; y > -400; y -= 240) {
  await page.mouse.wheel(0, -240);
  await page.waitForTimeout(25);
}
await page.waitForTimeout(3000);
// Debug slider sweep (detached): every story time, including frames between the scroll samples.
await page.evaluate(async () => {
  const s = window.__story;
  s.detach(true);
  for (let p = 0; p <= 1.0001; p += 0.0025) {
    s.timeline.progress(Math.min(1, p));
    s.solveArms?.();
    await new Promise((r) => requestAnimationFrame(r));
  }
  s.timeline.progress(0);
  s.detach(false);
});
await page.waitForTimeout(4000);

/* ------------------------------------------------------------------ 2. find the runs */
const runs = await page.evaluate(
  ({ MIN_NODES, PAD, MAX_AREA_PER_NODE, MAX_AREA }) => {
    const hot = new Set();
    const mark = (el) => {
      for (let e = el; e instanceof Element; e = e.parentElement) {
        if (hot.has(e)) break;
        hot.add(e);
      }
    };
    window.__mut.forEach((el) => el instanceof Element && mark(el));
    window.__story.gsap.globalTimeline
      .getChildren(true, true, true)
      .forEach((t) => t.targets?.().forEach((el) => el instanceof Element && mark(el)));
    // Ids referenced elsewhere (paint servers, clips, <use>): never baked away.
    const refs = new Set();
    document.querySelectorAll('*').forEach((el) => {
      for (const a of el.attributes) {
        for (const m of a.value.matchAll(/url\(#([^)]+)\)/g)) refs.add(m[1]);
        if ((a.name === 'href' || a.name === 'xlink:href') && a.value.startsWith('#'))
          refs.add(a.value.slice(1));
      }
    });
    const SKIP = new Set([
      'defs',
      'clipPath',
      'mask',
      'linearGradient',
      'radialGradient',
      'pattern',
      'symbol',
      'marker',
      'filter',
      'style',
      'title',
      'desc',
      'metadata',
      'foreignObject',
    ]);
    const bakeable = (el) =>
      !hot.has(el) &&
      !SKIP.has(el.tagName) &&
      !el.matches('[data-unmirror], [data-flicker]') &&
      !el.querySelector('[data-unmirror], [data-flicker], foreignObject, ' + [...SKIP].join(', ')) &&
      ![el, ...el.querySelectorAll('[id]')].some((e) => e.id && refs.has(e.id));

    const out = [];
    const layers = [...document.querySelectorAll('#story-stage g[data-scene]')];
    for (const layer of layers) {
      const scene = layer.dataset.scene;
      const visit = (parent, path) => {
        const kids = [...parent.children];
        let i = 0;
        while (i < kids.length) {
          if (!bakeable(kids[i])) {
            if (hot.has(kids[i]) && !SKIP.has(kids[i].tagName)) visit(kids[i], [...path, i]);
            i += 1;
            continue;
          }
          let j = i;
          while (j < kids.length && bakeable(kids[j])) j += 1;
          const els = kids.slice(i, j);
          const nodes = els.reduce((n, e) => n + 1 + e.querySelectorAll('*').length, 0);
          if (nodes >= MIN_NODES) {
            // Fill box of the run in the PARENT's user space.
            // (getBBox is in the element's own user space; its own transform maps it to the parent's.)
            let x0 = Infinity,
              y0 = Infinity,
              x1 = -Infinity,
              y1 = -Infinity;
            for (const e of els) {
              if (typeof e.getBBox !== 'function') continue;
              const b = e.getBBox();
              if (!b.width && !b.height) continue;
              const m = e.transform?.baseVal.consolidate()?.matrix ?? new DOMMatrix();
              for (const [px, py] of [
                [b.x, b.y],
                [b.x + b.width, b.y],
                [b.x, b.y + b.height],
                [b.x + b.width, b.y + b.height],
              ]) {
                const p = new DOMPoint(px, py).matrixTransform(m);
                x0 = Math.min(x0, p.x);
                y0 = Math.min(y0, p.y);
                x1 = Math.max(x1, p.x);
                y1 = Math.max(y1, p.y);
              }
            }
            const area = (x1 - x0) * (y1 - y0);
            if (Number.isFinite(x0) && area <= MAX_AREA && area / nodes <= MAX_AREA_PER_NODE) {
              out.push({
                scene,
                layer: layer.id,
                path,
                start: i,
                count: els.length,
                nodes,
                box: {
                  x: Math.floor(x0 - PAD),
                  y: Math.floor(y0 - PAD),
                  w: Math.ceil(x1 - x0 + 2 * PAD),
                  h: Math.ceil(y1 - y0 + 2 * PAD),
                },
              });
            }
          }
          i = j;
        }
      };
      visit(layer, []);
    }
    return out;
  },
  { MIN_NODES, PAD, MAX_AREA_PER_NODE, MAX_AREA },
);
const totalNodes = await page.evaluate(
  () => document.querySelectorAll('#story-stage g[data-scene] *').length,
);
console.log(`runs: ${runs.length}, nodes baked: ${runs.reduce((n, r) => n + r.nodes, 0)} of ${totalNodes}`);

/* ------------------------------------------------------------------ 3. render */
// Isolation: everything but the bake host hidden, transparent page.
await page.addStyleTag({
  content: `html, body { background: transparent !important; }
    body > *:not(#bake-host) { visibility: hidden !important; }
    /* Pattern tiles inherit visibility: the shared defs must stay visible (they never paint). */
    #story-base defs, #story-base defs * { visibility: visible !important; }
    #bake-host { position: absolute; left: 0; top: 0; z-index: 2147483647; visibility: visible; }`,
});
await page.evaluate(() => {
  const host = document.createElement('div');
  host.id = 'bake-host';
  document.body.append(host);
  window.scrollTo(0, 0);
});

/** Same as src/story/lib/baked.ts fnv1a. */
function fnv1a(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
const manifest = { version: 1, scale: SCALE, runs: [] };
const themes = ['dark', 'light'];
let bytes = 0;
const written = new Set();

for (const [n, run] of runs.entries()) {
  const markup = await page.evaluate(
    ({ run }) => {
      let parent = document.getElementById(run.layer);
      for (const i of run.path) parent = parent.children[i];
      return [...parent.children]
        .slice(run.start, run.start + run.count)
        .map((e) => e.outerHTML)
        .join('');
    },
    { run },
  );
  const entry = {
    scene: run.scene,
    layer: run.layer,
    path: run.path,
    start: run.start,
    count: run.count,
    hash: fnv1a(markup),
    x: 0,
    y: 0,
    w: 0,
    h: 0,
    files: {},
  };
  const shots = {};
  for (const theme of themes) {
    await page.evaluate(
      ({ run, theme, SCALE }) => {
        document.documentElement.dataset.theme = theme;
        let parent = document.getElementById(run.layer);
        for (const i of run.path) parent = parent.children[i];
        const NS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(NS, 'svg');
        const { x, y, w, h } = run.box;
        svg.setAttribute('viewBox', `${x} ${y} ${w} ${h}`);
        svg.setAttribute('width', String(w * SCALE));
        svg.setAttribute('height', String(h * SCALE));
        svg.style.display = 'block';
        // The ancestor chain (parent … the band's svg): classes and inherited styles, but no transform,
        // opacity, visibility or clipping (those stay live on the real ancestors).
        const chain = [];
        for (let a = parent; a && a.tagName !== 'svg'; a = a.parentElement) chain.unshift(a);
        let cur = svg;
        for (const a of chain) {
          const g = document.createElementNS(NS, 'g');
          for (const at of a.attributes) {
            if (/^(id|transform|opacity|visibility|display|clip-path|mask|filter|style)$/.test(at.name))
              continue;
            if (at.name.startsWith('data-')) continue;
            g.setAttribute(at.name, at.value);
          }
          const st = a.getAttribute('style');
          if (st) {
            const tmp = document.createElement('div');
            tmp.setAttribute('style', st);
            ['display', 'opacity', 'transform', 'visibility', 'clip-path', 'mask', 'filter'].forEach((p) =>
              tmp.style.removeProperty(p),
            );
            if (tmp.style.cssText) g.setAttribute('style', tmp.style.cssText);
          }
          g.style.opacity = '1';
          g.style.transform = 'none';
          cur.append(g);
          cur = g;
        }
        [...parent.children].slice(run.start, run.start + run.count).forEach((e) => {
          const c = e.cloneNode(true);
          c.removeAttribute('id');
          c.querySelectorAll('[id]').forEach((d) => d.removeAttribute('id'));
          cur.append(c);
        });
        document.getElementById('bake-host').replaceChildren(svg);
      },
      { run, theme, SCALE },
    );
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const png = await page
      .locator('#bake-host > svg')
      .screenshot({ omitBackground: true, animations: 'disabled' });
    shots[theme] = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  }
  // Tight pixel bounds over both themes (same geometry; colours may differ).
  const { info } = shots.dark;
  let l = info.width;
  let t = info.height;
  let r = -1;
  let b = -1;
  for (const theme of themes) {
    const { data } = shots[theme];
    for (let yy = 0; yy < info.height; yy++)
      for (let xx = 0; xx < info.width; xx++)
        if (data[(yy * info.width + xx) * 4 + 3] > 0) {
          if (xx < l) l = xx;
          if (xx > r) r = xx;
          if (yy < t) t = yy;
          if (yy > b) b = yy;
        }
  }
  let trim = null;
  if (r >= 0) {
    // A 2 px transparent margin (clean edges when resampled), on the even grid of the @1x copy.
    l = Math.max(0, (l - 2) & ~1);
    t = Math.max(0, (t - 2) & ~1);
    r = Math.min(info.width & ~1, (r + 4) & ~1);
    b = Math.min(info.height & ~1, (b + 4) & ~1);
    trim = { left: l, top: t, width: r - l, height: b - t };
    entry.x = run.box.x + l / SCALE;
    entry.y = run.box.y + t / SCALE;
    entry.w = trim.width / SCALE;
    entry.h = trim.height / SCALE;
    for (const theme of themes) {
      const img = sharp(shots[theme].data, { raw: shots[theme].info }).extract(trim);
      const full = await img.clone().webp({ quality: 86, alphaQuality: 90, effort: 5 }).toBuffer();
      const half = await img
        .clone()
        .resize(trim.width / 2, trim.height / 2, { kernel: 'lanczos3' })
        .webp({ quality: 86, alphaQuality: 90, effort: 5 })
        .toBuffer();
      const id = createHash('sha1').update(full).digest('hex').slice(0, 10);
      // Named by content: identical runs (the same plant in two rooms) share one file.
      const name = `${theme}.${id}`;
      if (!written.has(name)) {
        written.add(name);
        await writeFile(`${OUT}/${name}@2x.webp`, full);
        await writeFile(`${OUT}/${name}@1x.webp`, half);
        bytes += full.length + half.length;
      }
      entry.files[theme] = name;
    }
  }
  if (trim) manifest.runs.push(entry);
  if (n % 25 === 0) console.log(`  ${n}/${runs.length}`);
}

await writeFile(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
const files = await readdir(OUT);
console.log(
  `baked ${manifest.runs.length} runs → ${files.length} files, ${(bytes / 1024 / 1024).toFixed(2)} MB; errors: ${errors.length}`,
);
errors.forEach((e) => console.log('  page error:', e));
await browser.close();
