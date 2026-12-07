// Site checks for pass 5 (not story scenes): reload starts at the top with the intro, deep links
// after the intro, the favicon / site name, and the cursor ink (no trail; drawing anchored to the page).
// Usage: node scripts/shoot-site.mjs [base] [outDir]
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const [base = 'http://localhost:4173/', outDir = 'screenshots/site'] = process.argv.slice(2);
const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
await mkdir(join(outDir, 'ink'), { recursive: true });
const browser = await chromium.launch({ executablePath: CHROME });
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(ok ? 'PASS' : 'FAIL', name, detail);
};
const bootDone = (page) =>
  page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 15_000 });

/* ---------------------------------------------------------------- 1. reload */
{
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await ctx.newPage();
  await page.goto(base, { waitUntil: 'networkidle' });
  await bootDone(page);
  await page.waitForTimeout(3800);
  // Scroll half-way, then reload.
  await page.evaluate(() => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) / 2));
  await page.waitForTimeout(800);
  const before = await page.evaluate(() => scrollY);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await bootDone(page);
  await page.waitForTimeout(500);
  const after = await page.evaluate(() => ({
    y: scrollY,
    intro: document.documentElement.dataset.intro ?? null,
  }));
  await page.screenshot({ path: join(outDir, 'reload-1-intro.png') });
  check('reload: starts at the top', after.y === 0, `before=${Math.round(before)} after=${after.y}`);
  check('reload: the intro plays again', after.intro === 'playing', `data-intro=${after.intro}`);
  await page.waitForTimeout(3500);
  await page.screenshot({ path: join(outDir, 'reload-2-after-intro.png') });
  // Tab title (user decision 2026-12-05): name, role and the site's story.
  check(
    'reload: title',
    (await page.title()) === 'Mazen Matran | Software Engineer · Life of a Request',
    await page.title(),
  );
  await ctx.close();
}

/* ---------------------------------------------------------------- 2. deep link */
{
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await ctx.newPage();
  await page.goto(`${base}#experience`, { waitUntil: 'domcontentloaded' });
  await bootDone(page);
  await page.waitForTimeout(400);
  const during = await page.evaluate(() => ({
    y: scrollY,
    intro: document.documentElement.dataset.intro ?? null,
  }));
  check(
    'hash: the intro plays first, at the top',
    during.y === 0 && during.intro === 'playing',
    JSON.stringify(during),
  );
  await page.waitForFunction(() => document.documentElement.dataset.intro !== 'playing', null, {
    timeout: 8000,
  });
  await page.waitForTimeout(2200);
  const end = await page.evaluate(() => {
    const el = document.getElementById('experience');
    return {
      y: Math.round(scrollY),
      top: Math.round(el.getBoundingClientRect().top + scrollY),
      hash: location.hash,
    };
  });
  check(
    'hash: then smooth-scrolls to the section',
    Math.abs(end.y - end.top) < 4 && end.hash === '#experience',
    JSON.stringify(end),
  );
  await page.screenshot({ path: join(outDir, 'hash-experience.png') });
  await ctx.close();

  const rctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const r = await rctx.newPage();
  await r.goto(`${base}#experience`, { waitUntil: 'networkidle' });
  await bootDone(r);
  await r.waitForTimeout(600);
  const red = await r.evaluate(() => {
    const el = document.getElementById('experience');
    return { y: Math.round(scrollY), top: Math.round(el.getBoundingClientRect().top + scrollY) };
  });
  check('hash (reduced motion): instant jump', Math.abs(red.y - red.top) < 4, JSON.stringify(red));
  await rctx.close();
}

