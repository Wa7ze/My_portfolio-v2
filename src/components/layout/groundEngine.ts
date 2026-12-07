import { groundView, onGroundPing, subscribeGround } from '../../lib/ground';
import { prefersReducedMotion } from '../../lib/motion';
import { getTier, subscribeTier, type Tier } from '../../lib/quality';
import { FLOOR_Y, FOCAL_CY, H, PARALLAX } from '../../story/world';

/*
 * The gravity-grid ground (user decision 2026-12-05): the whole site sits on an engineering-paper grid,
 * and the pointer is a centre of gravity the grid shifts and pulls toward.
 *
 * One fixed canvas BELOW the story stage. Each frame it:
 *  1. paints the floors' base tones (STORY.md "Color system": black / grey, sugar white / darker
 *     grey). The split between two floors sits behind the opaque slab between them, blended across
 *     the slab's height, so each wall shows its own tone and no seam is ever visible;
 *  2. strokes the grid (minor hairlines, every 4th line brighter), panning with the story camera at
 *     the walls' parallax (0.6×) and zooming with the intro;
 *  3. displaces every sampled point by the pointer's well and the active ping ripples, and lights the
 *     lines and intersection nodes near the well.
 *
 * Well: D(p) = (w − p) · S · exp(−|p − w|² / R²). S < 0.5, so lines bend but never fold. The well's
 * position, its strength and a small global shift ride damped springs: the grid lags, overshoots a
 * little and settles. Moving fast deepens the well and tugs the grid along; resting keeps a gentle pull.
 *
 * Cost (STORY.md "Performance budget"): it draws only while something moves (springs, ripples, the
 * camera, the intro zoom) and sleeps otherwise; lines are sampled densely only near the well or a
 * ripple. HIGH: DPR ≤ 1.5, glow pass (clipped to the well) and nodes. MEDIUM: DPR 1. LOW: DPR 1, no
 * glow pass or nodes, 30 Hz, and scrolling releases the well. Reduced motion: a still grid (no well,
 * no ripples).
 */

interface Ticker {
  add: (fn: () => void) => void;
  remove: (fn: () => void) => void;
}

/** requestAnimationFrame as a ticker (pages without GSAP: the 404 page). */
function rafTicker(): Ticker {
  const fns = new Set<() => void>();
  let id = 0;
  const loop = () => {
    fns.forEach((fn) => fn());
    id = fns.size ? requestAnimationFrame(loop) : 0;
  };
  return {
    add(fn) {
      fns.add(fn);
      if (!id) id = requestAnimationFrame(loop);
    },
    remove(fn) {
      fns.delete(fn);
      if (!fns.size && id) {
        cancelAnimationFrame(id);
        id = 0;
      }
    },
  };
}

/* ------------------------------------------------------------------ tuning */

const CELL_DESKTOP = 44;
const CELL_MOBILE = 36;
/** Every MAJOR-th line is brighter (graph paper). */
const MAJOR = 4;
/** Well radius (px) and strength: resting pull, extra pull while moving fast. */
const R_DESKTOP = 210;
const R_MOBILE = 150;
const S_REST = 0.26;
const S_BOOST = 0.16;
/** Pointer speed (px/s) that gives the full boost. */
const BOOST_SPEED = 1400;
/** Sampling step (px) along a line inside a disturbed span. The well bends a line gently (radius of
 *  curvature ≥ 300 px, so a 16 px chord stays within 0.1 px of the curve); a ripple's 80 px wave
 *  needs the fine step. */
const STEP_WELL = 16;
const STEP_RIPPLE = 9;
/** The well's reach, in R: beyond it the pull is under 0.6 px even at full boost. */
const REACH = 2.45;
/** LOW tier: the well lets go while the camera moves and returns this long (ms) after it stops. */
const LOW_SETTLE_MS = 180;
/** Ping ripple: speed (px/s), lifetime (s), amplitude (px), wavelength (px), envelope (px). */
const RIPPLE = { speed: 620, life: 1.3, amp: 9, wave: 80, width: 46, max: 4 } as const;
/** The floor split sits in the middle of the opaque band between two floors (local y). */
const SLAB_TOP = FLOOR_Y;
const SLAB_BOTTOM = H + 14;

