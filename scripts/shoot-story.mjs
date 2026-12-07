// Story screenshots + checks (dev only). Uses the installed Chrome via playwright-core.
// Usage: node scripts/shoot-story.mjs [baseUrl=http://localhost:4173/] [outDir=screenshots/story] [only=all|shots|checks|pacing|feel|bodies|props]
//
// Covers STORY.md "Verify before handing back":
//  1. Intro mid-way + key frames (scroll-driven, waiting for the smoothed scrub to settle):
//     1920×1080 EN (+ story-only), 1280×800 EN, 1280×800 AR, 1920×1080 AR.
//  2. Close-ups of the arm gestures in every section and every SHIP beat (reach, press with the dimmed light, release, relief), 2×.
//  3. Mobile and reduced-motion spot checks.
//  4. Checks (detached scrub, 0.001 steps forward + backward + random jumps), at 1280/1920 EN/AR:
//     head always ON the guide line and stopped exactly on each head point; one head; the line, all
//     flights and the head inside the 4% viewport margins; line + flights smooth (no corners); the
//     head, flights and every burst identical in both directions; tone order; devices clear; focal coverage.
//     Arms: bone lengths 92 / 82 (joint to joint), elbow 0-145 deg, shoulder -185..+55, wrist +-70,
//     hands on their contact targets (< 2 units), no arm segment through a desk slab.
//  4b. Pacing (pass 8: no pinning; story time is mapped onto the real section positions): scroll
//     per section and per trip / flight (reported), and the worst horizontal jump of the head /
//     shock / signal / zip in one 100px wheel step (reported) at 1920, 1280 and 375. The section-map
//     checks (trips in the gaps, landings, no dead scroll) are in scripts/check-pass8.mjs.
//  5. Feel: a real mouse-wheel step and a trackpad-like swipe, sampled per frame, for several
//     scrub / Lenis-lerp pairs (latency, time to 90%, step evenness, overshoot).
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { chromium } from 'playwright-core';

const [base = 'http://localhost:4173/', outDir = 'screenshots/story', only = 'all'] = process.argv.slice(2);
const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const KEY_FRAMES = [0, 0.06, 0.12, 0.2, 0.28, 0.36, 0.44, 0.53, 0.62, 0.71, 0.8, 0.9, 1];
const CLOSEUPS = [
  ['s0-1-desk', 0],
  ['s0-2-relaxed', 0.07],
  ['s1-1-typing', 0.17],
  ['s1-2-pause', 0.188],
  ['s1-3-typing-again', 0.22],
  ['s2-keys-head', 0.36],
  ['s3-1-rest', 0.49],
  ['s3-2-palm', 0.52],
  ['s4-1-reach', 0.657],
  ['s4-2-press-dimmed', 0.6652],
  ['s4-3-release', 0.676],
  ['s4-4-relief-start', 0.71],
  ['s4-5-relief', 0.745],
  ['s4-6-final-hold', 0.77],
  ['s4-7-head-left', 0.8],
  ['s5-thumbs-up', 0.9],
];
/** Full-body close-ups (STORY.md Verify: clothing + body detail): [name, progress, rig id]. */
const BODY_SHOTS = [
  ['client-s0', 0.02, 's0-client'],
  ['ops-s1', 0.215, 's1-ops'],
  ['dev-black-s2', 0.36, 's2-dev'],
  ['dev-meeting-s3', 0.52, 's3-dev'],
  ['dev-black-s4-reach', 0.657, 's4-dev'],
  ['dev-black-s4-relief', 0.76, 's4-dev'],
  ['client-s5-thumbs-up', 0.9, 's5-client'],
];
/** S0 intro gesture (time-based, before any scroll): chin, "aha", desk. [wait ms, name] */
const INTRO_SHOTS = [
  [420, 'intro-a-chin-flicker'],
  [900, 'intro-b-aha'],
  [1100, 'intro-c-desk'],
];
/** Hold points: [label, progress, selector of the main points to check]. */
const FOCAL_CHECKS = [
  ['s0 client', 0.02, '[data-scene="s0"] [data-focal="true"]'],
  ['s0 satellite', 0.108, '[data-scene="s0"] [data-focal="satellite"]'],
  ['s1 ops+server', 0.215, '[data-scene="s1"] [data-focal="true"]'],
  ['s2 dev', 0.36, '[data-scene="s2"] [data-focal="true"]'],
  ['s3 meeting', 0.545, '[data-scene="s3"] [data-focal="true"]'],
  ['s4 reach', 0.657, '[data-scene="s4"] [data-focal="true"]'],
  ['s4 relief', 0.76, '[data-scene="s4"] [data-focal="true"]'],
  ['s5 delivered', 0.95, '[data-scene="s5"] [data-focal="true"]'],
];
/** Head stops to verify: [scene index, stop key, progress where the head must rest there]. */
const STOP_CHECKS = [
  [0, 'dock', 0.02],
  [1, 'dock', 0.2],
  [2, 'dock', 0.35],
  [3, 'dock', 0.52],
  [4, 'dock', 0.638],
  [4, 'tension', 0.659],
  [4, 'slam', 0.667],
  [4, 'relief', 0.76],
  [5, 'dock', 0.95],
];
/** STORY.md PACING inputs (absolute progress): sections, head trips (depart to arrive), flights. */
const SECTIONS = [
  ['s0', 0, 0.12],
  ['s1', 0.12, 0.28],
  ['s2', 0.28, 0.44],
  ['s3', 0.44, 0.62],
  ['s4', 0.62, 0.8],
  ['s5', 0.8, 1],
];
const TRIPS = [
  ['trip s0>s1', 0.034, 0.155],
  ['trip s1>s2', 0.238, 0.3],
  ['trip s2>s3', 0.398, 0.462],
  ['trip s3>s4', 0.572, 0.632],
  ['trip s4>s5', 0.772, 0.836],
  ['flight shock', 0.04, 0.1],
  ['flight signal', 0.108, 0.17],
  ['flight zip', 0.672, 0.858],
];
/** Desk slabs per scene (local x range; top at DESK_Y = 640). No arm segment may pass through one. */
const DESKS = { s0: [830, 1330], s5: [830, 1330], s2: [790, 1345], s3: [790, 1345], s4: [790, 1345] };
/** THEME=light shoots the light theme (pass 7). */
const THEME = process.env.THEME === 'light' ? 'light' : 'dark';
const url = (extra = '') => `${base}?debug${extra}`;
/**
 * Geometry checks measure every scene's elements: `&bake` keeps all scenes rendered and all art live
 * SVG (no render window, no baked images; the baked images are checked against live SVG separately).
 */
const CHECK_PARAMS = only === 'checks' ? '&bake' : '';

await mkdir(outDir, { recursive: true });
const browser = await chromium.launch({ executablePath: CHROME });
const report = { shots: [], focal: [], checks: [], feel: [] };
const pct = (p) => String(Math.round(p * 1000)).padStart(4, '0');

