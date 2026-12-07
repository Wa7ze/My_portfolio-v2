// Performance traces (STORY.md "Performance budget").
//
//   trace   Chrome DevTools Performance traces (devtools.timeline + V8 CPU profile) of a full top-to-bottom
//           wheel scroll, then nav clicks in both directions, at each CPU throttle rate (RATES, default
//           1,4,6). Reports FPS per scene (rAF), long tasks, main-thread work by category per scene, the
//           raster / GPU threads, and JS self time mapped through the sourcemaps (build with --sourcemap).
//   ablate  The same scroll segment with one feature switched off at a time (backdrop-filter, grain,
//           story, offscreen scenes, idle loops, cursor, debug overlay): the estimated impact of each.
//   bugs    (?debug) under throttling: scrub desync after scrolling stops, nav sync (frames between two
//           scenes, wrong final frame, landing), #hash loads, resize / theme / language stutter, the intro.
//
// Usage: node scripts/perf-trace.mjs [base] [outDir] [trace|ablate|bugs|all]
//   RATES=1,4,6   DIST=<built dir with .map files, for JS attribution>
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { SourceMapConsumer } from 'source-map-js';

const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const base = process.argv[2] ?? 'http://localhost:4174/';
const outDir = process.argv[3] ?? 'screenshots/perf';
const only = process.argv[4] ?? 'all';
const RATES = (process.env.RATES ?? '1,4,6').split(',').map(Number);
const DIST = process.env.DIST ?? 'dist';
const VIEW = { width: 1920, height: 1080 };
const GROUPS = [
  ['s0', 'home'],
  ['s1', 'about'],
  ['s2', 'skills'],
  ['s3', 'projects'],
  ['s4', 'experience'],
  ['s5', 'contact'],
];
const NAV_ORDER = [
  'about',
  'skills',
  'projects',
  'experience',
  'contact',
  'experience',
  'projects',
  'skills',
  'about',
  'home',
  'contact',
  'home',
];
const CATS_FULL = [
  'devtools.timeline',
  'disabled-by-default-devtools.timeline',
  'disabled-by-default-devtools.timeline.frame',
  'blink.user_timing',
  'v8.execute',
  'disabled-by-default-v8.cpu_profiler',
  'latencyInfo',
];
const CATS_LIGHT = ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'blink.user_timing'];
const run = (m) => only === 'all' || only === m;

await mkdir(outDir, { recursive: true });
const browser = await chromium.launch({ executablePath: CHROME });

/* ------------------------------------------------------------------ page helpers */
const SAMPLER = () => {
  const P = (window.__perf = { f: [], long: [], phase: 'load', marks: {} });
  try {
    new PerformanceObserver((l) =>
      l.getEntries().forEach((e) => P.long.push([e.startTime, e.duration, P.phase])),
    ).observe({ type: 'longtask', buffered: true });
  } catch {
    /* no longtask API */
  }
  let last = 0;
  const tick = (now) => {
    if (last) P.f.push([now, now - last, window.scrollY, P.phase]);
    last = now;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  P.setPhase = (name) => {
    P.phase = name;
    const t = performance.now();
    performance.mark(`perf:${name}`);
    P.marks[name] = t;
  };
};

async function open({ rate = 1, debug = false, css = '', hash = '', mouse = true, script = null } = {}) {
  const ctx = await browser.newContext({ viewport: VIEW });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.error('pageerror:', e.message));
  await page.addInitScript(() => localStorage.setItem('theme', 'dark'));
  await page.addInitScript(SAMPLER);
  if (css)
    await page.addInitScript((c) => {
      document.addEventListener('DOMContentLoaded', () => {
        const s = document.createElement('style');
        s.textContent = c;
        document.head.append(s);
      });
    }, css);
  if (script) await page.addInitScript(script);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  const t0 = Date.now();
  await page.goto(`${base}${debug ? '?debug' : ''}${hash}`, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 60_000 });
  const boot = Date.now() - t0;
  await page.waitForFunction(() => document.documentElement.dataset.intro !== 'playing', null, {
    timeout: 60_000,
  });
  const intro = Date.now() - t0;
  await page.waitForTimeout(800);
  if (mouse) {
    await page.mouse.move(1400, 560);
    await page.mouse.move(1420, 580, { steps: 4 });
  }
  return { ctx, page, cdp, boot, intro };
}