/** Damped spring (semi-implicit Euler). */
interface Spring {
  x: number;
  v: number;
}
const spring = (s: Spring, target: number, k: number, zeta: number, dt: number) => {
  const c = 2 * zeta * Math.sqrt(k);
  s.v += (k * (target - s.x) - c * s.v) * dt;
  s.x += s.v * dt;
};

interface Palette {
  tone: [string, string];
  minor: string;
  major: string;
  glow: string;
  glowEdge: string;
  pool: string;
  node: string;
  nodeHalo: string;
}

function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  const light = document.documentElement.dataset.theme === 'light';
  const tone: [string, string] = [v('--color-base-0', '#0a0a0c'), v('--color-base-1', '#1a1a1e')];
  return light
    ? {
        tone,
        minor: 'rgb(0 101 122 / 0.075)',
        major: 'rgb(0 101 122 / 0.15)',
        glow: 'rgb(0 120 140 / 0.55)',
        glowEdge: 'rgb(0 120 140 / 0)',
        pool: 'rgb(0 240 255 / 0.07)',
        node: 'rgb(0 101 122 / 0.85)',
        nodeHalo: 'rgb(0 240 255 / 0.3)',
      }
    : {
        tone,
        minor: 'rgb(204 252 255 / 0.05)',
        major: 'rgb(204 252 255 / 0.1)',
        glow: 'rgb(230 254 255 / 0.6)',
        glowEdge: 'rgb(0 240 255 / 0)',
        pool: 'rgb(0 240 255 / 0.05)',
        node: 'rgb(240 255 255 / 0.95)',
        nodeHalo: 'rgb(0 240 255 / 0.28)',
      };
}

interface Ripple {
  x: number;
  y: number;
  t0: number;
}

/** Debug / checks (window.__ground). */
export interface GroundDebug {
  frames: number;
  running: boolean;
  well: { x: number; y: number; s: number };
  /** The base tone painted at screen row y (CSS colour, for the checks' tone order). */
  toneAt: (y: number) => string;
}