async function open(
  viewport,
  { reducedMotion = 'no-preference', locale = 'en', scale = 1, tuning = null } = {},
) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: scale, reducedMotion });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.error('pageerror:', e.message));
  await page.addInitScript((t) => localStorage.setItem('theme', t), THEME);
  if (tuning) {
    await page.addInitScript((t) => {
      localStorage.setItem('story.scrub', String(t.scrub));
      localStorage.setItem('story.lerp', String(t.lerp));
    }, tuning);
  } else {
    await page.addInitScript(() => {
      localStorage.removeItem('story.scrub');
      localStorage.removeItem('story.lerp');
    });
  }
  await page.goto(url(CHECK_PARAMS), { waitUntil: 'networkidle' });
  await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 15_000 });
  await page.waitForFunction(() => Boolean(window.__story), null, { timeout: 15_000 });
  await page.waitForTimeout(reducedMotion === 'reduce' ? 300 : 3800); // let the intro finish
  if (locale === 'ar') {
    await page.evaluate(() =>
      [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'AR')?.click(),
    );
    // The language switch animates (lib/localeMorph.ts): wait for it to land.
    await page.waitForFunction(
      () => document.documentElement.dir === 'rtl' && !document.documentElement.dataset.morphing,
      null,
      { timeout: 8000 },
    );
    await page.waitForTimeout(300);
  }
  await page.evaluate(() => {
    const el = document.querySelector('[data-story-debug]');
    if (el) el.style.visibility = 'hidden';
  });
  return page;
}

const setStoryOnly = (page, on) =>
  page.evaluate((o) => {
    if (o) document.documentElement.dataset.storyOnly = '';
    else delete document.documentElement.dataset.storyOnly;
  }, on);

/** Scrolls to a progress and waits until the smoothed scrub has settled there. */
async function scrollToProgress(page, p) {
  await page.evaluate((v) => {
    // The section map gives the scroll position of a story time (no pinning: lib/scrollMap.ts).
    window.scrollTo({ top: window.__story.scrollFor(v), behavior: 'instant' });
  }, p);
  await page
    .waitForFunction((v) => Math.abs(window.__story.timeline.progress() - v) < 0.0006, p, {
      timeout: 10_000,
      polling: 'raf',
    })
    .catch(() => {});
  await page.waitForTimeout(250);
}

/** Detached: sets the timeline progress directly (exact frames for close-ups and checks). */
const setProgress = (page, p) =>
  page.evaluate((v) => {
    window.__story.detach(true);
    window.__story.timeline.progress(v);
  }, p);

async function shoot(page, name, opts = {}) {
  const file = join(outDir, `${name}.png`);
  await page.screenshot({ path: file, ...opts });
  report.shots.push(file);
}

/** Screen rect of a focal group: union of its visible shapes (glows, shadows, hidden fx excluded). */
async function focalCheck(page, label, selector) {
  return page.evaluate(
    ({ label, selector }) => {
      const w = innerWidth;
      const h = innerHeight;
      const header = document.querySelector('header')?.getBoundingClientRect().bottom ?? 64;
      const rtl = document.documentElement.dir === 'rtl';
      const colEdge = w >= 1024 ? (rtl ? w * 0.42 : w * 0.58) : null;
      const visible = (el, root) => {
        for (let n = el; n && n !== root.parentElement; n = n.parentElement) {
          if (getComputedStyle(n).opacity === '0' || n.hasAttribute('data-nofocal')) return false;
        }
        const fill = el.getAttribute('fill') ?? '';
        return !fill.startsWith('url(#story-glow') && !fill.startsWith('url(#story-shadow');
      };
      const panels = [...document.querySelectorAll('main .panel, footer .panel')]
        .map((p) => p.getBoundingClientRect())
        .filter((r) => r.bottom > 0 && r.top < h && r.width > 0);
      return [...document.querySelectorAll(selector)].map((g, i) => {
        let r = null;
        g.querySelectorAll('rect, path, circle, ellipse, text, line, polygon').forEach((el) => {
          if (!visible(el, g)) return;
          const b = el.getBoundingClientRect();
          if (b.width === 0 && b.height === 0) return;
          r = r
            ? {
                l: Math.min(r.l, b.left),
                t: Math.min(r.t, b.top),
                r: Math.max(r.r, b.right),
                b: Math.max(r.b, b.bottom),
              }
            : { l: b.left, t: b.top, r: b.right, b: b.bottom };
        });
        if (!r) return { label: `${label} #${i}`, ok: true, note: 'nothing visible' };
        const problems = [];
        if (r.l < 0 || r.r > w) problems.push('off-screen x');
        if (r.t < header || r.b > h) problems.push(`off-screen y (${Math.round(r.t)}–${Math.round(r.b)})`);
        if (colEdge !== null && (rtl ? r.r > colEdge : r.l < colEdge))
          problems.push('crosses content column');
        if (panels.some((p) => p.left < r.r && p.right > r.l && p.top < r.b && p.bottom > r.t))
          problems.push('under a panel');
        return {
          label: `${label} #${i}`,
          ok: problems.length === 0,
          rect: [r.l, r.t, r.r, r.b].map(Math.round),
          problems,
        };
      });
    },
    { label, selector },
  );
}

/* ---------------------------------------------------------------- 1 + 2 + 3. screenshots */
if (only === 'all' || only === 'shots') {
  // Intro (mid-way: flicker, glow, zoom).
  {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    await page.goto(url(), { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 15_000 });
    for (const [wait, name] of INTRO_SHOTS) {
      await page.waitForTimeout(wait);
      await shoot(page, name);
    }
    await page.close();
  }
  for (const [tag, viewport, locale, storyOnlyToo] of [
    ['en-1920', { width: 1920, height: 1080 }, 'en', true],
    ['en-1280', { width: 1280, height: 800 }, 'en', false],
    ['ar-1280', { width: 1280, height: 800 }, 'ar', false],
    ['ar-1920', { width: 1920, height: 1080 }, 'ar', false],
  ]) {
    const page = await open(viewport, { locale });
    for (const p of KEY_FRAMES) {
      await scrollToProgress(page, p);
      await shoot(page, `${tag}-p${pct(p)}`);
      if (storyOnlyToo) {
        await setStoryOnly(page, true);
        await page.waitForTimeout(800);
        await shoot(page, `${tag}-p${pct(p)}-story`);
        await setStoryOnly(page, false);
        await page.waitForTimeout(300);
      }
    }
    for (const [label, p, selector] of FOCAL_CHECKS) {
      await scrollToProgress(page, p);
      for (const r of await focalCheck(page, `${tag} ${label}`, selector)) report.focal.push(r);
    }
    await page.close();
  }
  // Close-ups (2×, story only, cropped to the story area).
  {
    const page = await open({ width: 1920, height: 1080 }, { scale: 2 });
    await setStoryOnly(page, true);
    await page.waitForTimeout(800);
    for (const [name, p] of CLOSEUPS) {
      await setProgress(page, p);
      await page.waitForTimeout(220);
      await shoot(page, `closeup-${name}`, { clip: { x: 1060, y: 250, width: 860, height: 660 } });
    }
    await page.close();
  }
  await shootBodies();
  for (const [label, viewport, opts, frames] of [
    ['mobile', { width: 375, height: 812 }, {}, [0, 0.53, 1]],
    ['reduced', { width: 1440, height: 900 }, { reducedMotion: 'reduce' }, [0.2, 0.53, 0.71, 1]],
  ]) {
    const page = await open(viewport, opts);
    for (const p of frames) {
      await scrollToProgress(page, p);
      await shoot(page, `${label}-p${pct(p)}`);
    }
    await page.close();
  }
}