/** Landing scroll positions of the scene groups (section tops, clamped to the page). */
const landings = (page) =>
  page.evaluate((groups) => {
    const max = document.documentElement.scrollHeight - innerHeight;
    return groups.map(([id, sec]) => {
      const el = document.getElementById(sec);
      return [id, Math.min(max, Math.max(0, el.getBoundingClientRect().top + scrollY))];
    });
  }, GROUPS);
const sceneAt = (L, y) => {
  let s = L[0][0];
  for (const [id, at] of L) if (y >= at - 1) s = id;
  return s;
};

async function wheelTo(page, { steps = 400, until = 'bottom', dy = 100, gap = 110 } = {}) {
  for (let i = 0; i < steps; i++) {
    const done = await page.evaluate(
      (u) =>
        u === 'bottom' ? scrollY >= document.documentElement.scrollHeight - innerHeight - 2 : scrollY >= u,
      until,
    );
    if (done) break;
    await page.mouse.wheel(0, dy);
    await page.waitForTimeout(gap);
  }
}

async function clickNav(page, id) {
  await page.evaluate((h) => document.querySelector(`header nav a[href="#${h}"]`)?.click(), id);
}

const stats = (dts) => {
  if (!dts.length) return { n: 0 };
  const s = [...dts].sort((a, b) => a - b);
  const sum = s.reduce((a, b) => a + b, 0);
  return {
    n: s.length,
    fps: +((1000 * s.length) / sum).toFixed(1),
    p95: +s[Math.floor(s.length * 0.95)].toFixed(1),
    worst: +s[s.length - 1].toFixed(1),
    janky: +((100 * s.filter((d) => d > 20).length) / s.length).toFixed(1), // % frames under 50 fps
    dropped: s.reduce((a, d) => a + Math.max(0, Math.round(d / 16.67) - 1), 0),
  };
};

/* ------------------------------------------------------------------ trace analysis */
const BUCKET = (name) => {
  if (/^(MinorGC|MajorGC|V8\.GC|BlinkGC|GCEvent|ThreadState::)/.test(name)) return 'gc';
  if (
    /^(FunctionCall|EvaluateScript|v8\.|V8\.|FireAnimationFrame|TimerFire|EventDispatch|RunMicrotasks|FireIdleCallback|XHR|ProfileCall|CompileScript|CompileCode|CacheScript|v8::)/.test(
      name,
    )
  )
    return 'scripting';
  if (
    /^(UpdateLayoutTree|RecalculateStyles|ParseAuthorStyleSheet|ScheduleStyleRecalculation|InvalidateLayout|StyleInvalidator)/.test(
      name,
    )
  )
    return 'style';
  if (/^(Layout|UpdateLayout|ComputeIntersections|IntersectionObserver|ResizeObserver)/.test(name))
    return 'layout';
  if (/^(Paint|PrePaint|PaintImage|PaintSetup|Decode|ImageDecode|RasterizeSVG)/.test(name)) return 'paint';
  if (
    /^(Layerize|Commit|UpdateLayerTree|CompositeLayers|UpdateLayer|SetLayerTreeId|BeginMainThreadFrame|ScrollLayer|Animation)/.test(
      name,
    )
  )
    return 'layerize/commit';
  if (/^HitTest/.test(name)) return 'hit test';
  return 'other';
};

function selfTimes(evts) {
  // evts: X events on one thread, sorted by ts. Returns [{e, self}] with nesting removed.
  const out = [];
  const stack = [];
  for (const e of evts) {
    while (stack.length && stack[stack.length - 1].end <= e.ts) stack.pop();
    const rec = { e, self: e.dur, end: e.ts + e.dur, top: stack.length === 0 };
    if (stack.length) stack[stack.length - 1].self -= e.dur;
    stack.push(rec);
    out.push(rec);
  }
  return out;
}

