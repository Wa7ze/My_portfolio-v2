// Pass 8 site + story checks (STORY.md "Verify before handing back"):
//  map       scenes tied to the real sections: no pinning / extra scroll, trips end exactly at the
//            next landing and start as the section leaves (or the min-own floor), landing = scene start,
//            the previous section is gone at every landing (1920 / 1280 / 375 × EN / AR).
//  dead      no stretch of scroll where nothing happens (outside the spec's holds).
//  nav       every nav link in both directions (EN + AR, 1920 + 375): the scene is at its FIRST frame
//            and the timeline never passes through the scenes in between; nav vs manual landing look
//            the same; #hash loads.
//  signs     each scene's neon sign: its text, fully visible on the story side, powers on as the scene
//            starts.
//  flicker   only a few lights flicker, <= 2 flashes / s, none under reduced motion.
//  theme     default dark, the toggle is remembered, no flash.
//  scrollbar the page's own neon scrollbar in both themes: thumb, hover spot, held spot, drag scrolls.
//  perf      no burst / shake code left in the build; frame times through the SHIP scene.
//  fullpage  full-page + journey screenshots in both themes.
// Usage: node scripts/check-pass8.mjs [base] [outDir] [all|map|dead|nav|signs|flicker|theme|scrollbar|perf|fullpage]
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const [base = 'http://localhost:4173/', outDir = 'screenshots/pass8', only = 'all'] = process.argv.slice(2);
const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
/** Nav targets in order, with the scene each one starts. */
const NAV = [
  ['home', 's0'],
  ['about', 's1'],
  ['skills', 's2'],
  ['projects', 's3'],
  ['experience', 's4'],
  ['contact', 's5'],
];
const SIGNS = {
  s0: 'IDEA',
  s1: 'REQUESTRECEIVED',
  s2: 'BUILDING...',
  s3: 'ON AIR',
  s4: 'SHIP IT',
  s5: 'DELIVERED',
};
/** Spec'd still stretches (story time): the S4 relaxed hold, and S5's final frame to the end. */
const HOLDS = [
  [0.735, 0.772],
  [0.885, 1],
];
const run = (m) => only === 'all' || only === m;

await mkdir(outDir, { recursive: true });
// Headless Chrome hides scrollbars by default; the scrollbar check needs them drawn.
const browser = await chromium.launch({
  executablePath: CHROME,
  ignoreDefaultArgs: only === 'scrollbar' ? ['--hide-scrollbars'] : [],
});
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(ok ? 'PASS' : 'FAIL', name, typeof detail === 'string' ? detail : JSON.stringify(detail));
};