/** Full-body close-ups at 2×: the rig (both layers) + the docked head, story only. */
async function shootBodies() {
  const page = await open({ width: 1920, height: 1080 }, { scale: 2 });
  await setStoryOnly(page, true);
  await page.waitForTimeout(800);
  for (const [name, p, rig] of BODY_SHOTS) {
    await setProgress(page, p);
    await page.evaluate(() => window.__story.solveArms());
    await page.waitForTimeout(220);
    const box = await page.evaluate((id) => {
      const els = [`${id}-root`, `${id}-root-n`, 'pak-squash']
        .map((i) => document.getElementById(i))
        .filter(Boolean);
      const rs = els.map((e) => e.getBoundingClientRect());
      const x0 = Math.min(...rs.map((r) => r.left));
      const y0 = Math.min(...rs.map((r) => r.top));
      const x1 = Math.max(...rs.map((r) => r.right));
      const y1 = Math.max(...rs.map((r) => r.bottom));
      return { x0, y0, x1, y1 };
    }, rig);
    const pad = 30;
    const x = Math.max(0, box.x0 - pad);
    const y = Math.max(0, box.y0 - pad);
    await shoot(page, `body-${name}`, {
      clip: {
        x,
        y,
        width: Math.min(1920 - x, box.x1 - box.x0 + pad * 2),
        height: Math.min(1080 - y, box.y1 - box.y0 + pad * 2),
      },
    });
  }
  await page.close();
}

if (only === 'bodies') await shootBodies();

/* ---------------------------------------------------------------- props (pass 6) */
/** Prop close-ups: [name, progress, selectors whose union is cropped, pad (css px)]. */
const PROP_SHOTS = [
  ['wires-idle', 0.03, ['#s0-wake-0', '#s0-sat', '#s0-monitor'], 30],
  ['wires-shock-run', 0.052, ['#s0-wake-0', '#s0-sat', '#s0-monitor'], 30],
  ['wires-shock-corner', 'corner', ['#s0-wake-0', '#s0-sat', '#s0-monitor'], 30],
  ['satellite-waiting', 0.03, ['#s0-sat'], 40],
  ['satellite-powered', 0.104, ['#s0-sat'], 40],
  ['signal-arc', 0.135, ['#s1-signal', '#s1-rack'], 220],
  ['signal-arc-late', 0.155, ['#s1-signal', '#s1-rack'], 220],
  ['dev-monitors', 0.36, ['#s2-mon-l', '#s2-mon-r'], 24],
  ['pc-glass-panel', 0.36, ['#s2-pc'], 24],
  ['rgb-keyboard-mouse', 0.36, ['#s2-kb', '#s2-mouse'], 24],
  ['headset-mic', 0.53, ['#pak-squash', '#s3-mic'], 40],
  ['meeting-monitors', 0.53, ['#s3-mon-l', '#s3-mon-r'], 24],
  ['shipped-monitors', 0.71, ['#s4-mon-l', '#s4-mon-r'], 24],
  ['client-product', 0.95, ['#s5-monitor'], 24],
];

async function unionClip(page, selectors, pad) {
  return page.evaluate(
    ({ sel, pad: p }) => {
      const rs = sel
        .map((s) => document.querySelector(s))
        .filter(Boolean)
        .map((e) => e.getBoundingClientRect());
      if (!rs.length) return null;
      const x0 = Math.max(0, Math.min(...rs.map((r) => r.left)) - p);
      const y0 = Math.max(0, Math.min(...rs.map((r) => r.top)) - p);
      const x1 = Math.min(innerWidth, Math.max(...rs.map((r) => r.right)) + p);
      const y1 = Math.min(innerHeight, Math.max(...rs.map((r) => r.bottom)) + p);
      return x1 - x0 > 4 && y1 - y0 > 4 ? { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } : null;
    },
    { sel: selectors, pad },
  );
}

async function shootProps() {
  const page = await open({ width: 1920, height: 1080 }, { scale: 2 });
  await setStoryOnly(page, true);
  await page.waitForTimeout(800);
  for (const [name, p0, sel, pad] of PROP_SHOTS) {
    let p = p0;
    if (p === 'corner') {
      // The progress at which the shock passes the wire's bottom corner (it throws arcs there).
      p = await page.evaluate(() => {
        const tl = window.__story.timeline;
        const wire = document.getElementById('s0-wake-0');
        let best = 0.06;
        let bd = Infinity;
        for (let v = 0.04; v <= 0.1; v += 0.0005) {
          tl.progress(v);
          const r = document.getElementById('s0-shock').getBoundingClientRect();
          const w = wire.getBoundingClientRect();
          const d = Math.hypot(r.left + r.width / 2 - w.right, r.top + r.height / 2 - w.bottom);
          if (d < bd) {
            bd = d;
            best = v;
          }
        }
        return best + 0.0006;
      });
    }
    await setProgress(page, p);
    await page.evaluate(() => window.__story.solveArms());
    await page.waitForTimeout(300);
    const clip = await unionClip(page, sel, pad);
    if (!clip) {
      console.log(`  prop ${name}: not on screen at ${p}`);
      continue;
    }
    await shoot(page, `prop-${name}`, { clip });
  }

  // The finished product: S4 main monitor (after the press) vs the S5 client screen (after the unzip).
  const crop = async (p, screenSel, hide) => {
    await setProgress(page, p);
    await page.evaluate(
      (h) => h.forEach((s) => document.querySelector(s)?.setAttribute('visibility', 'hidden')),
      hide,
    );
    await page.waitForTimeout(300);
    const r = await unionClip(page, [screenSel], 0);
    const buf = await page.screenshot({ clip: r });
    await page.evaluate(
      (h) => h.forEach((s) => document.querySelector(s)?.removeAttribute('visibility')),
      hide,
    );
    return buf;
  };
  const markup = (sel) =>
    page.evaluate((s) => {
      const el = document.querySelector(s);
      return el ? el.outerHTML.replace(/s[45]-(shp-l|product)/g, 'UID') : null;
    }, sel);
  await setProgress(page, 0.71);
  const m4 = await markup('#s4-shp-l svg[data-product="finished"]');
  await setProgress(page, 0.95);
  const m5 = await markup('#s5-page svg[data-product="finished"]');
  report.checks.push({
    tag: 'product',
    productMarkupIdentical: m4 !== null && m4 === m5,
  });
  const a = await crop(0.71, '#s4-shp-l svg[data-product="finished"] > rect', ['#s4-badge']);
  const b = await crop(0.95, '#s5-page svg[data-product="finished"] > rect', []);
  const H2 = 400;
  const [ra, rb] = await Promise.all(
    [a, b].map((x) =>
      sharp(x)
        .resize({ height: H2, width: Math.round((H2 * 216) / 134), fit: 'fill' })
        .raw()
        .toBuffer({ resolveWithObject: true }),
    ),
  );
  let diff = 0;
  const n = ra.info.width * ra.info.height;
  for (let i = 0; i < n; i++) {
    const o = i * ra.info.channels;
    const d = Math.max(
      Math.abs(ra.data[o] - rb.data[o]),
      Math.abs(ra.data[o + 1] - rb.data[o + 1]),
      Math.abs(ra.data[o + 2] - rb.data[o + 2]),
    );
    if (d > 48) diff++;
  }
  const W2 = ra.info.width;
  const pngA = await sharp(a).resize({ height: H2, width: W2, fit: 'fill' }).png().toBuffer();
  const pngB = await sharp(b).resize({ height: H2, width: W2, fit: 'fill' }).png().toBuffer();
  await sharp({ create: { width: W2 * 2 + 60, height: H2 + 40, channels: 4, background: '#0a0a0c' } })
    .composite([
      { input: pngA, left: 20, top: 20 },
      { input: pngB, left: W2 + 40, top: 20 },
    ])
    .png()
    .toFile(join(outDir, 'product-side-by-side.png'));
  const diffPct = (diff / n) * 100;
  report.checks.push({
    tag: 'product',
    productPixelDiffPct: Number(diffPct.toFixed(2)),
    productPixelsMatch: diffPct <= 2,
  });
  console.log(`  product: markup identical=${m4 !== null && m4 === m5}, pixel diff=${diffPct.toFixed(2)}%`);
  await page.close();
}