const mapCache = new Map();
async function consumerFor(url) {
  const file = url.split('/').pop()?.split('?')[0];
  if (!file) return null;
  if (mapCache.has(file)) return mapCache.get(file);
  const p = join(DIST, 'assets', `${file}.map`);
  const c = existsSync(p) ? new SourceMapConsumer(JSON.parse(await readFile(p, 'utf8'))) : null;
  mapCache.set(file, c);
  return c;
}
const short = (src) =>
  !src
    ? '?'
    : src
        .replace(/^.*node_modules\//, 'node_modules/')
        .replace(/^.*?src\//, 'src/')
        .replace(/^node_modules\/(gsap|lenis|react-dom|scheduler|react)\/.*$/, 'lib:$1');

async function analyze(trace, meta) {
  const events = trace.traceEvents ?? trace;
  const threads = new Map(); // `${pid}:${tid}` -> name
  const procs = new Map();
  for (const e of events) {
    if (e.ph === 'M' && e.name === 'thread_name') threads.set(`${e.pid}:${e.tid}`, e.args.name);
    if (e.ph === 'M' && e.name === 'process_name') procs.set(e.pid, e.args.name);
  }
  // The page's renderer main thread: the one carrying our user-timing marks.
  const markEvts = events.filter((e) => e.cat?.includes('blink.user_timing') && e.name?.startsWith('perf:'));
  const mainKey = markEvts.length ? `${markEvts[0].pid}:${markEvts[0].tid}` : null;
  const rendererPid = markEvts[0]?.pid;
  const markTs = Object.fromEntries(markEvts.map((e) => [e.name.slice(5), e.ts]));
  // perf.now (ms) -> trace ts (µs), from the first mark.
  const first = Object.keys(meta.marks).find((k) => markTs[k] !== undefined);
  const off = first ? markTs[first] - meta.marks[first] * 1000 : 0;
  const toTs = (ms) => off + ms * 1000;
  const startTs = toTs(meta.marks.scroll ?? meta.marks[first]);
  const endTs = toTs(meta.end);

  // Frame windows per scene / phase (from the rAF samples).
  const windows = [];
  for (const [t, dt, y, phase] of meta.frames) {
    const key = phase === 'scroll' ? `scroll:${sceneAt(meta.L, y)}` : phase;
    const w = windows[windows.length - 1];
    const a = toTs(t - dt);
    const b = toTs(t);
    if (w && w.key === key) w.b = b;
    else windows.push({ key, a, b });
  }
  const keyAt = (ts) => {
    for (const w of windows) if (ts >= w.a && ts < w.b) return w.key;
    return null;
  };

  const byThread = new Map();
  for (const e of events) {
    if (e.ph !== 'X' || !e.dur || e.ts < startTs || e.ts > endTs) continue;
    const k = `${e.pid}:${e.tid}`;
    if (!byThread.has(k)) byThread.set(k, []);
    byThread.get(k).push(e);
  }
  // Main thread: categories (self time) per window key, and long tasks.
  const cat = {};
  const names = {};
  const long = [];
  const mainEvts = (byThread.get(mainKey) ?? []).sort((a, b) => a.ts - b.ts || b.dur - a.dur);
  for (const r of selfTimes(mainEvts)) {
    const key = keyAt(r.e.ts) ?? 'other';
    const b = BUCKET(r.e.name);
    if (r.e.name === 'RunTask' || r.e.name === 'ThreadControllerImpl::RunTask') {
      if (r.top && r.e.dur > 50_000) long.push({ key, ms: +(r.e.dur / 1000).toFixed(1) });
      continue; // the task shell; its children carry the work
    }
    cat[key] ??= {};
    cat[key][b] = (cat[key][b] ?? 0) + r.self / 1000;
    names[r.e.name] = (names[r.e.name] ?? 0) + r.self / 1000;
  }
  // Other threads: busy time (top-level only), grouped by thread name and process.
  const busy = {};
  for (const [k, evts] of byThread) {
    if (k === mainKey) continue;
    const [pid] = k.split(':').map(Number);
    let tname = threads.get(k) ?? 'thread';
    tname = tname.replace(/\d+$/, '').replace(/CompositorTileWorker.*/, 'Raster workers');
    const pname = pid === rendererPid ? 'renderer' : (procs.get(pid) ?? 'proc');
    if (pname === 'Renderer' || (pname === 'renderer' && false)) continue;
    const label = `${pname}/${tname}`;
    let last = -1;
    let sum = 0;
    evts.sort((a, b) => a.ts - b.ts);
    for (const e of evts) {
      if (e.ts >= last) {
        sum += e.dur;
        last = e.ts + e.dur;
      }
    }
    busy[label] = (busy[label] ?? 0) + sum / 1000;
  }
  const secs = (endTs - startTs) / 1e6;

  // JS attribution from the V8 CPU profile.
  const nodes = new Map();
  const samples = [];
  let pStart = 0;
  for (const e of events) {
    if (e.name === 'Profile' && e.pid === rendererPid) pStart = e.args.data.startTime;
    if (e.name !== 'ProfileChunk' || e.pid !== rendererPid) continue;
    const cp = e.args.data.cpuProfile ?? {};
    for (const n of cp.nodes ?? []) nodes.set(n.id, n);
    const ids = cp.samples ?? [];
    const deltas = e.args.data.timeDeltas ?? [];
    for (let i = 0; i < ids.length; i++) {
      pStart += deltas[i] ?? 0;
      samples.push([pStart, ids[i]]);
    }
  }
  const leafSelf = {};
  const entry = {};
  const resolved = new Map();
  const resolve = async (n) => {
    if (resolved.has(n.id)) return resolved.get(n.id);
    const cf = n.callFrame;
    let r = { file: cf.url ? 'script' : cf.functionName || '(native)', fn: cf.functionName || '(anon)' };
    if (cf.url) {
      const c = await consumerFor(cf.url);
      if (c) {
        const o = c.originalPositionFor({ line: cf.lineNumber + 1, column: Math.max(0, cf.columnNumber) });
        r = { file: short(o.source), fn: o.name || cf.functionName || '(anon)' };
      } else r = { file: cf.url.split('/').pop(), fn: cf.functionName || '(anon)' };
    }
    resolved.set(n.id, r);
    return r;
  };
  samples.sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < samples.length - 1; i++) {
    const [ts, id] = samples[i];
    if (ts < startTs || ts > endTs) continue;
    const dt = Math.min(samples[i + 1][0] - ts, 5000) / 1000;
    const leaf = nodes.get(id);
    if (!leaf) continue;
    const lf = await resolve(leaf);
    if (['(idle)', '(program)'].includes(lf.fn)) continue;
    const lk = lf.file.startsWith('src/') ? `${lf.file} ${lf.fn}` : lf.file;
    leafSelf[lk] = (leafSelf[lk] ?? 0) + dt;
    // Entry: the first src/ frame from the root (who started this work).
    const chain = [];
    for (let n = leaf; n; n = nodes.get(n.parent)) chain.push(n);
    let ek = null;
    for (let j = chain.length - 1; j >= 0; j--) {
      const r = await resolve(chain[j]);
      if (r.file.startsWith('src/')) {
        ek = `${r.file} ${r.fn}`;
        break;
      }
    }
    if (!ek) {
      const libs = [];
      for (let j = chain.length - 1; j >= 0; j--) libs.push((await resolve(chain[j])).file);
      ek = libs.find((f) => f.startsWith('lib:') || f.startsWith('node_modules')) ?? lf.file;
      ek = `(no src frame) ${ek}`;
    }
    entry[ek] = (entry[ek] ?? 0) + dt;
  }
  const top = (o, n = 14) =>
    Object.entries(o)
      .sort((a, b) => b[1] - a[1])
      .slice(0, n)
      .map(([k, v]) => [k, +v.toFixed(1)]);
  const perSec = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, +(v / secs).toFixed(1)]));
  const catPerWindow = {};
  const durByKey = {};
  for (const w of windows) durByKey[w.key] = (durByKey[w.key] ?? 0) + (w.b - w.a) / 1e6;
  for (const [k, v] of Object.entries(cat))
    catPerWindow[k] = Object.fromEntries(
      Object.entries(v)
        .sort((a, b) => b[1] - a[1])
        .map(([b, ms]) => [b, +(ms / (durByKey[k] || secs)).toFixed(1)]),
    );
  return {
    secs: +secs.toFixed(1),
    mainKey,
    long,
    mainMsPerSec: catPerWindow,
    topEvents: top(names, 16),
    threadsMsPerSec: perSec(Object.fromEntries(top(busy, 12))),
    jsSelf: top(leafSelf, 22),
    jsEntry: top(entry, 22),
  };
}