export function startGround(canvas: HTMLCanvasElement, ticker: Ticker = rafTicker()): () => void {
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) return () => {};
  const ctx: CanvasRenderingContext2D = context;

  const reduced = prefersReducedMotion();
  let tier: Tier = getTier();
  let palette = readPalette();
  let vw = 0;
  let vh = 0;
  let dpr = 1;

  // Pointer (screen px) and its smoothed speed.
  const pointer = { x: 0, y: 0, active: false, speed: 0, t: 0, vx: 0, vy: 0 };
  // Well position, strength and the global shift (springs).
  const wx: Spring = { x: 0, v: 0 };
  const wy: Spring = { x: 0, v: 0 };
  const ws: Spring = { x: 0, v: 0 };
  const sx: Spring = { x: 0, v: 0 };
  const sy: Spring = { x: 0, v: 0 };
  const ripples: Ripple[] = [];

  let running = false;
  let dirty = true;
  let last = 0;
  let skip = false;
  let viewMovedAt = -Infinity;
  const debug: GroundDebug = { frames: 0, running: false, well: { x: 0, y: 0, s: 0 }, toneAt: () => '' };
  (window as unknown as { __ground?: GroundDebug }).__ground = debug;

  const mobile = () => vw < 1024;

  /** Screen y of a mid-layer world y (camera, layout frame and intro zoom). */
  const screenOfWorld = (worldY: number) => {
    const v = groundView();
    const y = v.cy + v.ppu * (worldY - v.camY - FOCAL_CY);
    return v.zoom === 1 ? y : v.zy + (y - v.zy) * v.zoom;
  };
  /** The floor whose tone is painted at screen row y: split at the middle of each slab. */
  debug.toneAt = (y: number) => {
    const tones = groundView().tones.length ? groundView().tones : [0 as const];
    let floor = 0;
    for (let i = 0; i < tones.length - 1; i++) {
      if (y > screenOfWorld(i * H + (SLAB_TOP + SLAB_BOTTOM) / 2)) floor = i + 1;
    }
    return palette.tone[tones[floor] ?? 0];
  };

  function resize() {
    const want = tier === 'high' ? Math.min(1.5, window.devicePixelRatio || 1) : 1;
    vw = window.innerWidth;
    vh = window.innerHeight;
    dpr = want;
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    wake();
  }

  /* ---------------------------------------------------------------- field */

  /** Displaced position of a grid point (writes into out). */
  const out = { x: 0, y: 0 };
  function displace(x: number, y: number, R: number, now: number) {
    let dx = 0;
    let dy = 0;
    const s = ws.x;
    if (s > 0.0005) {
      const ex = wx.x - x;
      const ey = wy.x - y;
      const r2 = ex * ex + ey * ey;
      if (r2 < REACH * REACH * R * R) {
        const f = s * Math.exp(-r2 / (R * R));
        dx += ex * f;
        dy += ey * f;
      }
    }
    for (const rp of ripples) {
      const age = (now - rp.t0) / 1000;
      const ex = x - rp.x;
      const ey = y - rp.y;
      const r = Math.hypot(ex, ey);
      const d = r - age * RIPPLE.speed;
      if (Math.abs(d) > RIPPLE.width * 3 || r < 0.5) continue;
      const fade = (1 - age / RIPPLE.life) ** 2;
      const a =
        RIPPLE.amp *
        fade *
        Math.sin((d * 2 * Math.PI) / RIPPLE.wave) *
        Math.exp(-(d * d) / (RIPPLE.width * RIPPLE.width));
      dx += (ex / r) * a;
      dy += (ey / r) * a;
    }
    out.x = x + dx;
    out.y = y + dy;
  }

  /** Disturbed spans along a line (for dense sampling), as [from, to] pairs, merged. */
  function spans(across: number, vertical: boolean, R: number, now: number): [number, number][] {
    const list: [number, number][] = [];
    if (ws.x > 0.0005) {
      const reach = R * REACH;
      const c = vertical ? wx.x : wy.x;
      const along = vertical ? wy.x : wx.x;
      if (Math.abs(across - c) < reach) {
        const half = Math.sqrt(reach * reach - (across - c) ** 2);
        list.push([along - half, along + half]);
      }
    }
    for (const rp of ripples) {
      const reach = ((now - rp.t0) / 1000) * RIPPLE.speed + RIPPLE.width * 3;
      const c = vertical ? rp.x : rp.y;
      const along = vertical ? rp.y : rp.x;
      if (Math.abs(across - c) < reach) {
        const half = Math.sqrt(reach * reach - (across - c) ** 2);
        list.push([along - half, along + half]);
      }
    }
    list.sort((a, b) => a[0] - b[0]);
    const merged: [number, number][] = [];
    for (const s of list) {
      const prev = merged[merged.length - 1];
      if (prev && s[0] <= prev[1]) prev[1] = Math.max(prev[1], s[1]);
      else merged.push([s[0], s[1]]);
    }
    return merged;
  }

  /** Adds one grid line to `path`, sampled densely only where it is disturbed. */
  function line(
    path: Path2D,
    across: number,
    vertical: boolean,
    lo: number,
    hi: number,
    R: number,
    now: number,
  ) {
    const pt = (along: number, first: boolean) => {
      if (vertical) displace(across, along, R, now);
      else displace(along, across, R, now);
      if (first) path.moveTo(out.x, out.y);
      else path.lineTo(out.x, out.y);
    };
    const run = (a0: number, b0: number, step: number) => {
      const a = Math.max(lo, a0);
      const b = Math.min(hi, b0);
      if (b <= a) return;
      for (let t = a; t < b; t += step) pt(t, false);
      pt(b, false);
    };
    pt(lo, true);
    if (ripples.length) {
      for (const [a0, b0] of spans(across, vertical, R, now)) run(a0, b0, STEP_RIPPLE);
    } else if (ws.x > 0.0005) {
      // The common case, without allocations: one span round the well, if the line passes near it.
      const reach = R * REACH;
      const off = across - (vertical ? wx.x : wy.x);
      if (Math.abs(off) < reach) {
        const half = Math.sqrt(reach * reach - off * off);
        const along = vertical ? wy.x : wx.x;
        run(along - half, along + half, STEP_WELL);
      }
    }
    pt(hi, false);
  }

  /* ---------------------------------------------------------------- draw */

  function draw(now: number) {
    const v = groundView();
    const z = v.zoom;
    const zx = v.zoom === 1 ? 0 : v.zx;
    const zy = v.zoom === 1 ? 0 : v.zy;
    const zoomX = (x: number) => zx + (x - zx) * z;
    const zoomY = (y: number) => zy + (y - zy) * z;
    const R = mobile() ? R_MOBILE : R_DESKTOP;
    const cell = mobile() ? CELL_MOBILE : CELL_DESKTOP;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1. Floor tones, split behind the slabs (a mid-layer point at world Y is at cy + ppu·(Y − camY − FOCAL_CY)).
    const screenOf = screenOfWorld;
    const tones = v.tones.length ? v.tones : [0 as const];
    const toneOf = (i: number) => palette.tone[tones[Math.max(0, Math.min(tones.length - 1, i))] ?? 0];
    ctx.fillStyle = toneOf(0);
    ctx.fillRect(0, 0, vw, vh);
    for (let i = 0; i < tones.length - 1; i++) {
      const top = screenOf(i * H + SLAB_TOP);
      const bottom = screenOf(i * H + SLAB_BOTTOM);
      if (bottom <= 0) {
        ctx.fillStyle = toneOf(i + 1);
        ctx.fillRect(0, 0, vw, vh);
        continue;
      }
      if (top >= vh) break;
      if (toneOf(i) !== toneOf(i + 1)) {
        const g = ctx.createLinearGradient(0, top, 0, bottom);
        g.addColorStop(0, toneOf(i));
        g.addColorStop(1, toneOf(i + 1));
        ctx.fillStyle = g;
        ctx.fillRect(0, Math.max(0, top), vw, Math.min(vh, bottom) - Math.max(0, top));
      }
      ctx.fillStyle = toneOf(i + 1);
      ctx.fillRect(0, Math.max(0, bottom), vw, vh - Math.max(0, bottom));
    }

    const s = ws.x;
    const lit = !reduced && s > 0.002;
    // 2. A soft light pool under the well.
    if (lit && tier !== 'low') {
      const g = ctx.createRadialGradient(wx.x, wy.x, 0, wx.x, wy.x, R * 1.6);
      g.addColorStop(0, palette.pool);
      g.addColorStop(1, 'rgb(0 0 0 / 0)');
      ctx.globalAlpha = Math.min(1, s / S_REST);
      ctx.fillStyle = g;
      ctx.fillRect(wx.x - R * 1.6, wy.x - R * 1.6, R * 3.2, R * 3.2);
      ctx.globalAlpha = 1;
    }

    // 3. Grid lines, panned with the walls (bg parallax) and the intro zoom, then displaced.
    const c = cell * z;
    const offY = -PARALLAX.bg * v.camY * v.ppu + v.cy;
    const baseX = vw / 2;
    const pad = c + 24;
    const minor = new Path2D();
    const major = new Path2D();
    // Vertical lines: base x = baseX + k·cell (zoomed).
    const k0 = Math.ceil(((-pad - zx) / z + zx - baseX) / cell);
    const k1 = Math.floor(((vw + pad - zx) / z + zx - baseX) / cell);
    for (let k = k0; k <= k1; k++) {
      const x = zoomX(baseX + k * cell) + sx.x;
      line(((k % MAJOR) + MAJOR) % MAJOR === 0 ? major : minor, x, true, -pad, vh + pad, R, now);
    }
    const j0 = Math.ceil(((-pad - zy) / z + zy - offY) / cell);
    const j1 = Math.floor(((vh + pad - zy) / z + zy - offY) / cell);
    for (let j = j0; j <= j1; j++) {
      const y = zoomY(offY + j * cell) + sy.x;
      line(((j % MAJOR) + MAJOR) % MAJOR === 0 ? major : minor, y, false, -pad, vw + pad, R, now);
    }
    ctx.lineWidth = 1;
    ctx.strokeStyle = palette.minor;
    ctx.stroke(minor);
    ctx.strokeStyle = palette.major;
    ctx.stroke(major);

    // 4. Light near the well: the same lines again through a radial gradient, plus glowing nodes.
    if (lit && tier !== 'low') {
      const g = ctx.createRadialGradient(wx.x, wy.x, 0, wx.x, wy.x, R * 1.25);
      g.addColorStop(0, palette.glow);
      g.addColorStop(1, palette.glowEdge);
      ctx.globalAlpha = Math.min(1, s / S_REST);
      ctx.strokeStyle = g;
      // The gradient is clear beyond 1.25 R: only the box round the well is worth rasterizing.
      ctx.save();
      ctx.beginPath();
      ctx.rect(wx.x - R * 1.25, wy.x - R * 1.25, R * 2.5, R * 2.5);
      ctx.clip();
      ctx.stroke(minor);
      ctx.stroke(major);
      ctx.restore();
      if (tier === 'high') {
        const reach = R * 1.15;
        for (let k = k0; k <= k1; k++) {
          const bx = zoomX(baseX + k * cell) + sx.x;
          if (Math.abs(bx - wx.x) > reach * 1.4) continue;
          for (let j = j0; j <= j1; j++) {
            const by = zoomY(offY + j * cell) + sy.x;
            const d = Math.hypot(bx - wx.x, by - wy.x);
            if (d > reach * 1.4) continue;
            displace(bx, by, R, now);
            const a = Math.max(0, 1 - Math.hypot(out.x - wx.x, out.y - wy.x) / reach);
            if (a <= 0.02) continue;
            const size = 1.2 + a * 1.8;
            ctx.globalAlpha = a * Math.min(1, s / S_REST);
            ctx.fillStyle = palette.nodeHalo;
            ctx.fillRect(out.x - size * 2, out.y - size * 2, size * 4, size * 4);
            ctx.fillStyle = palette.node;
            ctx.fillRect(out.x - size / 2, out.y - size / 2, size, size);
          }
        }
      }
      ctx.globalAlpha = 1;
    }

    // 5. Ripple rings light the lines they pass through.
    if (!reduced && tier !== 'low') {
      for (const rp of ripples) {
        const age = (now - rp.t0) / 1000;
        const r = age * RIPPLE.speed;
        const g = ctx.createRadialGradient(
          rp.x,
          rp.y,
          Math.max(0, r - RIPPLE.width),
          rp.x,
          rp.y,
          r + RIPPLE.width,
        );
        g.addColorStop(0, palette.glowEdge);
        g.addColorStop(0.5, palette.glow);
        g.addColorStop(1, palette.glowEdge);
        ctx.globalAlpha = 0.7 * (1 - age / RIPPLE.life) ** 2;
        ctx.strokeStyle = g;
        ctx.stroke(minor);
        ctx.stroke(major);
      }
      ctx.globalAlpha = 1;
    }
    debug.frames++;
  }

  /* ---------------------------------------------------------------- loop */

  function tick() {
    const now = performance.now();
    const dt = Math.min(1 / 30, Math.max(0, (now - (last || now)) / 1000));
    last = now;

    // Pointer speed decays when it stops moving.
    pointer.speed *= Math.exp(-dt * 7);
    pointer.vx *= Math.exp(-dt * 7);
    pointer.vy *= Math.exp(-dt * 7);
    for (let i = ripples.length - 1; i >= 0; i--) {
      if ((now - (ripples[i]?.t0 ?? 0)) / 1000 > RIPPLE.life) ripples.splice(i, 1);
    }

    let moving = false;
    // LOW tier: scrolling releases the well (straight lines are the cheap ones); it pulls again once
    // the camera rests, so the loop stays awake (without drawing) until then.
    const held = tier !== 'low' || now - viewMovedAt > LOW_SETTLE_MS;
    const pending = !reduced && pointer.active && !held;
    if (!reduced) {
      const target = pointer.active && held ? S_REST + S_BOOST * Math.min(1, pointer.speed / BOOST_SPEED) : 0;
      spring(wx, pointer.x, 180, 0.62, dt);
      spring(wy, pointer.y, 180, 0.62, dt);
      spring(ws, target, 70, 0.45, dt);
      // Shift: a slight lean toward the pointer, plus a tug along its motion.
      const lean = pointer.active ? 0.012 : 0;
      const tugX = Math.max(-10, Math.min(10, pointer.vx * 0.008));
      const tugY = Math.max(-10, Math.min(10, pointer.vy * 0.008));
      spring(sx, (pointer.x - vw / 2) * lean + tugX, 90, 0.5, dt);
      spring(sy, (pointer.y - vh / 2) * lean + tugY, 90, 0.5, dt);
      if (ws.x < 0) ws.x = 0;
      moving =
        ripples.length > 0 ||
        Math.abs(ws.v) > 1e-3 ||
        Math.abs(ws.x - target) > 1e-3 ||
        (ws.x > 0.002 &&
          (Math.hypot(wx.v, wy.v) > 0.5 || Math.hypot(wx.x - pointer.x, wy.x - pointer.y) > 0.5)) ||
        Math.hypot(sx.v, sy.v) > 0.3 ||
        pointer.speed > 4;
    }
    debug.well = { x: wx.x, y: wy.x, s: ws.x };

    if (moving || dirty) {
      // LOW tier: draw at 30 Hz (the physics still runs every frame).
      skip = tier === 'low' ? !skip : false;
      if (!skip || dirty) {
        draw(now);
        dirty = false;
      }
    }
    if (!moving && !dirty && !pending) sleep();
  }

  function wake() {
    dirty = true;
    if (running || document.hidden) return;
    running = true;
    debug.running = true;
    last = 0;
    ticker.add(tick);
  }
  function sleep() {
    if (!running) return;
    running = false;
    debug.running = false;
    ticker.remove(tick);
  }

  /* ---------------------------------------------------------------- inputs */

  const onMove = (e: PointerEvent) => {
    if (reduced) return;
    if (e.pointerType !== 'mouse' && e.buttons === 0) return;
    const now = performance.now();
    const dt = Math.max(1, now - (pointer.t || now - 16)) / 1000;
    const vx = (e.clientX - pointer.x) / dt;
    const vy = (e.clientY - pointer.y) / dt;
    if (pointer.active && pointer.t) {
      pointer.vx = pointer.vx * 0.6 + vx * 0.4;
      pointer.vy = pointer.vy * 0.6 + vy * 0.4;
      pointer.speed = Math.hypot(pointer.vx, pointer.vy);
    } else {
      // Entering: the well starts at the pointer (no fly-in from a stale corner).
      wx.x = e.clientX;
      wy.x = e.clientY;
      wx.v = wy.v = 0;
    }
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.t = now;
    pointer.active = true;
    wake();
  };
  const onDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') return;
    onMove(e);
  };
  const onRelease = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') return;
    pointer.active = false;
    pointer.t = 0;
    wake();
  };
  const onLeave = () => {
    pointer.active = false;
    pointer.t = 0;
    wake();
  };
  const onVisibility = () => {
    if (document.hidden) sleep();
    else wake();
  };

  resize();
  const offView = subscribeGround(() => {
    viewMovedAt = performance.now();
    wake();
  });
  const offPing = onGroundPing((x, y) => {
    if (reduced) return;
    ripples.push({ x, y, t0: performance.now() });
    if (ripples.length > RIPPLE.max) ripples.shift();
    wake();
  });
  const offTier = subscribeTier(() => {
    tier = getTier();
    resize();
  });
  const themeObserver = new MutationObserver(() => {
    palette = readPalette();
    wake();
  });
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  window.addEventListener('resize', resize);
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerdown', onDown, { passive: true });
  window.addEventListener('pointerup', onRelease, { passive: true });
  window.addEventListener('pointercancel', onRelease, { passive: true });
  document.documentElement.addEventListener('pointerleave', onLeave);
  document.addEventListener('visibilitychange', onVisibility);

  return () => {
    sleep();
    offView();
    offPing();
    offTier();
    themeObserver.disconnect();
    window.removeEventListener('resize', resize);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointerup', onRelease);
    window.removeEventListener('pointercancel', onRelease);
    document.documentElement.removeEventListener('pointerleave', onLeave);
    document.removeEventListener('visibilitychange', onVisibility);
  };
}