if (only === 'all' || only === 'shots' || only === 'props') await shootProps();

/* ---------------------------------------------------------------- 4. checks */
if (only === 'all' || only === 'checks') {
  for (const [tag, viewport, locale] of [
    ['en-1920', { width: 1920, height: 1080 }, 'en'],
    ['ar-1920', { width: 1920, height: 1080 }, 'ar'],
    ['en-1280', { width: 1280, height: 800 }, 'en'],
    ['ar-1280', { width: 1280, height: 800 }, 'ar'],
  ].filter(([tag]) => !process.env.CHECK_TAGS || process.env.CHECK_TAGS.split(',').includes(tag))) {
    const page = await open(viewport, { locale });
    const result = await page.evaluate(
      ({ STOP_CHECKS, DESKS }) => {
        const S = window.__story;
        const { timeline, gsap: g } = S;
        S.detach(true);
        const w = innerWidth;
        const lo = 0.04 * w;
        const hi = 0.96 * w;
        const line = document.getElementById('guide-line');
        const total = line.getTotalLength();
        const ctm = line.getScreenCTM(); // x mapping (local → screen) is the same for every layer
        const sx = (x) => ctm.a * x + ctm.c * 0 + ctm.e;
        // Dense samples of the line (world coords).
        const LS = [];
        for (let l = 0; l <= total; l += 2) LS.push(line.getPointAtLength(l));
        const nearest = (x, y) => {
          let best = Infinity;
          for (const p of LS) best = Math.min(best, (p.x - x) ** 2 + (p.y - y) ** 2);
          return Math.sqrt(best);
        };
        /** Max turning angle (deg) per ~10 units along a path, plus its screen-x extent. */
        const pathStats = (el) => {
          const len = el.getTotalLength();
          let maxTurn = 0;
          let prevA = null;
          let minX = Infinity;
          let maxX = -Infinity;
          let flips = 0;
          let lastSign = 0;
          for (let l = 0; l + 10 <= len; l += 10) {
            const a = el.getPointAtLength(l);
            const b = el.getPointAtLength(l + 10);
            minX = Math.min(minX, sx(a.x));
            maxX = Math.max(maxX, sx(a.x));
            const ang = Math.atan2(b.y - a.y, b.x - a.x);
            if (prevA !== null) {
              let d = Math.abs(ang - prevA);
              if (d > Math.PI) d = 2 * Math.PI - d;
              maxTurn = Math.max(maxTurn, (d * 180) / Math.PI);
              let sd = ang - prevA;
              if (sd > Math.PI) sd -= 2 * Math.PI;
              if (sd < -Math.PI) sd += 2 * Math.PI;
              const sign = Math.abs(sd) > 0.004 ? Math.sign(sd) : 0;
              if (sign && lastSign && sign !== lastSign) flips++;
              if (sign) lastSign = sign;
            }
            prevA = ang;
          }
          return { maxTurn, minX, maxX, flips };
        };
        const lineStats = pathStats(line);
        const flights = Object.entries(S.flights).map(([name, d]) => {
          const el = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          el.setAttribute('d', d);
          line.parentNode.appendChild(el);
          const st = pathStats(el);
          el.remove();
          return { name, ...st };
        });

        const shell = document.querySelector('#pak-tilt > [data-pak-shell]');
        const ids = [
          '#pak',
          '#s0-shock',
          '#s1-signal',
          '#s4-zip',
          '#s4-L0',
          '#s4-L3',
          '#s4-F2',
          '#s4-ship-glow',
          '#s4-shp-l',
          '#s2-code-8',
          '#s2-out-5',
          '#s3-sign-lit',
          '#s5-sign-lit',
          '#s0-arc-2',
          '#s0-wake',
          '#s0-sat-glint',
          '#s1-ring-5',
          '#s1-lead',
          '#s4-badge',
          '#s5-page',
        ];
        const els = ids.map((id) => document.querySelector(id));
        const sample = () =>
          els.map((el) =>
            el
              ? {
                  x: +g.getProperty(el, 'x'),
                  y: +g.getProperty(el, 'y'),
                  r: +g.getProperty(el, 'rotation'),
                  s: +g.getProperty(el, 'scaleX') + +g.getProperty(el, 'scaleY'),
                  o: +getComputedStyle(el).opacity,
                }
              : null,
          );
        // Arms: bone lengths from the joints' screen positions, joint limits from the joints' own
        // rotations, contact from the hand joint vs its target, and no segment through a desk slab.
        const LIM = S.armLimits;
        const armEls = S.arms().map((a) => {
          const [rig, side] = a.arm.split(':');
          const q = (k) => document.getElementById(`${rig}-arm${side}-${k}`);
          const frame = document.getElementById(`${rig}-root-i`).parentElement.parentElement;
          return { arm: a.arm, scene: rig.split('-')[0], u: q('u'), l: q('l'), h: q('h'), frame };
        });
        const armRes = {
          bone: 0,
          boneAt: '',
          flex: [999, -999],
          shoulderBad: 0,
          shoulderAt: '',
          wrist: 0,
          contact: 0,
          contactAt: '',
          desk: 0,
          deskAt: '',
        };
        const org = (el) => {
          const m = el.getScreenCTM();
          return m ? { x: m.e, y: m.f, k: Math.hypot(m.a, m.b) } : null;
        };
        const toLocal = (frame, x, y) => {
          const m = frame.getScreenCTM().inverse();
          return { x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f };
        };
        const measureArms = (p) => {
          S.solveArms();
          const dbg = Object.fromEntries(S.arms().map((a) => [a.arm, a]));
          for (const A of armEls) {
            const U = org(A.u);
            const Lo = org(A.l);
            const H = org(A.h);
            if (!U || !Lo || !H || U.k === 0) continue;
            const e1 = Math.abs(Math.hypot(Lo.x - U.x, Lo.y - U.y) / U.k - 92);
            const e2 = Math.abs(Math.hypot(H.x - Lo.x, H.y - Lo.y) / U.k - 82);
            if (Math.max(e1, e2) > armRes.bone) {
              armRes.bone = Math.max(e1, e2);
              armRes.boneAt = `${A.arm} @${p}`;
            }
            const flex = -+g.getProperty(A.l, 'rotation');
            armRes.flex = [Math.min(armRes.flex[0], flex), Math.max(armRes.flex[1], flex)];
            const r = ((+g.getProperty(A.u, 'rotation') % 360) + 360) % 360;
            if (!(r <= LIM.shoulder[1] + 0.01 || r >= 360 + LIM.shoulder[0] - 0.01)) {
              armRes.shoulderBad++;
              armRes.shoulderAt = `${A.arm} @${p} (${r.toFixed(1)})`;
            }
            armRes.wrist = Math.max(armRes.wrist, Math.abs(+g.getProperty(A.h, 'rotation')));
            const d = dbg[A.arm];
            if (d?.contact) {
              const hl = toLocal(A.frame, H.x, H.y);
              const err = Math.hypot(hl.x - d.target.x, hl.y - d.target.y);
              if (err > armRes.contact) {
                armRes.contact = err;
                armRes.contactAt = `${A.arm} to ${d.to} @${p}`;
              }
            }
            const desk = DESKS[A.scene];
            if (desk) {
              const pts = [U, Lo, H].map((o) => toLocal(A.frame, o.x, o.y));
              for (let sg = 0; sg < 2; sg++) {
                for (let k = 0; k <= 20; k++) {
                  const x = pts[sg].x + ((pts[sg + 1].x - pts[sg].x) * k) / 20;
                  const y = pts[sg].y + ((pts[sg + 1].y - pts[sg].y) * k) / 20;
                  if (x > desk[0] + 8 && x < desk[1] && y > 641 && y < 656) {
                    armRes.desk++;
                    const tag = `${A.arm} ${(Math.round(p * 200) / 200).toFixed(3)}`;
                    if (!armRes.deskAt.includes(tag)) armRes.deskAt += `${tag}; `;
                  }
                }
              }
            }
          }
        };

        const N = 1000;
        const fwd = [];
        const bwd = new Array(N + 1);
        let offLine = 0;
        let offLineAt = 0;
        let maxTilt = 0;
        let headMinX = Infinity;
        let headMaxX = -Infinity;
        let maxStep = 0;
        let maxStepAt = 0;
        let prev = null;
        for (let i = 0; i <= N; i++) {
          timeline.progress(i / N);
          measureArms(i / N);
          const s = sample();
          fwd.push(s);
          const h = s[0];
          const d = nearest(h.x, h.y);
          if (d > offLine) {
            offLine = d;
            offLineAt = i / N;
          }
          maxTilt = Math.max(maxTilt, Math.abs(h.r));
          const b = shell.getBoundingClientRect();
          headMinX = Math.min(headMinX, b.left);
          headMaxX = Math.max(headMaxX, b.right);
          if (prev) {
            const step = Math.hypot(h.x - prev.x, h.y - prev.y);
            if (step > maxStep) {
              maxStep = step;
              maxStepAt = i / N;
            }
          }
          prev = h;
        }
        for (let i = N; i >= 0; i--) {
          timeline.progress(i / N);
          bwd[i] = sample();
        }
        const diff = (a, b) => {
          if (!a || !b || (a.o <= 0.01 && b.o <= 0.01)) return 0;
          return Math.max(
            Math.hypot(a.x - b.x, a.y - b.y),
            Math.abs(a.r - b.r),
            Math.abs(a.s - b.s) * 100,
            Math.abs(a.o - b.o) * 100,
          );
        };
        let replay = 0;
        let replayAt = '';
        for (let i = 0; i <= N; i++) {
          fwd[i].forEach((o, j) => {
            const m = diff(o, bwd[i][j]);
            if (m > replay) {
              replay = m;
              replayAt = `${ids[j]} @${i / N}`;
            }
          });
        }
        // The press at fine resolution (it is short).
        for (let k = 0; k <= 200; k++) {
          const p = 0.658 + (k / 200) * 0.02;
          timeline.progress(p);
          const a = sample();
          timeline.progress(Math.min(1, p + 0.0137));
          timeline.progress(p);
          const b = sample();
          a.forEach((o, j) => {
            const m = diff(o, b[j]);
            if (m > replay) {
              replay = m;
              replayAt = `${ids[j]} @${p.toFixed(5)} (press)`;
            }
          });
        }
        let jump = 0;
        for (let k = 0; k < 200; k++) {
          const i = Math.floor(Math.random() * (N + 1));
          timeline.progress(i / N);
          sample().forEach((o, j) => (jump = Math.max(jump, diff(o, fwd[i][j]))));
        }
        // Stops: the head rests exactly on its head points.
        const geo = S.journey.geo;
        const stops = STOP_CHECKS.map(([si, key, p]) => {
          timeline.progress(p);
          const st = geo.stops.get(`${si}:${key}`);
          const hx = +g.getProperty('#pak', 'x');
          const hy = +g.getProperty('#pak', 'y');
          return { stop: `${si}:${key}`, p, err: Math.hypot(hx - st.pt.x, hy - st.pt.y) };
        });
        // Tone order (STORY.md "Color system"): the dominant bg layer at each section centre, its tone
        // and the colour the gravity-grid ground paints there (base-0 / base-1 of the current theme).
        // Since pass 9 the walls are transparent and the ground below the stage paints the tones.
        const css = getComputedStyle(document.documentElement);
        const base = [
          css.getPropertyValue('--color-base-0').trim(),
          css.getPropertyValue('--color-base-1').trim(),
        ];
        const toRgb = (c) => {
          const d = document.createElement('div');
          d.style.color = c;
          document.body.append(d);
          const v = getComputedStyle(d).color;
          d.remove();
          return v;
        };
        const baseRgb = base.map(toRgb);
        const themes = [0.06, 0.2, 0.36, 0.53, 0.71, 0.9].map((p) => {
          timeline.progress(p);
          let best = null;
          document.querySelectorAll('[id$="-layer-bg"]').forEach((el) => {
            // The tone cross-fade is the bg band's CSS opacity (one composited band per scene).
            const band = el.closest('[data-band]');
            const o = Number(band?.style.opacity || el.getAttribute('opacity') || 1);
            if (!best || o > best.o) best = { id: el.id, o, el };
          });
          const tone = Number(best.el.querySelector('[data-tone-wash]').getAttribute('data-tone-wash'));
          return { scene: best.id.split('-')[0], tone, fill: toRgb(window.__ground.toneAt(innerHeight / 2)) };
        });
        // Desk devices (STORY.md: PC, gap, MAIN, gap, SECONDARY; never overlapping or touching).
        const devices = [
          ['s2', 0.36],
          ['s3', 0.52],
          ['s4', 0.71],
        ].map(([sid, p]) => {
          timeline.progress(p);
          const unit = Math.hypot(
            ...(() => {
              const m = document.getElementById(`${sid}-layer-mid`).getScreenCTM();
              return [m.a, m.b];
            })(),
          );
          const box = (id) => {
            let r = null;
            document
              .getElementById(id)
              .querySelectorAll('[data-device]')
              .forEach((e) => {
                const b = e.getBoundingClientRect();
                r = r ? { l: Math.min(r.l, b.left), r: Math.max(r.r, b.right) } : { l: b.left, r: b.right };
              });
            return r;
          };
          const rtl = document.documentElement.dir === 'rtl';
          const order = [`${sid}-pc`, `${sid}-mon-l`, `${sid}-mon-r`].map(box);
          const seq = rtl ? order.map((b) => ({ l: -b.r, r: -b.l })) : order;
          const gaps = [seq[1].l - seq[0].r, seq[2].l - seq[1].r].map((g) => +(g / unit).toFixed(1));
          return { sid, gaps };
        });
        const heads = document.querySelectorAll('#pak').length;
        // Layering (STORY.md): every near (right) arm is painted AFTER Pak's head (in front of it),
        // every far (left) arm BEFORE it (behind the head and the torso).
        const pakEl = document.getElementById('pak');
        const layerBad = [];
        for (const a of document.querySelectorAll('[id$="-armN-u"], [id$="-armF-u"]')) {
          if (a.id.endsWith('-i')) continue;
          const after = Boolean(pakEl.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING);
          if (after !== a.id.endsWith('-armN-u')) layerBad.push(a.id);
        }
        // Thumbs up (S5, to the screen: user change 2026-12-06): held from 0.882 (raise done) to 1.0, the
        // thumb points up (within 20°: the hand tilts toward the screen) and the forearm points at the
        // client's monitor (within 30°), measured on screen from the groups' transforms.
        const up = (id) => {
          const m = document.getElementById(id).getScreenCTM();
          return Math.abs((Math.atan2(m.c, -m.d) * 180) / Math.PI);
        };
        let thumbErr = 0;
        let foreErr = 0;
        for (let p = 0.882; p <= 1.0001; p += 0.006) {
          timeline.progress(Math.min(1, p));
          S.solveArms();
          thumbErr = Math.max(thumbErr, up('s5-client-armN-h'));
          const l = document.getElementById('s5-client-armN-l').getScreenCTM();
          const h = document.getElementById('s5-client-armN-h').getScreenCTM();
          const mon = document.getElementById('s5-monitor').getBoundingClientRect();
          const fx = h.e - l.e;
          const fy = h.f - l.f;
          const tx = mon.left + mon.width / 2 - h.e;
          const ty = mon.top + mon.height / 2 - h.f;
          let d = Math.abs(Math.atan2(fy, fx) - Math.atan2(ty, tx));
          if (d > Math.PI) d = 2 * Math.PI - d;
          foreErr = Math.max(foreErr, (d * 180) / Math.PI);
        }
        let shockOff = 0;
        {
          const wire = document.getElementById('s0-wake-0');
          const L = wire.getTotalLength();
          const WS = [];
          for (let l = 0; l <= L; l += 1) WS.push(wire.getPointAtLength(l));
          const shock = document.getElementById('s0-shock');
          for (let v = 0.0405; v <= 0.0995; v += 0.0005) {
            timeline.progress(v);
            const x = +g.getProperty(shock, 'x');
            const y = +g.getProperty(shock, 'y');
            let best = Infinity;
            for (const q of WS) best = Math.min(best, (q.x - x) ** 2 + (q.y - y) ** 2);
            shockOff = Math.max(shockOff, Math.sqrt(best));
          }
        }
        // The line flows DOWN (y never decreases outside a neck arc) and runs from the first body to
        // the last one (no tail).
        let climbs = 0;
        for (let i = 1; i < LS.length; i++) {
          const y = LS[i].y;
          const inArc = geo.arcs.some(([a, b]) => y >= a && y <= b);
          if (!inArc && y < LS[i - 1].y - 0.05) climbs++;
        }
        const first = geo.stops.get('0:dock').pt;
        const lastKey = [...geo.stops.keys()].filter((k) => k.endsWith(':dock')).pop();
        const last = geo.stops.get(lastKey).pt;
        const L0 = LS[0];
        const L1 = line.getPointAtLength(total);
        const lineRules = {
          climbs,
          startErr: Math.hypot(L0.x - first.x, L0.y - first.y),
          endErr: Math.hypot(L1.x - last.x, L1.y - last.y),
          seed: geo.seed,
          attempt: geo.attempt,
        };
        // Neon signs: the lit text sits on its plate (in Arabic too: the story's text stays LTR).
        const signs = [...document.querySelectorAll('[id$="-sign-plate"]')].map((plate) => {
          const id = plate.id.replace(/-plate$/, '');
          const p = plate.getBoundingClientRect();
          const texts = [...document.querySelectorAll(`#${id}-lit text`)].map((t) =>
            t.getBoundingClientRect(),
          );
          const out = texts.filter((t) => t.width > 0 && (t.left < p.left - 2 || t.right > p.right + 2));
          return { id, out: out.length };
        });
        S.detach(false);
        return {
          signs,
          lineRules,
          shockOff,
          offLine,
          offLineAt,
          stops,
          maxTilt,
          maxStep,
          maxStepAt,
          heads,
          replay,
          replayAt,
          jump,
          line: lineStats,
          flights,
          head: { minX: headMinX, maxX: headMaxX },
          margins: { lo, hi },
          themes,
          baseRgb,
          devices,
          arms: armRes,
          layerBad,
          thumb: { thumbErr, foreErr },
        };
      },
      { STOP_CHECKS, DESKS },
    );
    const inMargins = (a, b) => a >= result.margins.lo - 0.5 && b <= result.margins.hi + 0.5;
    const pass = {
      onLine: result.offLine < 2,
      stops: result.stops.every((s) => s.err < 1),
      oneHead: result.heads === 1,
      replay: result.replay < 0.5 && result.jump < 0.5,
      tilt: result.maxTilt <= 25,
      smoothLine: result.line.maxTurn < 9,
      lineDown: result.lineRules.climbs === 0,
      signsOnPlates: result.signs.every((sg) => sg.out === 0),
      lineEnds: result.lineRules.startErr < 1 && result.lineRules.endErr < 1,
      // The shock runs through a wire with deliberate rounded corners (r = 14): checked on the wire.
      smoothFlights: result.flights.filter((f) => f.name !== 'shock').every((f) => f.maxTurn < 9),
      shockOnWire: result.shockOff < 1,
      signalOneArc: result.flights.some((f) => f.name === 'signal' && f.flips === 0),
      lineInMargins: inMargins(result.line.minX, result.line.maxX),
      flightsInMargins: result.flights.every((f) => inMargins(f.minX, f.maxX)),
      headInMargins: inMargins(result.head.minX, result.head.maxX),
      toneOrder:
        result.themes.map((t) => t.scene).join(',') === 's0,s1,s2,s3,s4,s5' &&
        result.themes.every((t, i) => t.tone === i % 2 && t.fill === result.baseRgb[i % 2]),
      devicesClear: result.devices.every((d) => d.gaps.every((g) => g >= 12)),
      armBones: result.arms.bone < 0.5,
      armElbow: result.arms.flex[0] >= -0.01 && result.arms.flex[1] <= 145.01,
      armShoulder: result.arms.shoulderBad === 0,
      armWrist: result.arms.wrist <= 70.01,
      armContact: result.arms.contact < 2,
      armDesk: result.arms.desk === 0,
      armLayers: result.layerBad.length === 0,
      thumbsUp: result.thumb.thumbErr <= 20 && result.thumb.foreErr <= 30,
    };
    report.checks.push({ tag, pass, ...result });
    console.log(tag, JSON.stringify(pass));
    if (Object.values(pass).some((v) => !v)) console.log('  detail', JSON.stringify(result));
    await page.close();
  }
}