async function open(
  viewport,
  {
    theme = 'dark',
    locale = 'en',
    reducedMotion = 'no-preference',
    debug = true,
    hash = '',
    // Geometry checks: every scene rendered, all art live SVG (`?bake`; baked images are pixel-
    // checked against live SVG separately).
    live = false,
  } = {},
) {
  const ctx = await browser.newContext({ viewport, reducedMotion });
  const page = await ctx.newPage();
  // A closed page takes its context with it (long runs otherwise pile up renderer state).
  page.on('close', () => ctx.close().catch(() => {}));
  page.on('pageerror', (e) => console.error('pageerror:', e.message));
  await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
  const params = [debug && 'debug', live && 'bake'].filter(Boolean).join('&');
  await page.goto(`${base}${params ? `?${params}` : ''}${hash}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 15_000 });
  await page.waitForTimeout(reducedMotion === 'reduce' ? 500 : 4200);
  if (locale === 'ar') {
    await page.evaluate(() =>
      [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'AR')?.click(),
    );
    await page.waitForFunction(
      () => document.documentElement.dir === 'rtl' && !document.documentElement.dataset.morphing,
      null,
      { timeout: 8000 },
    );
    await page.waitForTimeout(300);
  }
  if (debug) await page.addStyleTag({ content: '[data-story-debug]{visibility:hidden!important}' });
  return page;
}

/** Scrolls (instantly) to y and waits for the smoothed scrub to settle on the mapped time. */
async function settleAt(page, y) {
  await page.evaluate((v) => window.scrollTo({ top: v, behavior: 'instant' }), y);
  await page
    .waitForFunction(
      () => {
        const S = window.__story;
        const { s, t } = S.knots();
        const y = window.scrollY;
        let target = t[t.length - 1];
        if (y <= s[0]) target = t[0];
        else
          for (let i = 1; i < s.length; i++)
            if (y <= s[i]) {
              target =
                s[i] > s[i - 1] ? t[i - 1] + ((t[i] - t[i - 1]) * (y - s[i - 1])) / (s[i] - s[i - 1]) : t[i];
              break;
            }
        return Math.abs(S.timeline.progress() - target) < 0.0004;
      },
      null,
      { timeout: 10_000, polling: 'raf' },
    )
    .catch(() => {});
  await page.waitForTimeout(150);
}

const VIEWS = [
  ['1920', { width: 1920, height: 1080 }],
  ['1280', { width: 1280, height: 800 }],
  ['375', { width: 375, height: 812 }],
];

/* ------------------------------------------------------------------ map */
if (run('map')) {
  for (const [tag, viewport] of VIEWS) {
    for (const locale of ['en', 'ar']) {
      const page = await open(viewport, { locale });
      const r = await page.evaluate(() => {
        const S = window.__story;
        const vh = innerHeight;
        const max = document.documentElement.scrollHeight - vh;
        const sticky = [...document.querySelectorAll('body *')].filter(
          (e) => getComputedStyle(e).position === 'sticky',
        ).length;
        const footer = document.getElementById('footer').getBoundingClientRect().bottom + scrollY;
        const k = S.knots();
        const top = (id) => document.getElementById(id).getBoundingClientRect().top + scrollY;
        const bottom = (id) => document.getElementById(id).getBoundingClientRect().bottom + scrollY;
        // Expected knots straight from the DOM (STORY.md: travel within the gap, ending as the next lands).
        const groups = [
          ['home'],
          ['about'],
          ['skills'],
          ['projects', 'approach'],
          ['experience'],
          ['contact', 'footer'],
        ].map((ids) => ids.filter((id) => document.getElementById(id)));
        const errs = [];
        k.groups.forEach((g, i) => {
          const ids = groups[i];
          const landing = i === 0 ? 0 : Math.min(top(ids[0]), i === groups.length - 1 ? max - 0.5 * vh : max);
          if (Math.abs(g.landing - landing) > 2) errs.push(`${g.id} landing ${g.landing} vs ${landing}`);
          const next = k.groups[i + 1];
          if (next && g.leave !== null) {
            const natural = bottom(ids[ids.length - 1]) - vh;
            const floor = g.landing + (i === 0 ? 0 : 0.4) * (next.landing - g.landing);
            const want = Math.min(next.landing, Math.max(g.landing, natural, floor));
            if (Math.abs(g.leave - want) > 2) errs.push(`${g.id} leave ${g.leave} vs ${want}`);
          }
        });
        return {
          sticky,
          extra: Math.round(document.documentElement.scrollHeight - footer),
          errs,
          max,
          groups: k.groups.map((g) => [
            g.id,
            +(g.landing / vh).toFixed(2),
            g.leave === null ? null : +(g.leave / vh).toFixed(2),
          ]),
        };
      });
      check(
        `map ${tag}-${locale}: no pinning, no extra scroll`,
        r.sticky === 0 && r.extra <= 2,
        `sticky ${r.sticky}, extra ${r.extra}px`,
      );
      check(
        `map ${tag}-${locale}: trips start as the section leaves and end at the next landing`,
        r.errs.length === 0,
        r.errs.join('; ') || JSON.stringify(r.groups),
      );
      // Manual scrolling to each landing shows the scene's first frame; the previous section is gone.
      const lands = [];
      for (const [id, scene] of NAV) {
        const g = await page.evaluate((s) => window.__story.knots().groups.find((x) => x.id === s), scene);
        await settleAt(page, g.landing);
        lands.push(
          await page.evaluate(
            ({ id, g }) => {
              const order = ['home', 'about', 'skills', 'projects', 'experience', 'contact'];
              const prev = order[order.indexOf(id) - 1];
              const header = document.querySelector('header').getBoundingClientRect().bottom;
              const prevBottom = prev ? document.getElementById(prev).getBoundingClientRect().bottom : -1;
              return {
                id,
                dt: +Math.abs(window.__story.timeline.progress() - g.arrive).toFixed(5),
                prevGone: prevBottom <= header,
              };
            },
            { id, g },
          ),
        );
      }
      check(
        `map ${tag}-${locale}: manual landing = the scene's first frame, previous section gone`,
        lands.every((l) => l.dt <= 0.0005 && l.prevGone),
        JSON.stringify(lands),
      );
      await page.close();
    }
  }
}