/* ------------------------------------------------------------------ trace mode */
const summary = {};
if (run('trace')) {
  for (const rate of RATES) {
    const tag = `x${rate}`;
    console.log(`\n=== trace ${tag}`);
    const { ctx, page, boot, intro } = await open({ rate });
    const L = await landings(page);
    const domInfo = await page.evaluate(() => {
      const st = document.getElementById('story-stage');
      const perScene = {};
      st.querySelectorAll('[data-scene]').forEach((g) => {
        perScene[g.dataset.scene] = (perScene[g.dataset.scene] ?? 0) + g.querySelectorAll('*').length;
      });
      return {
        svgNodes: st.querySelectorAll('*').length,
        perScene,
        dom: document.querySelectorAll('*').length,
        gradients: st.querySelectorAll('radialGradient, linearGradient').length,
        filters: st.querySelectorAll('filter').length,
        panels: [...document.querySelectorAll('*')].filter(
          (e) => getComputedStyle(e).backdropFilter !== 'none',
        ).length,
      };
    });
    const loadLong = await page.evaluate(() =>
      window.__perf.long.filter((l) => l[2] === 'load').map((l) => +l[1].toFixed(0)),
    );
    const introFrames = await page.evaluate(() =>
      window.__perf.f.filter((f) => f[3] === 'load').map((f) => f[1]),
    );
    const tracePath = join(outDir, `trace-${tag}.json`);
    await browser.startTracing(page, { path: tracePath, categories: CATS_FULL });
    await page.evaluate(() => window.__perf.setPhase('scroll'));
    await wheelTo(page);
    await page.waitForTimeout(1500);
    const navResults = [];
    for (const id of NAV_ORDER) {
      await page.evaluate((n) => window.__perf.setPhase(`nav:${n}`), id);
      await clickNav(page, id);
      await page.waitForTimeout(2200);
    }
    await page.evaluate(() => window.__perf.setPhase('end'));
    const meta = await page.evaluate(() => ({
      frames: window.__perf.f,
      long: window.__perf.long,
      marks: window.__perf.marks,
      end: performance.now(),
    }));
    await browser.stopTracing();
    meta.L = L;
    // FPS per scene (rAF), nav jumps, long tasks (PerformanceObserver).
    const perScene = {};
    for (const [, dt, y] of meta.frames.filter((f) => f[3] === 'scroll')) {
      const s = sceneAt(L, y);
      (perScene[s] ??= []).push(dt);
    }
    const fps = Object.fromEntries(Object.entries(perScene).map(([k, v]) => [k, stats(v)]));
    fps.all = stats(meta.frames.filter((f) => f[3] === 'scroll').map((f) => f[1]));
    const navFrames = meta.frames.filter((f) => f[3].startsWith('nav:')).map((f) => f[1]);
    for (const id of NAV_ORDER) navResults.push(id);
    const longObs = meta.long
      .filter((l) => l[2] !== 'load')
      .map((l) => [l[2] === 'scroll' ? 'scroll' : l[2].split(':')[0], +l[1].toFixed(0)]);
    const trace = JSON.parse(await readFile(tracePath, 'utf8'));
    const an = await analyze(trace, meta);
    summary[tag] = {
      rate,
      boot,
      intro,
      introFps: stats(introFrames),
      loadLong,
      domInfo,
      landings: L,
      fps,
      nav: stats(navFrames),
      longTasks: {
        observed: longObs,
        scrollCount: longObs.filter((l) => l[0] === 'scroll').length,
        navCount: longObs.filter((l) => l[0] === 'nav').length,
        traceTop: an.long.sort((a, b) => b.ms - a.ms).slice(0, 12),
      },
      trace: an,
    };
    console.log(
      JSON.stringify({ fps, nav: summary[tag].nav, long: summary[tag].longTasks.scrollCount }, null, 0),
    );
    await writeFile(join(outDir, `summary-${tag}.json`), JSON.stringify(summary[tag], null, 2));
    await ctx.close();
  }
}