/* ---------------------------------------------------------------- 4a. the guiding line */
if (only === 'all' || only === 'checks' || only === 'line') {
  // Five reloads: five different lines (a fresh seed per visit), every one valid.
  const lines = [];
  for (let k = 0; k < 5; k++) {
    const page = await open({ width: 1920, height: 1080 });
    lines.push(
      await page.evaluate(() => {
        const S = window.__story;
        const geo = S.journey.geo;
        const line = document.getElementById('guide-line');
        const total = line.getTotalLength();
        const lo = 0.04 * innerWidth;
        const hi = 0.96 * innerWidth;
        const ctm = line.getScreenCTM();
        let maxTurn = 0;
        let prevA = null;
        let climbs = 0;
        let prevY = -Infinity;
        let minX = Infinity;
        let maxX = -Infinity;
        for (let l = 0; l + 10 <= total; l += 10) {
          const a = line.getPointAtLength(l);
          const b = line.getPointAtLength(l + 10);
          const sx = ctm.a * a.x + ctm.e;
          minX = Math.min(minX, sx);
          maxX = Math.max(maxX, sx);
          if (!geo.arcs.some(([y0, y1]) => a.y >= y0 && a.y <= y1) && a.y < prevY - 0.05) climbs++;
          prevY = a.y;
          const ang = Math.atan2(b.y - a.y, b.x - a.x);
          if (prevA !== null) {
            let d = Math.abs(ang - prevA);
            if (d > Math.PI) d = 2 * Math.PI - d;
            maxTurn = Math.max(maxTurn, (d * 180) / Math.PI);
          }
          prevA = ang;
        }
        return {
          seed: geo.seed,
          attempt: geo.attempt,
          bends: geo.floors?.map((f) => f.bends).join('') ?? '',
          d: line.getAttribute('d'),
          maxTurn: +maxTurn.toFixed(2),
          climbs,
          inMargins: minX >= lo - 0.5 && maxX <= hi + 0.5,
        };
      }),
    );
    if (k === 0) {
      await setStoryOnly(page, true);
      await scrollToProgress(page, 0.3);
      await shoot(page, 'line-reload-0');
    }
    await page.close();
  }
  const distinct = new Set(lines.map((l) => l.d)).size;
  const linesPass = {
    fiveDifferent: distinct === 5,
    allSmooth: lines.every((l) => l.maxTurn < 9),
    allDown: lines.every((l) => l.climbs === 0),
    allInMargins: lines.every((l) => l.inMargins),
  };
  console.log(
    'line reloads',
    JSON.stringify(linesPass),
    JSON.stringify(lines.map(({ d, ...l }) => ({ ...l, len: d.length }))),
  );

  // Direction switch mid-trip (trip s1>s2): riding down, scroll back up (Pak leaves the line and
  // flies), then down again (back onto the line). The head never jumps between frames.
  const page = await open({ width: 1920, height: 1080 });
  await scrollToProgress(page, 0.262);
  const sw = await page.evaluate(async () => {
    const S = window.__story;
    const g = S.gsap;
    const line = document.getElementById('guide-line');
    const total = line.getTotalLength();
    const LS = [];
    for (let l = 0; l <= total; l += 2) LS.push(line.getPointAtLength(l));
    const off = (x, y) => {
      let b = Infinity;
      for (const p of LS) b = Math.min(b, (p.x - x) ** 2 + (p.y - y) ** 2);
      return Math.sqrt(b);
    };
    const head = () => ({ x: +g.getProperty('#pak', 'x'), y: +g.getProperty('#pak', 'y') });
    const frames = [];
    const record = (ms, phase) =>
      new Promise((done) => {
        const t0 = performance.now();
        const step = () => {
          const h = head();
          frames.push({ phase, ...h, off: off(h.x, h.y), p: S.timeline.progress(), t: performance.now() });
          if (performance.now() - t0 < ms) requestAnimationFrame(step);
          else done();
        };
        requestAnimationFrame(step);
      });
    const startOff = off(head().x, head().y);
    // Up: a gentle scroll back, then hold.
    const y0 = scrollY;
    const up = S.scrollFor(0.25);
    for (let k = 1; k <= 20; k++) {
      window.scrollTo({ top: y0 + ((up - y0) * k) / 20, behavior: 'instant' });
      await record(25, 'up');
    }
    await record(900, 'up');
    // Down again past where it started.
    const down = S.scrollFor(0.27);
    for (let k = 1; k <= 20; k++) {
      window.scrollTo({ top: up + ((down - up) * k) / 20, behavior: 'instant' });
      await record(25, 'down');
    }
    await record(1200, 'down');
    // Per-frame movement normalised to a 60 fps frame (headless frames can stall), plus how far the
    // story time moved in that frame (a jump without story movement would be a teleport).
    let maxStep = 0;
    let maxStepAt = null;
    for (let i = 1; i < frames.length; i++) {
      const a = frames[i - 1];
      const b = frames[i];
      const dt = Math.max(16.7, b.t - a.t);
      const step = (Math.hypot(b.x - a.x, b.y - a.y) * 16.7) / dt;
      if (step > maxStep) {
        maxStep = step;
        maxStepAt = {
          phase: b.phase,
          dt: +dt.toFixed(1),
          dp: +(b.p - a.p).toFixed(5),
          off: +b.off.toFixed(1),
        };
      }
    }
    const upOff = Math.max(...frames.filter((f) => f.phase === 'up').map((f) => f.off));
    const endOff = frames[frames.length - 1].off;
    return { startOff, upOff, endOff, maxStep, maxStepAt, frames: frames.length };
  });
  const switchPass = {
    ridesDown: sw.startOff < 2,
    fliesUp: sw.upOff > 20,
    backOnLine: sw.endOff < 2,
    noTeleport: sw.maxStep < 90,
  };
  console.log('line switch', JSON.stringify(switchPass), JSON.stringify(sw));
  report.line = { lines: lines.map((l) => ({ ...l, d: undefined })), linesPass, sw, switchPass };
  await page.close();
}