/* ------------------------------------------------------------------ dead scroll */
if (run('dead')) {
  for (const [tag, viewport] of VIEWS.slice(0, 2)) {
    const page = await open(viewport);
    const r = await page.evaluate((HOLDS) => {
      const S = window.__story;
      const vh = innerHeight;
      const max = document.documentElement.scrollHeight - vh;
      const { s, t } = S.knots();
      const timeAt = (y) => {
        if (y <= s[0]) return t[0];
        for (let i = 1; i < s.length; i++)
          if (y <= s[i])
            return s[i] > s[i - 1]
              ? t[i - 1] + ((t[i] - t[i - 1]) * (y - s[i - 1])) / (s[i] - s[i - 1])
              : t[i];
        return t[t.length - 1];
      };
      // Every scrubbed tween of the master timeline (the end pad is excluded).
      const spans = S.timeline
        .getChildren(true, true, false)
        .filter((c) => c.duration() > 0 || c.startTime() < 0.9999)
        .map((c) => {
          let st = c.startTime();
          for (let p = c.parent; p && p !== S.timeline; p = p.parent) st += p.startTime();
          return [st, st + c.totalDuration()];
        })
        .filter(([a, b]) => !(a >= 0.9999 && b >= 0.9999));
      const step = 0.25 * vh;
      const dead = [];
      for (let y = 0; y < max; y += step) {
        const a = timeAt(y);
        const b = timeAt(Math.min(max, y + step));
        const held = HOLDS.some(([h0, h1]) => a >= h0 - 1e-4 && b <= h1 + 1e-4);
        if (held) continue;
        const active = spans.some(([x0, x1]) => x1 >= a && x0 <= b);
        if (!active) dead.push(`${(y / vh).toFixed(2)}vh (t ${a.toFixed(3)}-${b.toFixed(3)})`);
      }
      return { dead, steps: Math.ceil(max / step) };
    }, HOLDS);
    check(
      `dead ${tag}: every 0.25 vh of scroll moves the story (outside the spec'd holds)`,
      r.dead.length === 0,
      r.dead.length ? r.dead.join(', ') : `${r.steps} steps`,
    );
    await page.close();
  }
}

/* ------------------------------------------------------------------ nav sync */
/** Clicks a nav link and samples the timeline every frame until the jump has settled. */
async function navJumpTrace(page, id) {
  return page.evaluate(async (id) => {
    const S = window.__story;
    const a = document.querySelector(`header a[href="#${id}"]`) ?? document.querySelector(`a[href="#${id}"]`);
    const out = [];
    a.click();
    const t0 = performance.now();
    await new Promise((res) => {
      const f = () => {
        out.push(S.timeline.progress());
        if (performance.now() - t0 < 2300) requestAnimationFrame(f);
        else res();
      };
      requestAnimationFrame(f);
    });
    return { out, y: scrollY };
  }, id);
}