/* ---------------------------------------------------------------- 3. favicon + name */
{
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(base, { waitUntil: 'networkidle' });
  const links = await page.evaluate(() =>
    [
      ...document.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"], link[rel="manifest"]'),
    ].map((l) => l.href),
  );
  for (const href of links) {
    const res = await page.request.get(href);
    check(`icon link ${new URL(href).pathname}`, res.ok());
  }
  const manifest = await (await page.request.get(`${base}manifest.json`)).json();
  check(
    'manifest name/short_name',
    manifest.name === "Mazen's Life of a Request" && manifest.short_name === manifest.name,
  );
  for (const f of ['icons/Icon-192.png', 'icons/Icon-512.png', 'icons/Icon-maskable-512.png']) {
    check(`/${f}`, (await page.request.get(base + f)).ok());
  }
  const site = await page.evaluate(() =>
    document.querySelector('meta[property="og:site_name"]')?.getAttribute('content'),
  );
  check('og:site_name', site === "Mazen's Life of a Request", site);
  // Arabic tab title
  await page.waitForTimeout(3800);
  await page.evaluate(() =>
    [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'AR')?.click(),
  );
  await page.waitForFunction(
    () => document.documentElement.dir === 'rtl' && !document.documentElement.dataset.morphing,
    null,
    { timeout: 8000 },
  );
  check('Arabic title', (await page.title()) === 'مازن: حياة طلب', await page.title());
  // Contact sheet of every icon size on a light and a dark strip (how a tab bar shows them).
  const files = [
    ['favicon-16.png', 16],
    ['favicon.png', 32],
    ['apple-touch-icon.png', 180],
    ['icons/Icon-192.png', 192],
    ['icons/Icon-maskable-192.png', 192],
  ];
  const W = 760;
  const H = 260;
  const composites = [];
  let x = 20;
  for (const [f, size] of files) {
    const buf = Buffer.from(await (await page.request.get(base + f)).body());
    composites.push({ input: buf, left: x, top: 20 });
    if (size <= 32) {
      composites.push({ input: buf, left: x, top: 140 });
      // 4× nearest-neighbour preview of the tiny sizes
      const big = await sharp(buf)
        .resize(size * 4, size * 4, { kernel: 'nearest' })
        .png()
        .toBuffer();
      composites.push({ input: big, left: x + 40, top: 140 });
    }
    x += size + (size <= 32 ? 150 : 20);
  }
  await sharp({ create: { width: W, height: H, channels: 4, background: '#0a0a0c' } })
    .composite([
      {
        input: await sharp({ create: { width: W, height: 120, channels: 4, background: '#dfe3ea' } })
          .png()
          .toBuffer(),
        left: 0,
        top: 130,
      },
      ...composites,
    ])
    .png()
    .toFile(join(outDir, 'favicon-sheet.png'));
  // A mock tab strip: the 16px icon next to the title, as a browser tab renders it.
  await page.setContent(`<div style="font:13px system-ui;background:#dee1e6;padding:8px;width:420px">
    <div style="display:flex;gap:8px;align-items:center;background:#fff;border-radius:8px 8px 0 0;padding:8px 12px;width:260px">
    <img src="${base}favicon.svg" width="16" height="16"/><span>Mazen's Life of a Request</span></div></div>`);
  await page.waitForTimeout(300);
  await page
    .locator('div')
    .first()
    .screenshot({ path: join(outDir, 'favicon-tab.png') });
  await ctx.close();
}