/* ---------------------------------------------------------------- 4a2. Pak's face stays on the visor */
if (only === 'all' || only === 'checks' || only === 'face') {
  // Scroll up and down across trips (flying, riding, docking) while the pointer moves, then settle:
  // the face and the cap must sit exactly at the placement of the angle shown, and at S5 the eyes
  // must stay inside the glasses' lenses.
  const page = await open({ width: 1920, height: 1080 });
  const res = [];
  const stops = [0.2, 0.35, 0.95];
  for (const settle of stops) {
    for (const [a, b] of [
      [0.2, 0.32],
      [0.3, 0.12],
      [0.4, 0.5],
      [0.62, 0.45],
      [settle, settle],
    ]) {
      for (let k = 0; k <= 6; k++) {
        await page.evaluate(
          (v) => window.scrollTo({ top: window.__story.scrollFor(v), behavior: 'instant' }),
          a + ((b - a) * k) / 6,
        );
        await page.mouse.move(200 + ((k * 310) % 1600), 150 + ((k * 170) % 800));
        await page.waitForTimeout(60);
      }
    }
    await page.mouse.move(1900, 60);
    await page.waitForTimeout(2600);
    res.push(
      await page.evaluate((at) => {
        const S = window.__story;
        const shown = [...document.querySelectorAll('#pak [data-yaw-frame]')].find(
          (el) => getComputedStyle(el).opacity !== '0',
        );
        const i = Number(shown?.getAttribute('data-yaw-frame'));
        const want = S.pakPlacement(i);
        const m = (sel) => {
          const t = document.querySelector(sel).transform.baseVal.consolidate()?.matrix;
          return t ? [t.a, t.e] : [1, 0];
        };
        const [fa, fe] = m('#pak-yaw-face');
        const [ca, ce] = m('#pak-yaw-cap');
        const faceErr = Math.max(Math.abs(fa - want.scaleX), Math.abs(fe - want.faceX));
        const capErr = Math.max(Math.abs(ca - want.scaleX), Math.abs(ce - want.capX));
        // Eyes vs lenses (screen px), only with the glasses on.
        let lens = null;
        const glasses = document.getElementById('pak-glasses');
        if (+getComputedStyle(glasses).opacity > 0.5) {
          const eyes = document.getElementById('pak-eyes').getBoundingClientRect();
          const gl = glasses.getBoundingClientRect();
          lens = Math.abs(eyes.left + eyes.width / 2 - (gl.left + gl.width / 2));
        }
        return { at, yaw: i, faceErr, capErr, lens };
      }, settle),
    );
  }
  const facePass = {
    faceOnVisor: res.every((r) => r.faceErr < 0.01 && r.capErr < 0.01),
    eyesInLenses: res.every((r) => r.lens === null || r.lens < 4),
  };
  console.log('face', JSON.stringify(facePass), JSON.stringify(res));
  report.face = { res, facePass };
  await page.close();
}