if (run('nav')) {
  for (const [tag, viewport, locale] of [
    ['1920-en', { width: 1920, height: 1080 }, 'en'],
    ['1920-ar', { width: 1920, height: 1080 }, 'ar'],
    ['375-en', { width: 375, height: 812 }, 'en'],
  ]) {
    const page = await open(viewport, { locale });
    const groups = await page.evaluate(() => window.__story.knots().groups);
    const arrive = Object.fromEntries(groups.map((g) => [g.id, g]));
    const bad = [];
    let jumps = 0;
    for (const [from, sFrom] of NAV) {
      for (const [to, sTo] of NAV) {
        if (from === to) continue;
        await navJumpTrace(page, from);
        await page.waitForTimeout(200);
        const { out, y } = await navJumpTrace(page, to);
        jumps++;
        const a = arrive[sFrom].arrive;
        const b = arrive[sTo].arrive;
        const lo = Math.min(a, b) + 0.0005;
        const hi = Math.max(a, b) - 0.0005;
        // During the jump the timeline only ever shows the old frame, then the target frame.
        const between = out.filter((p) => p > lo && p < hi);
        const end = out[out.length - 1];
        const landedY = Math.abs(y - arrive[sTo].landing) <= 2;
        if (between.length || Math.abs(end - b) > 0.0005 || !landedY)
          bad.push(
            `${from}>${to}: ${between.length} in-between, end ${end.toFixed(4)} vs ${b}, y ${y} vs ${arrive[sTo].landing}`,
          );
      }
    }
    check(
      `nav ${tag}: ${jumps} jumps land on the scene's first frame with no fast-forward`,
      bad.length === 0,
      bad.join('; '),
    );
    // Nav landing vs a manual scroll to the same place: the same frame (story only, idles aside).
    if (tag === '1920-en') {
      await page.evaluate(() => (document.documentElement.dataset.storyOnly = ''));
      const diffs = [];
      for (const [id, scene] of NAV) {
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
        await page.waitForTimeout(1600);
        await navJumpTrace(page, id);
        const navShot = await page.screenshot();
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
        await page.waitForTimeout(400);
        await settleAt(page, arrive[scene].landing);
        await page.waitForTimeout(600);
        const manShot = await page.screenshot();
        const [A, B] = await Promise.all(
          [navShot, manShot].map((s) => sharp(s).resize(480, 270).raw().toBuffer()),
        );
        let n = 0;
        for (let i = 0; i < A.length; i += 3)
          if (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) > 60) n++;
        diffs.push([id, +((n / (A.length / 3)) * 100).toFixed(2)]);
        await sharp(navShot)
          .resize(960)
          .toFile(join(outDir, `nav-${id}.png`));
      }
      await page.evaluate(() => delete document.documentElement.dataset.storyOnly);
      check(
        'nav 1920-en: nav landing looks like a manual scroll landing (<= 3% pixels differ)',
        diffs.every(([, d]) => d <= 3),
        JSON.stringify(diffs),
      );
    }
    await page.close();
  }
  // #hash loads: after the intro the page scrolls to the section, scene at its first frame.
  const hashRes = [];
  for (const [id, scene] of NAV.slice(1)) {
    const page = await open({ width: 1920, height: 1080 }, { hash: `#${id}` });
    await page.waitForTimeout(1800);
    hashRes.push(
      await page.evaluate(
        ({ scene }) => {
          const g = window.__story.knots().groups.find((x) => x.id === scene);
          return [
            scene,
            +Math.abs(window.__story.timeline.progress() - g.arrive).toFixed(5),
            Math.round(scrollY - g.landing),
          ];
        },
        { scene },
      ),
    );
    await page.close();
  }
  check(
    'nav: #hash loads land on the scene start',
    hashRes.every(([, d, dy]) => d <= 0.0005 && Math.abs(dy) <= 2),
    JSON.stringify(hashRes),
  );
}

