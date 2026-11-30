// Pass 7 site checks (STORY.md "PACING" spacing + holds, "Color system" theme toggle and flicker),
// plus the full-page screenshots in both themes.
// Usage: node scripts/check-pass7.mjs [base] [outDir] [all|holds|flicker|theme|fullpage]
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const [base = 'http://localhost:4173/', outDir = 'screenshots/pass7', only = 'all'] = process.argv.slice(2);
const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const IDS = ['home', 'about', 'skills', 'projects', 'experience', 'contact', 'footer'];
await mkdir(outDir, { recursive: true });
const browser = await chromium.launch({ executablePath: CHROME });
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(ok ? 'PASS' : 'FAIL', name, typeof detail === 'string' ? detail : JSON.stringify(detail));
};

async function open(
  viewport,
  { theme = 'dark', locale = 'en', reducedMotion = 'no-preference', debug = false } = {},
) {
  const ctx = await browser.newContext({ viewport, reducedMotion });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.error('pageerror:', e.message));
  await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
  await page.goto(`${base}${debug ? '?debug' : ''}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 15_000 });
  await page.waitForTimeout(reducedMotion === 'reduce' ? 400 : 4200);
  if (locale === 'ar') {
    await page.evaluate(() =>
      [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'AR')?.click(),
    );
    await page.waitForFunction(() => document.documentElement.dir === 'rtl');
    await page.waitForTimeout(800);
  }
  if (debug) await page.addStyleTag({ content: '[data-story-debug]{visibility:hidden!important}' });
  return page;
}

/* ------------------------------------------------------------------ holds + peek */
/** Samples the page every vh/10 and finds the holds: runs where every section stands still. */
async function holdsOf(page) {
  return page.evaluate(async (ids) => {
    const vh = innerHeight;
    const max = document.documentElement.scrollHeight - vh;
    const header = document.querySelector('header').getBoundingClientRect().bottom;
    const rects = () => ids.map((id) => document.getElementById(id).getBoundingClientRect());
    const samples = [];
    for (let s = 0; s <= max; s += Math.round(vh / 10)) {
      window.scrollTo(0, s);
      samples.push({ s, r: rects().map((b) => [b.top, b.bottom]) });
    }
    // A hold = consecutive samples where the visible sections do not move.
    const holds = [];
    let run = null;
    for (let i = 1; i < samples.length; i++) {
      // Only on-screen sections count (content below the screen may keep moving: it is outside the hold).
      const still = samples[i].r.every(
        (x, k) => x[1] <= 0 || x[0] >= vh || Math.abs(x[0] - samples[i - 1].r[k][0]) < 0.5,
      );
      if (still)
        run = run
          ? { ...run, to: samples[i].s }
          : { from: samples[i - 1].s, to: samples[i].s, r: samples[i].r };
      else if (run) {
        holds.push(run);
        run = null;
      }
    }
    if (run) holds.push(run);
    const pad = ids.map((id) => parseFloat(getComputedStyle(document.getElementById(id)).paddingTop) || 0);
    return {
      scrollVh: max / vh,
      vh,
      header,
      holds: holds.map((h) => {
        // The held section: the last one whose top is above the bottom of the screen minus the peek.
        const onScreen = h.r.map(([t, b]) => b > header && t < vh);
        const next = onScreen.lastIndexOf(true);
        const held = next - 1;
        const prev = held - 1;
        return {
          len: +((h.to - h.from) / vh).toFixed(2),
          held: ids[held],
          next: ids[next],
          nextContentTop: Math.round(h.r[next][0] + pad[next]),
          prevBottom: prev >= 0 ? Math.round(h.r[prev][1]) : null,
        };
      }),
    };
  }, IDS);
}

if (only === 'all' || only === 'holds') {
  for (const [tag, viewport, locale] of [
    ['en-1920', { width: 1920, height: 1080 }, 'en'],
    ['ar-1920', { width: 1920, height: 1080 }, 'ar'],
    ['en-1280', { width: 1280, height: 800 }, 'en'],
    ['ar-1280', { width: 1280, height: 800 }, 'ar'],
    ['en-375', { width: 375, height: 812 }, 'en'],
    ['ar-375', { width: 375, height: 812 }, 'ar'],
  ]) {
    const page = await open(viewport, { locale });
    const r = await holdsOf(page);
    const real = r.holds.filter((h) => h.len >= 0.5);
    check(`${tag}: scroll length 30 vh`, Math.abs(r.scrollVh - 30) < 0.3, `${r.scrollVh.toFixed(2)} vh`);
    check(
      `${tag}: 6 holds, one per transition`,
      real.length === 6,
      real.map((h) => `${h.held}>${h.next} ${h.len}vh`).join(' | '),
    );
    check(
      `${tag}: next section peeks in at every hold`,
      real.every((h) => h.nextContentTop < r.vh - 8),
      real.map((h) => `${h.next}@${h.nextContentTop}`).join(' '),
    );
    check(
      `${tag}: previous section never visible at the top`,
      real.every((h) => h.prevBottom === null || h.prevBottom <= r.header),
      real.map((h) => h.prevBottom).join(' '),
    );
    // Navigation lands each section's top at the top of the screen (hold-aware offsets).
    const nav = await page.evaluate(async (ids) => {
      const out = [];
      for (const id of ids.slice(1, -1)) {
        const link = document.querySelector(`header nav a[href="#${id === 'projects' ? 'projects' : id}"]`);
        if (!link) continue;
        link.click();
        await new Promise((res) => setTimeout(res, 1500));
        out.push([id, Math.round(document.getElementById(id).getBoundingClientRect().top)]);
      }
      return out;
    }, IDS);
    if (nav.length)
      check(
        `${tag}: nav links land on the section`,
        nav.every(([, t]) => Math.abs(t) <= 2),
        JSON.stringify(nav),
      );
    await page.close();
  }
}

/* ------------------------------------------------------------------ flicker */
if (only === 'all' || only === 'flicker') {
  for (const reduced of [false, true]) {
    const page = await open(
      { width: 1920, height: 1080 },
      { reducedMotion: reduced ? 'reduce' : 'no-preference' },
    );
    const secs = reduced ? 6 : 30;
    const trace = await page.evaluate(async (secs) => {
      const signs = [...document.querySelectorAll('[id$="-sign"]')];
      const out = signs.map(() => []);
      const t0 = performance.now();
      while (performance.now() - t0 < secs * 1000) {
        signs.forEach((s, i) => out[i].push([performance.now() - t0, +getComputedStyle(s).opacity]));
        await new Promise((r) => requestAnimationFrame(r));
      }
      return { ids: signs.map((s) => s.id), out };
    }, secs);
    // A flash = the opacity dipping below 0.6.
    const flashes = trace.out.map((series) => {
      const starts = [];
      let low = false;
      for (const [t, o] of series) {
        if (o < 0.6 && !low) starts.push(t);
        low = o < 0.6;
      }
      return starts;
    });
    const perSecond = Math.max(
      0,
      ...flashes.map((st) => Math.max(0, ...st.map((t) => st.filter((u) => u >= t && u < t + 1000).length))),
    );
    const total = flashes.reduce((n, st) => n + st.length, 0);
    const minOpacity = Math.min(...trace.out.flat().map(([, o]) => o));
    if (reduced)
      check(
        'flicker: off under reduced motion',
        total === 0 && minOpacity === 1,
        `min opacity ${minOpacity}`,
      );
    else {
      check(
        'flicker: signs flicker, rarely',
        total > 0 && total <= trace.ids.length * 10,
        `${total} flashes in ${secs}s over ${trace.ids.length} signs`,
      );
      check(
        'flicker: at most 2 flashes in any second per light (< 3/s)',
        perSecond <= 2,
        `max ${perSecond}/s`,
      );
    }
    await page.close();
  }
}

/* ------------------------------------------------------------------ theme toggle */
if (only === 'all' || only === 'theme') {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  const first = await page.evaluate(() => ({
    theme: document.documentElement.dataset.theme ?? 'dark',
    boot:
      document.getElementById('boot') && getComputedStyle(document.getElementById('boot')).backgroundColor,
  }));
  check(
    'theme: dark by default (first paint)',
    first.theme === 'dark' && first.boot === 'rgb(10, 10, 12)',
    JSON.stringify(first),
  );
  await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 15_000 });
  await page.waitForTimeout(4200);
  const btn = page.locator('[data-theme-toggle]').first();
  const before = await btn.getAttribute('aria-label');
  await btn.click();
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => ({
    theme: document.documentElement.dataset.theme,
    stored: localStorage.getItem('theme'),
    bg: getComputedStyle(document.documentElement).backgroundColor,
    meta: document.querySelector('meta[name="theme-color"]').getAttribute('content'),
    pressed: document.querySelector('[data-theme-toggle]').getAttribute('aria-pressed'),
    label: document.querySelector('[data-theme-toggle]').getAttribute('aria-label'),
  }));
  check(
    'theme: toggle switches to light and remembers it',
    after.theme === 'light' &&
      after.stored === 'light' &&
      after.bg === 'rgb(250, 248, 245)' &&
      after.pressed === 'true',
    JSON.stringify({ before, ...after }),
  );
  await page.reload({ waitUntil: 'domcontentloaded' });
  const reload = await page.evaluate(() => ({
    theme: document.documentElement.dataset.theme,
    boot:
      document.getElementById('boot') && getComputedStyle(document.getElementById('boot')).backgroundColor,
  }));
  check(
    'theme: light survives a reload with no flash (first paint is light)',
    reload.theme === 'light' && reload.boot === 'rgb(250, 248, 245)',
    JSON.stringify(reload),
  );
  await ctx.close();
}

/* ------------------------------------------------------------------ full-page screenshots */
/**
 * Two kinds, both themes:
 *  - fullpage-*: the whole page laid out (holds collapsed), as one tall image over the story at the top;
 *  - journey-*: what a visitor sees, one viewport frame at the start, at every hold and at the end,
 *    stacked into one image.
 */
if (only === 'all' || only === 'fullpage') {
  for (const theme of ['dark', 'light']) {
    for (const viewport of [
      { width: 1920, height: 1080 },
      { width: 1280, height: 800 },
      { width: 375, height: 812 },
    ]) {
      const tag = `${theme}-${viewport.width}`;
      const page = await open(viewport, { theme, debug: true });
      // Journey strip: the start, the middle of every hold, the end.
      const marks = await page.evaluate((ids) => {
        const vh = innerHeight;
        const max = document.documentElement.scrollHeight - vh;
        const pts = [0];
        let prev = null;
        let runStart = null;
        for (let s = 0; s <= max; s += Math.round(vh / 10)) {
          window.scrollTo(0, s);
          const rs = ids.map((id) => document.getElementById(id).getBoundingClientRect());
          const t = rs.map((b) => b.top);
          const still =
            prev && rs.every((b, k) => b.bottom <= 0 || b.top >= vh || Math.abs(b.top - prev[k]) < 0.5);
          if (still && runStart === null) runStart = s;
          if (!still && runStart !== null) {
            if (s - runStart > vh / 2) pts.push(Math.round((runStart + s) / 2));
            runStart = null;
          }
          prev = t;
        }
        pts.push(max);
        return { pts, max };
      }, IDS);
      const frames = [];
      for (const s of marks.pts) {
        await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), s);
        await page
          .waitForFunction((v) => Math.abs(window.__story.timeline.progress() - v) < 0.001, s / marks.max, {
            timeout: 10_000,
            polling: 'raf',
          })
          .catch(() => {});
        await page.waitForTimeout(350);
        frames.push(await page.screenshot());
      }
      const scale = viewport.width >= 1280 ? 0.5 : 1;
      const fw = Math.round(viewport.width * scale);
      const fh = Math.round(viewport.height * scale);
      const tiles = await Promise.all(frames.map((f) => sharp(f).resize(fw, fh).png().toBuffer()));
      const bg = theme === 'dark' ? '#0a0a0c' : '#faf8f5';
      await sharp({ create: { width: fw, height: (fh + 12) * tiles.length, channels: 4, background: bg } })
        .composite(tiles.map((input, i) => ({ input, top: i * (fh + 12), left: 0 })))
        .png()
        .toFile(join(outDir, `journey-${tag}.png`));
      // Full page, holds collapsed (the content as one continuous page).
      await page.evaluate(() => {
        window.scrollTo(0, 0);
        document
          .querySelectorAll('.story-hold-room')
          .forEach((r) => ((r.dataset.h = r.style.height), (r.style.height = '0px')));
        document.documentElement.classList.add('holds-static');
      });
      await page.waitForTimeout(400);
      await page.screenshot({ path: join(outDir, `fullpage-${tag}.png`), fullPage: true });
      check(`fullpage ${tag}: written`, true, `${marks.pts.length} journey frames`);
      await page.close();
    }
  }
}

await writeFile(join(outDir, 'check-pass7.json'), JSON.stringify(results, null, 2));
const failed = results.filter((r) => !r.ok);
console.log(failed.length ? `${failed.length} FAILED` : 'all pass7 checks passed');
await browser.close();
process.exitCode = failed.length ? 1 : 0;