/* ---------------------------------------------------------------- 4b. pacing */
if (only === 'all' || only === 'checks' || only === 'pacing') {
  report.pacing = [];
  for (const [tag, viewport] of [
    ['1920', { width: 1920, height: 1080 }],
    ['1280', { width: 1280, height: 800 }],
    ['mobile', { width: 375, height: 812 }],
  ]) {
    const page = await open(viewport);
    const r = await page.evaluate(
      ({ SECTIONS, TRIPS }) => {
        const S = window.__story;
        const max = document.documentElement.scrollHeight - innerHeight;
        const scrollVh = max / innerHeight;
        // Scroll (vh) between two story times, through the section map.
        const vh = (a, b) => +((S.scrollFor(b) - S.scrollFor(a)) / innerHeight).toFixed(2);
        const sections = SECTIONS.map(([n, a, b]) => [n, vh(a, b)]);
        const trips = TRIPS.map(([n, a, b]) => [n, vh(a, b)]);
        // Story time at a scroll position (the map's piecewise-linear knots).
        const { s: ks, t: kt } = S.knots();
        const timeAt = (y) => {
          if (y <= ks[0]) return kt[0];
          for (let i = 1; i < ks.length; i++)
            if (y <= ks[i])
              return ks[i] > ks[i - 1]
                ? kt[i - 1] + ((kt[i] - kt[i - 1]) * (y - ks[i - 1])) / (ks[i] - ks[i - 1])
                : kt[i];
          return kt[kt.length - 1];
        };
        // One 100px wheel step. Worst horizontal jump of the travelling things (the camera's
        // vertical pan is the scroll itself, not a jump).
        S.detach(true);
        const ids = ['#pak-tilt > [data-pak-shell]', '#s0-shock', '#s1-signal', '#s4-zip'];
        const at = (p) => {
          S.timeline.progress(p);
          return ids.map((sel) => {
            const el = document.querySelector(sel);
            if (!el) return null;
            for (let n = el; n; n = n.parentElement) if (getComputedStyle(n).opacity === '0') return null;
            const b = el.getBoundingClientRect();
            return b.width ? { x: b.left + b.width / 2, y: b.top + b.height / 2 } : null;
          });
        };
        let worst = 0;
        let worstAt = '';
        const perElement = Object.fromEntries(ids.map((id) => [id, 0]));
        for (let y = 0; y + 100 <= max; y += 25) {
          const p = timeAt(y);
          const a = at(p);
          const b = at(timeAt(y + 100));
          a.forEach((o, j) => {
            if (!o || !b[j]) return;
            const d = Math.abs(b[j].x - o.x) / innerWidth;
            perElement[ids[j]] = Math.max(perElement[ids[j]], +(d * 100).toFixed(1));
            if (d > worst) {
              worst = d;
              worstAt = `${ids[j]} @${p.toFixed(4)}`;
            }
          });
        }
        S.detach(false);
        return {
          scrollVh: +scrollVh.toFixed(2),
          sections,
          trips,
          worstStepVw: +(worst * 100).toFixed(1),
          worstAt,
          perElement,
        };
      },
      { SECTIONS, TRIPS },
    );
    // Pass 8: no pinning, so the scroll per section / trip is the content's own (reported, not
    // gated); the map itself is checked in check-pass8.mjs. Every trip still takes some scroll.
    const pass = {
      tripsScroll: r.trips.every(([, v]) => v > 0.1),
    };
    report.pacing.push({ tag, pass, ...r });
    console.log(`pacing ${tag}`, JSON.stringify(pass), JSON.stringify(r));
    await page.close();
  }
}