/* ------------------------------------------------------------------ ablations */
// Features switched off one at a time over the same segment: the About landing → 34 wheel steps (S1 →
// S4), then 3 s with no input (idle cost only).
const NEIGHBORS_ONLY = () => {
  const ids = ['home', 'about', 'skills', 'projects', 'experience', 'contact'];
  const tick = () => {
    const stage = document.getElementById('story-stage');
    if (stage) {
      let cur = 0;
      ids.forEach((id, i) => {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= 2) cur = i;
      });
      stage.querySelectorAll('[data-scene]').forEach((g) => {
        const i = Number(g.dataset.scene.slice(1));
        g.style.display = Math.abs(i - cur) <= 1 || i === cur + 1 ? '' : 'none';
      });
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};
const PAUSE_IDLES = () => {
  window.__pauseIdles = () => {
    const g = window.__story?.gsap;
    if (!g) return 'no gsap';
    const tw = g.globalTimeline.getChildren(true, true, true).filter((a) => a.repeat() === -1);
    tw.forEach((a) => a.pause());
    return tw.length;
  };
};
/** The gravity-grid ground never gets a 2D context, so its engine never starts (no JS, no paint). */
const NO_GROUND = () => {
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, opts) {
    return this.hasAttribute('data-ground') ? null : getContext.call(this, type, opts);
  };
};
// ABLATE_ONLY=base,no-ground runs a subset (comma-separated variant names).
const VARIANTS = [
  ['base', {}],
  ['no-ground', { script: NO_GROUND }],
  ['no-backdrop', { css: '*{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}' }],
  ['no-grain', { css: '.grain{display:none!important}' }],
  ['no-card-glow', { css: '.panel,[class*="shadow"]{box-shadow:none!important}' }],
  ['no-vignette', { css: '#story-stage + div{display:none!important}' }],
  ['neighbors-only', { script: NEIGHBORS_ONLY }],
  ['no-story', { css: '#story-stage{display:none!important}' }],
  ['no-cursor', { mouse: false }],
  ['debug', { debug: true, script: PAUSE_IDLES }],
  ['debug+no-repeat-idles', { debug: true, script: PAUSE_IDLES, pause: true }],
];
if (run('ablate')) {
  const rows = [];
  for (const rate of (process.env.ABLATE_RATES ?? '1,6').split(',').map(Number)) {
    const only = process.env.ABLATE_ONLY?.split(',');
    for (const [name, opt] of VARIANTS.filter(([n]) => !only || only.includes(n))) {
      const { ctx, page } = await open({ rate, ...opt });
      if (opt.pause) console.log('paused idles:', await page.evaluate(() => window.__pauseIdles()));
      const L = await landings(page);
      await page.evaluate((y) => window.scrollTo(0, y), L[1][1]);
      await page.waitForTimeout(1200);
      await browser.startTracing(page, { path: join(outDir, `ablate.json`), categories: CATS_LIGHT });
      await page.evaluate(() => window.__perf.setPhase('scroll'));
      for (let i = 0; i < 34; i++) {
        await page.mouse.wheel(0, 100);
        await page.waitForTimeout(110);
      }
      await page.waitForTimeout(1200);
      await page.evaluate(() => window.__perf.setPhase('still'));
      await page.waitForTimeout(3000);
      await page.evaluate(() => window.__perf.setPhase('end'));
      const meta = await page.evaluate(() => ({
        frames: window.__perf.f,
        marks: window.__perf.marks,
        end: performance.now(),
      }));
      await browser.stopTracing();
      meta.L = L;
      const an = await analyze(JSON.parse(await readFile(join(outDir, 'ablate.json'), 'utf8')), meta);
      const sc = stats(meta.frames.filter((f) => f[3] === 'scroll').map((f) => f[1]));
      const still = stats(meta.frames.filter((f) => f[3] === 'still').map((f) => f[1]));
      const main = (k) => {
        const parts = Object.entries(an.mainMsPerSec)
          .filter(([w]) => w.startsWith(k))
          .map(([, v]) => Object.values(v).reduce((a, b) => a + b, 0));
        return +(parts.reduce((a, b) => a + b, 0) / Math.max(1, parts.length)).toFixed(0);
      };
      const gpu = Object.entries(an.threadsMsPerSec)
        .filter(([k]) => /Gpu|Viz/i.test(k))
        .reduce((a, [, v]) => a + v, 0);
      const raster = Object.entries(an.threadsMsPerSec)
        .filter(([k]) => /Raster/i.test(k))
        .reduce((a, [, v]) => a + v, 0);
      const row = {
        rate,
        name,
        scrollFps: sc.fps,
        scrollP95: sc.p95,
        janky: sc.janky,
        stillFps: still.fps,
        mainScroll: main('scroll'),
        mainStill: main('still'),
        gpu: +gpu.toFixed(0),
        raster: +raster.toFixed(0),
      };
      rows.push(row);
      console.log(JSON.stringify(row));
      await ctx.close();
    }
  }
  summary.ablate = rows;
  await writeFile(join(outDir, 'ablate.json'), JSON.stringify(rows, null, 2));
}