/* ---------------------------------------------------------------- 4. ink */
{
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await ctx.newPage();
  await page.goto(base, { waitUntil: 'networkidle' });
  await bootDone(page);
  await page.waitForTimeout(3800);
  const mouse = page.mouse;
  let n = 0;
  const frame = async (label, clip) => {
    n += 1;
    const ext = clip ? 'jpg' : 'png';
    const file = join(outDir, 'ink', `${String(n).padStart(2, '0')}-${label}.${ext}`);
    if (clip) {
      const { type, quality, ...rect } = clip;
      await page.screenshot({ path: file, clip: rect, type, quality });
    } else await page.screenshot({ path: file });
    return file;
  };
  // Wait until the page has painted two more frames (the cursor canvas draws on gsap.ticker, which can
  // run behind wall-clock time in a busy headless browser): canvas reads then see the latest pointer.
  const settled = () =>
    page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))),
    );
  // Find an empty spot: a story gap (StorySpacer) brought into view.
  const gap = await page.evaluate(() => {
    const spacer = document.querySelector('.story-gap');
    const r = spacer.getBoundingClientRect();
    window.scrollTo(0, r.top + scrollY - 100);
    return true;
  });
  await page.waitForTimeout(1200);
  const at = await page.evaluate(() => ({ cx: innerWidth * 0.3, cy: innerHeight * 0.5 }));
  check('ink: found an empty area', gap);

  // Plain pointer moves leave NO ink (the moving trail was removed, user decision 2026-12-05). A fast
  // sweep is played in the page as real pointer events (~8ms per point), then the canvas is read.
  const sweep = (pts, buttons = 0) =>
    page.evaluate(
      async ({ pts: all, buttons: b }) => {
        const wait = (ms) => new Promise((r) => setTimeout(r, ms));
        for (const [x, y] of all) {
          (document.elementFromPoint(x, y) ?? document.body).dispatchEvent(
            new PointerEvent('pointermove', {
              bubbles: true,
              composed: true,
              clientX: x,
              clientY: y,
              pointerType: 'mouse',
              isPrimary: true,
              pointerId: 1,
              button: -1,
              buttons: b,
            }),
          );
          await wait(8);
        }
      },
      { pts, buttons },
    );
  // Lit pixel count on the ink canvas, away from the cursor node at (px, py) and its hover ring
  // (r = 28, drawn when the pointer ends over a link).
  const inkStats = (px, py) =>
    page.evaluate(
      ({ px: x0, py: y0 }) => {
        const c = document.querySelector('canvas[data-ink]');
        const { width: w, height: h } = c;
        const d = c.getContext('2d').getImageData(0, 0, w, h).data;
        const dpr = w / innerWidth;
        let max = 0;
        let k = 0;
        const box = [Infinity, Infinity, -Infinity, -Infinity];
        for (let y = 0; y < h; y += 2)
          for (let x = 0; x < w; x += 2) {
            const ex = x / dpr - x0;
            const ey = y / dpr - y0;
            if (ex * ex + ey * ey < 34 * 34) continue;
            const a = d[(y * w + x) * 4 + 3];
            if (a > 8) {
              k++;
              box[0] = Math.min(box[0], x / dpr);
              box[1] = Math.min(box[1], y / dpr);
              box[2] = Math.max(box[2], x / dpr);
              box[3] = Math.max(box[3], y / dpr);
            }
            max = Math.max(max, a);
          }
        return { max: max / 255, k, box: k ? box.map(Math.round) : null };
      },
      { px, py },
    );
  const sweepPts = Array.from({ length: 31 }, (_, i) => [200 + i * 25, 300 + Math.sin(i / 4) * 80]);
  const sweepEnd = sweepPts[sweepPts.length - 1];
  await sweep(sweepPts);
  // Let the cursor canvas draw the node at the sweep's end (it renders on the next frames).
  await settled();
  const tA = await inkStats(...sweepEnd);
  await frame('move-no-trail');
  check('ink: plain pointer moves leave no trail', tA.k === 0, `pixels=${tA.k} at ${JSON.stringify(tA.box)}`);

  // Drawing: a face (head circle, two eyes, a smile) on empty space.
  const { cx, cy } = at;
  const circle = (x, y, r, k = 28, a0 = 0, a1 = Math.PI * 2) =>
    Array.from({ length: k + 1 }, (_, i) => {
      const a = a0 + ((a1 - a0) * i) / k;
      return [x + r * Math.cos(a), y + r * Math.sin(a)];
    });
  // Playwright's mouse is ~25ms per move (a face would take 3s+, longer than the 2s ink life), so
  // the strokes are played inside the page as real pointer events at a fast human pace (~8ms/point),
  // targeted at whatever element is under each point (like a real mouse).
  const strokes = [
    circle(cx, cy, 120, 36),
    circle(cx - 42, cy - 30, 12, 12),
    circle(cx + 42, cy - 30, 12, 12),
    circle(cx, cy + 10, 60, 16, Math.PI * 0.15, Math.PI * 0.85),
  ];
  let mx = 0;
  let my = 0;
  const tDraw = Date.now();
  await page.evaluate(async (all) => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const fire = (type, x, y, buttons) => {
      const el = document.elementFromPoint(x, y) ?? document.body;
      el.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          composed: true,
          clientX: x,
          clientY: y,
          pointerType: 'mouse',
          isPrimary: true,
          pointerId: 1,
          button: type === 'pointermove' ? -1 : 0,
          buttons,
        }),
      );
    };
    for (const pts of all) {
      fire('pointermove', pts[0][0], pts[0][1], 0);
      fire('pointerdown', pts[0][0], pts[0][1], 1);
      for (const [x, y] of pts.slice(1)) {
        fire('pointermove', x, y, 1);
        await wait(8);
      }
      const [lx, ly] = pts[pts.length - 1];
      fire('pointerup', lx, ly, 0);
      await wait(30);
    }
  }, strokes);
  console.log('  face drawn in', Date.now() - tDraw, 'ms');
  // The cursor node sits where the last stroke ended (excluded from the ink measurement).
  const last = strokes[strokes.length - 1];
  mx = last[last.length - 1][0];
  my = last[last.length - 1][1];
  const inkState = (win = null) =>
    page.evaluate(
      ({ mx: px, my: py, win: r }) => {
        const c = document.querySelector('canvas[data-ink]');
        const { width: w, height: h } = c;
        const d = c.getContext('2d').getImageData(0, 0, w, h).data;
        let sx = 0;
        let sy = 0;
        let k = 0;
        const dpr = w / innerWidth;
        for (let y = 0; y < h; y += 2)
          for (let x = 0; x < w; x += 2) {
            const ex = x / dpr - px;
            const ey = y / dpr - py;
            if (ex * ex + ey * ey < 20 * 20) continue; // the cursor node
            if (r && (x / dpr < r.x0 || x / dpr > r.x1 || y / dpr < r.y0 || y / dpr > r.y1)) continue;
            // Core strokes only (alpha well above the glow at 0.18). A 128 cut, not 200: at the
            // fractional offsets a smooth scroll leaves, anti-aliasing moves many 5px-wide core pixels
            // across 200, which made the count jitter by ~10% between two identical drawings.
            if (d[(y * w + x) * 4 + 3] > 128) {
              sx += x / dpr;
              sy += y / dpr;
              k++;
            }
          }
        return { k, cx: k ? sx / k : 0, cy: k ? sy / k : 0 };
      },
      { mx, my, win },
    );
  // The smile (drawn last, so still fully visible on both frames) is the reference stroke.
  const smile = (dy) => ({ x0: cx - 80, x1: cx + 80, y0: cy + 15 - dy, y1: cy + 90 - dy });
  // Measure, scroll 300px with the wheel, measure again: all within the 1.5s hold of every point.
  const clip = { x: cx - 260, y: cy - 520, width: 520, height: 720, type: 'jpeg', quality: 85 };
  // Park the cursor away from the smile.
  mx = cx + 300;
  my = cy + 200;
  await page.mouse.move(mx, my);
  await settled();
  const s1 = await inkState(smile(0));
  const f1 = await frame('draw-face', clip);
  const y0 = await page.evaluate(() => scrollY);
  await page.mouse.wheel(0, 300);
  await page
    .waitForFunction((t) => Math.abs(scrollY - t) < 0.5, y0 + 300, { polling: 'raf', timeout: 2000 })
    .catch(() => {});
  const y1 = await page.evaluate(() => scrollY);
  await settled();
  const s2 = await inkState(smile(y1 - y0));
  console.log('  face drawn + scrolled + measured in', Date.now() - tDraw, 'ms');
  await frame('draw-face-after-scroll', clip);
  const moved = s1.cy - s2.cy;
  check(
    'ink: the drawing scrolls with the page',
    s1.k > 50 &&
      Math.abs(s1.k - s2.k) < s1.k * 0.1 &&
      Math.abs(moved - (y1 - y0)) <= 3 &&
      Math.abs(s1.cx - s2.cx) <= 2,
    `scroll=${Math.round(y1 - y0)} drawing moved=${moved.toFixed(1)} (x drift ${(s1.cx - s2.cx).toFixed(1)}) pixels=${s1.k}/${s2.k}`,
  );
  // Hover elsewhere while the drawing is still visible: still no trail.
  await mouse.move(cx + 400, cy - 200, { steps: 4 });
  await mouse.move(cx + 600, cy + 100, { steps: 4 });
  const trailOff = await page.evaluate(
    ({ x, y }) => {
      const c = document.querySelector('canvas[data-ink]');
      const dpr = c.width / innerWidth;
      const d = c.getContext('2d').getImageData((x + 380) * dpr, (y - 260) * dpr, 160 * dpr, 140 * dpr).data;
      let a = 0;
      for (let i = 3; i < d.length; i += 4) a = Math.max(a, d[i]);
      return a < 30;
    },
    { x: cx, y: cy },
  );
  check('ink: no trail while a drawing is visible', trailOff);
  mx = cx + 600;
  my = cy + 100;
  const sel = await page.evaluate(() => window.getSelection()?.toString() ?? '');
  check('ink: no text selected by drawing', sel === '', JSON.stringify(sel.slice(0, 40)));
  await page.waitForTimeout(2300);
  await frame('draw-faded');
  const s3 = await inkState();
  check('ink: the drawing fades out (~2s)', s3.k === 0, `pixels=${s3.k}`);
  // Plain moves after the drawing faded: still no ink.
  await sweep(Array.from({ length: 21 }, (_, i) => [300 + i * 20, 500]));
  mx = 700;
  my = 500;
  await settled();
  const s4 = await inkStats(mx, my);
  await frame('move-after-draw');
  check('ink: plain moves after a drawing leave no ink', s4.k === 0, `pixels=${s4.k}`);

  // Dragging that starts on text selects text and draws nothing.
  await page.waitForTimeout(1000);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(800);
  const p = await page.evaluate(() => {
    const el = [...document.querySelectorAll('main p')].find(
      (e) => e.getBoundingClientRect().top > 80 && e.textContent.length > 40,
    );
    const r = document.createRange();
    r.selectNodeContents(el);
    const rect = r.getClientRects()[0];
    return { x: rect.left + 4, y: rect.top + rect.height / 2, w: rect.width };
  });
  await mouse.move(p.x, p.y);
  await mouse.down();
  await mouse.move(p.x + Math.min(200, p.w - 10), p.y, { steps: 10 });
  await mouse.up();
  const selText = await page.evaluate(() => window.getSelection()?.toString() ?? '');
  const drew = await page.evaluate(() => document.documentElement.dataset.inking !== undefined);
  check('ink: drag on text selects text', selText.length > 3 && !drew, JSON.stringify(selText.slice(0, 30)));
  await frame('text-select');
  await page.evaluate(() => window.getSelection()?.removeAllRanges());

  // A short empty click still pings.
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    const spacer = document.querySelector('.story-gap');
    window.scrollTo(0, spacer.getBoundingClientRect().top + scrollY - 100);
  });
  await page.waitForTimeout(900);
  await mouse.click(cx, cy);
  await page.waitForTimeout(150);
  const pings = await page.evaluate(() => document.querySelectorAll('[style*="ping-ring"]').length);
  await frame('empty-click-ping');
  check('ink: a short empty click still pings', pings > 0, `pings=${pings}`);

  // A link click still works (nav link scrolls).
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(600);
  await page.locator('nav a[href="#contact"]').first().click();
  await page.waitForTimeout(1600);
  const nav = await page.evaluate(() => Math.round(scrollY));
  check('ink: link clicks still work', nav > 1000, `scrollY=${nav}`);
  await writeFile(join(outDir, 'ink', 'frames.json'), JSON.stringify({ f1, s1, s2, s3, s4 }, null, 2));
  await ctx.close();
}

await browser.close();
await writeFile(join(outDir, 'report-site.json'), JSON.stringify(results, null, 2));
const failed = results.filter((r) => !r.ok);
console.log(failed.length ? `${failed.length} FAILED` : 'all passed');