/* ---------------------------------------------------------------- 5. feel */
if (only === 'all' || only === 'feel') {
  const PAIRS = (process.env.FEEL_PAIRS ?? '1.2:0.1,1.3:0.1,1.4:0.1,1.3:0.12,1.5:0.12')
    .split(',')
    .map((s) => s.split(':').map(Number));
  for (const [scrub, lerp] of PAIRS) {
    const page = await open({ width: 1440, height: 900 }, { tuning: { scrub, lerp } });
    const measure = async (kind) => {
      await scrollToProgress(page, 0.3);
      await page.waitForTimeout(1500);
      await page.mouse.move(1100, 500);
      await page.evaluate(() => {
        window.__feel = [];
        const t0 = performance.now();
        const loop = () => {
          window.__feel.push([performance.now() - t0, window.__story.timeline.progress(), scrollY]);
          if (performance.now() - t0 < 3000) requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
      });
      await page.waitForTimeout(50);
      if (kind === 'wheel') {
        await page.mouse.wheel(0, 100);
      } else {
        for (let i = 0; i < 30; i++) {
          await page.mouse.wheel(0, 4 + Math.round(6 * Math.sin((i / 29) * Math.PI)));
          await page.waitForTimeout(8);
        }
      }
      await page.waitForTimeout(3100);
      return page.evaluate(() => {
        const f = window.__feel;
        const p0 = f[0][1];
        const pEnd = f[f.length - 1][1];
        const total = pEnd - p0;
        const startIdx = f.findIndex((r) => Math.abs(r[1] - p0) > 1e-7);
        const t90 = f.find((r) => Math.abs(r[1] - p0) >= Math.abs(total) * 0.9)?.[0] ?? null;
        const steps = [];
        for (let i = 1; i < f.length; i++) steps.push(Math.abs(f[i][1] - f[i - 1][1]));
        const moving = steps.filter((s) => s > Math.abs(total) * 0.002).sort((a, b) => a - b);
        const median = moving[Math.floor(moving.length / 2)] ?? 0;
        const maxStep = moving[moving.length - 1] ?? 0;
        const overshoot =
          Math.max(...f.map((r) => (r[1] - pEnd) * Math.sign(total || 1))) / Math.abs(total || 1);
        return {
          latencyMs: startIdx >= 0 ? Math.round(f[startIdx][0] - 50) : null,
          t90Ms: t90 !== null ? Math.round(t90 - 50) : null,
          movingFrames: moving.length,
          maxOverMedian: median ? +(maxStep / median).toFixed(2) : null,
          overshootPct: +(overshoot * 100).toFixed(2),
          deltaProgress: +total.toFixed(5),
        };
      });
    };
    const wheel = await measure('wheel');
    const swipe = await measure('swipe');
    report.feel.push({ scrub, lerp, wheel, swipe });
    console.log(`feel scrub ${scrub} lerp ${lerp}`, JSON.stringify({ wheel, swipe }));
    await page.close();
  }
}

await writeFile(join(outDir, `report-${only}.json`), JSON.stringify(report, null, 2));
const bad = report.focal.filter((f) => !f.ok);
if (report.focal.length) {
  console.log(`focal checks: ${report.focal.length - bad.length}/${report.focal.length} ok`);
  for (const f of bad) console.log('  FAIL', f.label, f.rect, f.problems.join(', '));
}
await browser.close();