/* ------------------------------------------------------------------ bugs */
if (run('bugs')) {
  const bugs = {};
  for (const rate of (process.env.BUG_RATES ?? '1,6').split(',').map(Number)) {
    const tag = `x${rate}`;
    const B = (bugs[tag] = {});
    const { ctx, page } = await open({ rate, debug: true });
    const timeAt = () =>
      page.evaluate(() => {
        const S = window.__story;
        const { s, t } = S.knots();
        const y = scrollY;
        let v = t[t.length - 1];
        if (y <= s[0]) v = t[0];
        else
          for (let i = 1; i < s.length; i++)
            if (y <= s[i]) {
              v =
                s[i] > s[i - 1] ? t[i - 1] + ((t[i] - t[i - 1]) * (y - s[i - 1])) / (s[i] - s[i - 1]) : t[i];
              break;
            }
        return { target: v, progress: S.timeline.progress(), y };
      });
    // 1. Desync: scroll in bursts, stop, measure the settle time and the residual error.
    B.desync = [];
    for (let k = 0; k < 6; k++) {
      for (let i = 0; i < 12; i++) {
        await page.mouse.wheel(0, 100);
        await page.waitForTimeout(90);
      }
      const t0 = Date.now();
      let settle = null;
      let last;
      while (Date.now() - t0 < 5000) {
        last = await timeAt();
        if (Math.abs(last.target - last.progress) < 0.0005) {
          settle = Date.now() - t0;
          break;
        }
        await page.waitForTimeout(50);
      }
      B.desync.push({
        y: Math.round(last.y),
        err: +(last.target - last.progress).toFixed(4),
        settleMs: settle,
      });
    }
    // 2. Per-frame lag during a continuous scroll (story time behind the scroll's own story time).
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(1500);
    const lagP = page.evaluate(async () => {
      const S = window.__story;
      const out = [];
      const t0 = performance.now();
      await new Promise((res) => {
        const f = (now) => {
          out.push([now - t0, S.timeline.progress(), scrollY]);
          if (now - t0 < 6000) requestAnimationFrame(f);
          else res();
        };
        requestAnimationFrame(f);
      });
      return out;
    });
    for (let i = 0; i < 45; i++) {
      await page.mouse.wheel(0, 100);
      await page.waitForTimeout(100);
    }
    const lag = await lagP;
    const jumps = lag.slice(1).map((r, i) => Math.abs(r[1] - lag[i][1]));
    const sj = [...jumps].sort((a, b) => a - b);
    B.scrubRun = {
      frames: lag.length,
      maxStoryJumpPerFrame: +sj[sj.length - 1].toFixed(4),
      medianJump: +sj[Math.floor(sj.length / 2)].toFixed(5),
      gapsOver50ms: lag.slice(1).filter((r, i) => r[0] - lag[i][0] > 50).length,
    };
    // 3. Nav sync: every link, both directions.
    const groups = await page.evaluate(() => window.__story.knots().groups);
    const arriveOf = Object.fromEntries(groups.map((g) => [g.id, g]));
    const secToGroup = {
      home: 's0',
      about: 's1',
      skills: 's2',
      projects: 's3',
      experience: 's4',
      contact: 's5',
    };
    B.nav = [];
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(1500);
    for (const id of NAV_ORDER) {
      const g = arriveOf[secToGroup[id]];
      const sampler = page.evaluate(async () => {
        const S = window.__story;
        const st = document.getElementById('story-stage');
        const out = [];
        const t0 = performance.now();
        await new Promise((res) => {
          const f = (now) => {
            out.push([now - t0, S.timeline.progress(), +getComputedStyle(st).opacity, scrollY]);
            if (now - t0 < 3600) requestAnimationFrame(f);
            else res();
          };
          requestAnimationFrame(f);
        });
        return out;
      });
      await page.waitForTimeout(30);
      const before = (await timeAt()).progress;
      await clickNav(page, id);
      const s = await sampler;
      const end = s[s.length - 1];
      const target = g.arrive;
      // Values that are neither the start frame nor the target, while the stage is visible.
      const between = s.filter(
        (r) => Math.abs(r[1] - before) > 0.002 && Math.abs(r[1] - target) > 0.002 && r[2] > 0.05,
      ).length;
      const landedAt = s.find((r) => Math.abs(r[3] - g.landing) < 2)?.[0] ?? null;
      B.nav.push({
        to: id,
        from: +before.toFixed(3),
        target: +target.toFixed(4),
        final: +end[1].toFixed(4),
        ok: Math.abs(end[1] - target) < 0.0006 && Math.abs(end[3] - g.landing) < 3 && between === 0,
        betweenFrames: between,
        landY: Math.round(end[3]),
        wantY: Math.round(g.landing),
        landedMs: landedAt && Math.round(landedAt),
        stageOpacity: end[2],
        worstFrame: +Math.max(...s.slice(1).map((r, i) => r[0] - s[i][0])).toFixed(0),
      });
      await page.waitForTimeout(500);
    }
    // 4. Resize stutter + sync after resize.
    await clickNav(page, 'skills');
    await page.waitForTimeout(3000);
    await page.evaluate(() => window.__perf.setPhase('resize'));
    const longBefore = await page.evaluate(() => window.__perf.long.length);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(2500);
    const afterA = await timeAt();
    await page.setViewportSize(VIEW);
    await page.waitForTimeout(2500);
    const afterB = await timeAt();
    const rl = await page.evaluate(
      (n) => window.__perf.long.slice(n).map((l) => +l[1].toFixed(0)),
      longBefore,
    );
    const rf = await page.evaluate(() => window.__perf.f.filter((f) => f[3] === 'resize').map((f) => f[1]));
    B.resize = {
      longTasks: rl,
      frames: stats(rf),
      syncAfter1280: +(afterA.target - afterA.progress).toFixed(4),
      syncAfter1920: +(afterB.target - afterB.progress).toFixed(4),
      progressAfter: +afterB.progress.toFixed(4),
      skillsArrive: arriveOf.s2.arrive,
    };
    // 5. Theme toggle + language switch.
    for (const [label, fn] of [
      ['theme', () => document.querySelector('[data-theme-toggle]')?.click()],
      [
        'language',
        () => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'AR')?.click(),
      ],
    ]) {
      const n = await page.evaluate(() => window.__perf.long.length);
      await page.evaluate((l) => window.__perf.setPhase(l), label);
      await page.evaluate(fn);
      await page.waitForTimeout(2500);
      const t = await timeAt();
      B[label] = {
        longTasks: await page.evaluate((k) => window.__perf.long.slice(k).map((l) => +l[1].toFixed(0)), n),
        frames: stats(
          await page.evaluate((l) => window.__perf.f.filter((f) => f[3] === l).map((f) => f[1]), label),
        ),
        sync: +(t.target - t.progress).toFixed(4),
      };
    }
    await ctx.close();
    // 6. #hash load and the intro under throttling.
    const h = await open({ rate, debug: true, hash: '#experience' });
    await h.page.waitForTimeout(2500);
    const hs = await h.page.evaluate(() => {
      const S = window.__story;
      const g = S.knots().groups.find((x) => x.id === 's4');
      return { progress: S.timeline.progress(), arrive: g.arrive, y: scrollY, landing: g.landing };
    });
    B.hash = {
      ...hs,
      ok: Math.abs(hs.progress - hs.arrive) < 0.0006 && Math.abs(hs.y - hs.landing) < 3,
      introMs: h.intro,
    };
    await h.ctx.close();
    const i = await open({ rate, debug: false });
    B.intro = {
      bootMs: i.boot,
      introDoneMs: i.intro,
      frames: stats(
        await i.page.evaluate(() => window.__perf.f.filter((f) => f[3] === 'load').map((f) => f[1])),
      ),
      loadLongTasks: await i.page.evaluate(() => window.__perf.long.map((l) => +l[1].toFixed(0))),
    };
    await i.ctx.close();
    console.log(tag, JSON.stringify(B, null, 1));
  }
  summary.bugs = bugs;
  await writeFile(join(outDir, 'bugs.json'), JSON.stringify(bugs, null, 2));
}