/* ------------------------------------------------------------------ signs */
if (run('signs')) {
  for (const [tag, viewport, locale] of [
    ['1920-en', { width: 1920, height: 1080 }, 'en'],
    ['1920-ar', { width: 1920, height: 1080 }, 'ar'],
    ['1280-en', { width: 1280, height: 800 }, 'en'],
    ['1280-ar', { width: 1280, height: 800 }, 'ar'],
  ]) {
    const page = await open(viewport, { locale, live: true });
    const groups = await page.evaluate(() => window.__story.knots().groups);
    const rows = [];
    for (const g of groups) {
      const next = groups[groups.indexOf(g) + 1];
      const y = g.leave !== null ? (g.landing + g.leave) / 2 : g.landing + 40;
      await settleAt(page, next ? Math.min(y, next.landing - 10) : y);
      rows.push(
        await page.evaluate(
          ({ id, want }) => {
            const sign = document.getElementById(`${id}-sign`);
            const plate = document.getElementById(`${id}-sign-plate`).getBoundingClientRect();
            const w = innerWidth;
            const h = innerHeight;
            const rtl = document.documentElement.dir === 'rtl';
            const header = document.querySelector('header').getBoundingClientRect().bottom;
            const lit = +getComputedStyle(document.getElementById(`${id}-sign-lit`)).opacity;
            const core = [...sign.querySelectorAll(`#${id}-sign-lit text`)];
            const text = core
              .filter((t, i) => i % 3 === 2)
              .map((t) => t.textContent)
              .join('');
            const inView = plate.left >= 0 && plate.right <= w && plate.top >= header && plate.bottom <= h;
            const side = rtl ? plate.right <= w * 0.42 : plate.left >= w * 0.58;
            return {
              id,
              text,
              ok: text === want && inView && side && lit > 0.95,
              inView,
              side,
              lit,
              plate: [plate.left, plate.top, plate.right, plate.bottom].map(Math.round),
            };
          },
          { id: g.id, want: SIGNS[g.id] },
        ),
      );
      if (tag === '1920-en' || tag === '1280-ar')
        await page.screenshot({ path: join(outDir, `sign-${tag}-${g.id}.png`) });
    }
    check(
      `signs ${tag}: every scene's sign is lit, reads right, fully visible on the story side`,
      rows.every((r) => r.ok),
      JSON.stringify(
        rows.filter((r) => !r.ok).length ? rows.filter((r) => !r.ok) : rows.map((r) => [r.id, r.text]),
      ),
    );
    // Power-on: dark before, steady at the scene start (S1..S5; S0 is lit by the intro).
    const pow = await page.evaluate(() => {
      const S = window.__story;
      S.detach(true);
      const out = S.knots()
        .groups.slice(1)
        .map((g) => {
          const lit = () => +getComputedStyle(document.getElementById(`${g.id}-sign-lit`)).opacity;
          S.timeline.progress(g.arrive - 0.0105);
          const before = lit();
          const mid = [];
          for (let k = 1; k < 40; k++) {
            S.timeline.progress(g.arrive - 0.01 + (k / 40) * 0.01);
            mid.push(lit());
          }
          S.timeline.progress(g.arrive);
          const after = lit();
          // Blinks: falls of more than 0.2 (a fall spread over several samples counts once).
          let dips = 0;
          let fall = 0;
          for (let k = 1; k < mid.length; k++) {
            const d = mid[k - 1] - mid[k];
            if (d > 0) fall += d;
            else {
              if (fall > 0.2) dips++;
              fall = 0;
            }
          }
          if (fall > 0.2) dips++;
          return [g.id, before, after, dips];
        });
      S.detach(false);
      return out;
    });
    check(
      `signs ${tag}: power on (1-2 blinks, then steady) as each scene starts`,
      pow.every(([, b, a, d]) => b === 0 && a === 1 && d >= 1 && d <= 2),
      JSON.stringify(pow),
    );
    await page.close();
  }
}