/* ------------------------------------------------------------------ still (idle cost per scene) */
// No input at all: what the page costs per second while the visitor just reads a section.
if (run('still')) {
  const out = {};
  for (const rate of (process.env.STILL_RATES ?? '6').split(',').map(Number)) {
    const { ctx, page } = await open({ rate });
    const L = await landings(page);
    for (const [id, y] of L) {
      await page.evaluate((v) => window.scrollTo(0, v + 200), y);
      await page.waitForTimeout(2500);
      const tp = join(outDir, 'still.json');
      await browser.startTracing(page, { path: tp, categories: CATS_FULL });
      await page.evaluate(() => window.__perf.setPhase('still'));
      await page.waitForTimeout(3000);
      await page.evaluate(() => window.__perf.setPhase('end'));
      const meta = await page.evaluate(() => ({
        frames: window.__perf.f,
        marks: window.__perf.marks,
        end: performance.now(),
      }));
      await browser.stopTracing();
      meta.marks.scroll = meta.marks.still;
      meta.L = L;
      const an = await analyze(JSON.parse(await readFile(tp, 'utf8')), meta);
      const fr = stats(
        meta.frames.filter((f) => f[3] === 'still' && f[0] >= meta.marks.still).map((f) => f[1]),
      );
      out[`x${rate}:${id}`] = {
        fps: fr.fps,
        main: an.mainMsPerSec.still,
        jsEntry: an.jsEntry.slice(0, 8),
        top: an.topEvents.slice(0, 8),
      };
      console.log(`x${rate}:${id}`, JSON.stringify(out[`x${rate}:${id}`]));
    }
    await ctx.close();
  }
  await writeFile(join(outDir, 'still-summary.json'), JSON.stringify(out, null, 2));
}

await writeFile(join(outDir, `summary-${only}.json`), JSON.stringify(summary, null, 2));
await browser.close();