/* ------------------------------------------------------------------ flicker */
if (run('flicker')) {
  for (const reduced of [false, true]) {
    const page = await open(
      { width: 1920, height: 1080 },
      { reducedMotion: reduced ? 'reduce' : 'no-preference' },
    );
    const secs = reduced ? 6 : 30;
    const trace = await page.evaluate(async (secs) => {
      const hosts = [...document.querySelectorAll('[data-flicker]')];
      const els = hosts.map((h) => (h.dataset.flickerTarget ? h.querySelector(h.dataset.flickerTarget) : h));
      const val = (el) =>
        el.tagName === 'tspan' ? +getComputedStyle(el).fillOpacity : +getComputedStyle(el).opacity;
      const out = els.map(() => []);
      const t0 = performance.now();
      while (performance.now() - t0 < secs * 1000) {
        els.forEach((el, i) => out[i].push([performance.now() - t0, val(el)]));
        await new Promise((r) => requestAnimationFrame(r));
      }
      return { n: hosts.length, kinds: els.map((e) => e.tagName), out };
    }, secs);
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
    const minO = Math.min(...trace.out.flat().map(([, o]) => o));
    if (reduced) check('flicker: off under reduced motion', total === 0 && minO === 1, `min ${minO}`);
    else {
      check(
        'flicker: only a few lights (one letter on 2 signs + 2 strips), rarely',
        trace.n === 4 && total > 0 && total <= trace.n * 10,
        `${total} flashes in ${secs}s over ${trace.n} lights (${trace.kinds.join(', ')})`,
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

/* ------------------------------------------------------------------ theme */
if (run('theme')) {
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
  await page.locator('[data-theme-toggle]').first().click();
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => ({
    theme: document.documentElement.dataset.theme,
    stored: localStorage.getItem('theme'),
    bg: getComputedStyle(document.documentElement).backgroundColor,
  }));
  check(
    'theme: toggle switches to light and remembers it',
    after.theme === 'light' && after.stored === 'light' && after.bg === 'rgb(250, 248, 245)',
    JSON.stringify(after),
  );
  await page.reload({ waitUntil: 'domcontentloaded' });
  const reload = await page.evaluate(() => ({
    theme: document.documentElement.dataset.theme,
    boot:
      document.getElementById('boot') && getComputedStyle(document.getElementById('boot')).backgroundColor,
  }));
  check(
    'theme: light survives a reload with no flash',
    reload.theme === 'light' && reload.boot === 'rgb(250, 248, 245)',
    JSON.stringify(reload),
  );
  await ctx.close();
}

/* ------------------------------------------------------------------ scrollbar */
// The page's own neon scrollbar (components/interaction/NeonScrollbar.tsx, user request 2026-12-07):
// the cursor draws over it, the point under the pointer darkens, a drag keeps the held point dark.
if (only === 'scrollbar') {
  for (const theme of ['dark', 'light']) {
    const page = await open({ width: 1280, height: 800 }, { theme });
    await page.evaluate(() =>
      window.scrollTo({ top: document.documentElement.scrollHeight * 0.3, behavior: 'instant' }),
    );
    await page.waitForTimeout(1600);
    const geo = await page.evaluate(() => {
      const bar = document.querySelector('[data-scrollbar]').getBoundingClientRect();
      const t = document.querySelector('.sb-thumb').getBoundingClientRect();
      const max = document.documentElement.scrollHeight - innerHeight;
      const len = Math.max(28, (innerHeight * innerHeight) / (max + innerHeight));
      return {
        w: innerWidth,
        h: innerHeight,
        bar: { x: bar.left, w: bar.width },
        thumb: { top: t.top, len: t.height },
        want: { top: (scrollY / max) * (innerHeight - len), len },
        native: innerWidth - document.documentElement.clientWidth,
        canvas: document.querySelector('canvas[data-ink]').getBoundingClientRect().right,
      };
    });
    const lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const px = async (name, ys) => {
      const shot = await page.screenshot({ clip: { x: geo.w - 40, y: 0, width: 40, height: geo.h } });
      await sharp(shot)
        .resize(120, geo.h * 3, { kernel: 'nearest' })
        .toFile(join(outDir, `scrollbar-${theme}-${name}.png`));
      const { data, info } = await sharp(shot).raw().toBuffer({ resolveWithObject: true });
      const x = info.width - 6;
      return ys.map((y) => {
        const i = (Math.round(y) * info.width + x) * info.channels;
        return lum([data[i], data[i + 1], data[i + 2]]);
      });
    };
    const mid = geo.thumb.top + geo.thumb.len / 2;
    const [idleThumb, idleTrack] = await px('idle', [mid, geo.h - 4]);
    check(
      `scrollbar ${theme}: the page's own bar (native hidden), thumb where the scroll is, white-hot on the ${theme} track`,
      geo.native === 0 &&
        geo.bar.w === 12 &&
        Math.abs(geo.thumb.top - geo.want.top) < 1.5 &&
        Math.abs(geo.thumb.len - geo.want.len) < 1.5 &&
        idleThumb > 170 &&
        (theme === 'dark' ? idleTrack < 30 : idleTrack > 200),
      JSON.stringify({ geo, idleThumb, idleTrack }),
    );
    // Hover a point near the thumb's top: that point darkens, the rest of the thumb stays lit.
    const cx = geo.w - 6;
    const hy = geo.thumb.top + Math.min(20, geo.thumb.len * 0.25);
    await page.mouse.move(cx, hy);
    await page.waitForTimeout(350);
    const [atSpot, away] = await px('hover', [hy, geo.thumb.top + geo.thumb.len - 8]);
    check(
      `scrollbar ${theme}: hovering darkens the point under the pointer, the cursor draws over the bar`,
      atSpot < away - 40 && geo.canvas >= geo.w,
      JSON.stringify({ atSpot, away, canvasRight: geo.canvas }),
    );
    // Drag from that point: the page and the story scroll, and the held point stays dark on the thumb.
    const before = await page.evaluate(() => ({
      y: scrollY,
      t: window.__story?.timeline.progress() ?? null,
    }));
    await page.mouse.down();
    await page.mouse.move(cx, hy + 120, { steps: 12 });
    await page.waitForTimeout(200);
    const held = await page.evaluate(() => {
      const t = document.querySelector('.sb-thumb').getBoundingClientRect();
      const s = document.querySelector('.sb-spot').getBoundingClientRect();
      return { grab: s.top + s.height / 2 - t.top, top: t.top, len: t.height };
    });
    const [dragSpot, dragAway] = await px('drag', [held.top + held.grab, held.top + held.len - 8]);
    await page.mouse.up();
    await page.waitForTimeout(1800);
    const after = await page.evaluate(() => ({ y: scrollY, t: window.__story?.timeline.progress() ?? null }));
    check(
      `scrollbar ${theme}: dragging scrolls the page and the story, the held point stays dark`,
      after.y > before.y + 200 &&
        after.t > before.t &&
        Math.abs(held.grab - (hy - geo.thumb.top)) < 2 &&
        dragSpot < dragAway - 40,
      JSON.stringify({ before, after, held, dragSpot, dragAway }),
    );
    await page.close();
  }
}

/* ------------------------------------------------------------------ perf */
if (run('perf')) {
  const dir = 'dist/assets';
  const files = (await readdir(dir)).filter((f) => f.endsWith('.js'));
  const code = (await Promise.all(files.map((f) => readFile(join(dir, f), 'utf8')))).join('\n');
  const gone = [
    's4-cf-',
    's4-ring',
    's4-flash',
    's4-punch',
    's4-spark',
    's4-speed',
    's4-puff',
    's4-crackle',
    's4-spot',
    's4-heart',
    'tremble',
  ].filter((k) => code.includes(k));
  check(
    'perf: no confetti / sparks / rings / flash / shake / punch-in / heartbeat code in the build',
    gone.length === 0,
    gone.join(', ') || 'none found',
  );
  const page = await open({ width: 1920, height: 1080 }, { debug: true });
  const g = await page.evaluate(() => window.__story.knots().groups.find((x) => x.id === 's4'));
  await settleAt(page, g.landing - 300);
  await page.mouse.move(1500, 600);
  const sampler = page.evaluate(async () => {
    const d = [];
    let last = performance.now();
    const t0 = last;
    await new Promise((res) => {
      const f = (now) => {
        d.push(now - last);
        last = now;
        if (now - t0 < 5000) requestAnimationFrame(f);
        else res();
      };
      requestAnimationFrame(f);
    });
    return d.slice(1);
  });
  for (let i = 0; i < 18; i++) {
    await page.mouse.wheel(0, 100);
    await page.waitForTimeout(160);
  }
  const d = (await sampler).sort((a, b) => a - b);
  const avg = d.reduce((a, b) => a + b, 0) / d.length;
  const p95 = d[Math.floor(d.length * 0.95)];
  check(
    'perf: frame times through the SHIP scene (real wheel steps)',
    1000 / avg >= 58 && p95 <= 20,
    `avg ${(1000 / avg).toFixed(1)} fps, p95 ${p95.toFixed(1)} ms, worst ${d[d.length - 1].toFixed(1)} ms over ${d.length} frames`,
  );
  await page.close();
}

/* ------------------------------------------------------------------ full pages */
if (run('fullpage')) {
  for (const theme of ['dark', 'light']) {
    for (const [, viewport] of VIEWS) {
      const tag = `${theme}-${viewport.width}`;
      const page = await open(viewport, { theme });
      // Journey: every scene's landing (first frame), the middle of its section, mid-trip, the end.
      const marks = await page.evaluate(() => {
        const k = window.__story.knots();
        const max = document.documentElement.scrollHeight - innerHeight;
        const pts = [];
        k.groups.forEach((g, i) => {
          const next = k.groups[i + 1];
          pts.push(g.landing);
          if (g.leave !== null && g.leave - g.landing > 40) pts.push((g.landing + g.leave) / 2);
          if (next && g.leave !== null) pts.push((g.leave + next.landing) / 2);
        });
        pts.push(max);
        return [...new Set(pts.map(Math.round))];
      });
      const frames = [];
      for (const y of marks) {
        await settleAt(page, y);
        await page.waitForTimeout(200);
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
      await settleAt(page, 0);
      await page.screenshot({ path: join(outDir, `fullpage-${tag}.png`), fullPage: true });
      check(`fullpage ${tag}: written`, true, `${marks.length} journey frames`);
      await page.close();
    }
  }
}

await writeFile(join(outDir, `check-pass8-${only}.json`), JSON.stringify(results, null, 2));
const failed = results.filter((r) => !r.ok);
console.log(failed.length ? `${failed.length} FAILED` : `all pass8 ${only} checks passed`);
await browser.close();
process.exitCode = failed.length ? 1 : 0;
