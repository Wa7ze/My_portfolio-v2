/**
 * Cursor ink: the moving trail and the drawings made by dragging on empty space.
 *
 * Every point is stored in PAGE coordinates (client + scroll at the moment it was added), so ink is
 * anchored to the content: draw, scroll, and the drawing moves with the page. The renderer subtracts
 * the current scroll once per frame. Each point fades on its own clock (hold, then fade), so a line
 * fades from its tail.
 */
export type InkKind = 'trail' | 'draw';

export const INK = {
  /** Moving state: faint (35% at its brightest) and short-lived. */
  trail: { hold: 250, fade: 200, width: 3, opacity: 0.35 },
  /** Drawing state: fully opaque, 1.5s. */
  draw: { hold: 1500, fade: 500, width: 5, opacity: 1 },
  /** Minimum pointer travel (px) between stored points. */
  minStep: 2,
  /** Width taper over the first / last px of a stroke. */
  taper: 14,
  /** Glow: a wide stroke under the core. */
  glowWidth: 3,
  glowAlpha: 0.18,
  /** Hard cap on live points (oldest strokes go first). */
  maxPoints: 1500,
} as const;

export interface InkPoint {
  x: number;
  y: number;
  t: number;
}

export interface Stroke {
  kind: InkKind;
  color: string;
  pts: InkPoint[];
  /** Still being added to. */
  open: boolean;
}

/** Opacity of a point of `kind` at `age` ms: 1 while held, then a linear fade to 0. */
export function inkAlpha(kind: InkKind, age: number): number {
  const { hold, fade } = INK[kind];
  if (age <= hold) return 1;
  return Math.max(0, 1 - (age - hold) / fade);
}

const life = (kind: InkKind) => INK[kind].hold + INK[kind].fade;

export class Ink {
  strokes: Stroke[] = [];
  private trail: Stroke | null = null;
  private draw: Stroke | null = null;

  /** True while any drawn stroke still has a visible segment (the moving trail stays off). */
  drawingVisible(): boolean {
    return this.strokes.some((s) => s.kind === 'draw' && s.pts.length > 1);
  }

  isDrawing(): boolean {
    return this.draw !== null;
  }

  /** Moving-state point (ignored while a drawing is visible). */
  addTrail(x: number, y: number, t: number, color: string): void {
    if (this.draw || this.drawingVisible()) return;
    if (!this.trail || this.trail.color !== color || !this.strokes.includes(this.trail)) {
      if (this.trail) this.trail.open = false;
      this.trail = { kind: 'trail', color, pts: [], open: true };
      this.strokes.push(this.trail);
    }
    this.push(this.trail, x, y, t);
  }

  /** Starts a drawing stroke (pointer pressed on empty space). */
  beginDraw(x: number, y: number, t: number, color: string): void {
    this.endDraw();
    this.draw = { kind: 'draw', color, pts: [{ x, y, t }], open: true };
    this.strokes.push(this.draw);
  }

  /** Adds to the current drawing stroke. The first real segment switches the trail off. */
  addDraw(x: number, y: number, t: number): void {
    if (!this.draw) return;
    const before = this.draw.pts.length;
    this.push(this.draw, x, y, t);
    if (before === 1 && this.draw.pts.length === 2) this.clearTrail();
  }

  endDraw(): void {
    if (this.draw) this.draw.open = false;
    this.draw = null;
  }

  endTrail(): void {
    if (this.trail) this.trail.open = false;
    this.trail = null;
  }

  clearTrail(): void {
    this.strokes = this.strokes.filter((s) => s.kind !== 'trail');
    this.trail = null;
  }

  /** Drops faded points and empty strokes. Returns whether anything is left to draw. */
  prune(now: number): boolean {
    for (const s of this.strokes) {
      const max = life(s.kind);
      let i = 0;
      while (i < s.pts.length && now - (s.pts[i]?.t ?? now) > max) i++;
      // Keep the last faded point as the segment start of the next live one.
      if (i > 1) s.pts.splice(0, i - 1);
      else if (i === 1 && s.pts.length === 1) s.pts.length = 0;
    }
    this.strokes = this.strokes.filter((s) => {
      const last = s.pts[s.pts.length - 1];
      const alive = !!last && now - last.t <= life(s.kind);
      return alive || (s.open && s.kind === 'draw');
    });
    if (this.trail && !this.strokes.includes(this.trail)) this.trail = null;
    // Cap the total number of points: trim the oldest strokes first.
    let total = this.strokes.reduce((n, s) => n + s.pts.length, 0);
    for (const s of this.strokes) {
      if (total <= INK.maxPoints) break;
      const cut = Math.min(s.pts.length - 1, total - INK.maxPoints);
      if (cut > 0) {
        s.pts.splice(0, cut);
        total -= cut;
      }
    }
    return this.strokes.length > 0;
  }

  private push(s: Stroke, x: number, y: number, t: number) {
    const last = s.pts[s.pts.length - 1];
    if (last && Math.hypot(x - last.x, y - last.y) < INK.minStep) return;
    s.pts.push({ x, y, t });
  }
}

/**
 * Renders all ink: drawings straight onto `ctx`; the moving trail first onto `layer` at full strength,
 * then composited once at `INK.trail.opacity`, so overlapping segment joints never stack above it.
 */
export function renderAllInk(
  ctx: CanvasRenderingContext2D,
  layer: CanvasRenderingContext2D,
  strokes: readonly Stroke[],
  now: number,
  sx: number,
  sy: number,
  vw: number,
  vh: number,
): void {
  const trail = strokes.filter((s) => s.kind === 'trail');
  const draw = strokes.filter((s) => s.kind === 'draw');
  if (trail.length) {
    layer.clearRect(0, 0, vw, vh);
    renderInk(layer, trail, now, sx, sy, vw, vh);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = INK.trail.opacity;
    ctx.drawImage(layer.canvas, 0, 0);
    ctx.restore();
  }
  if (draw.length) renderInk(ctx, draw, now, sx, sy, vw, vh);
}

/**
 * Renders the strokes onto a screen-fixed canvas. `sx`, `sy` = current scroll (page → screen).
 * Smooth: quadratic curves through the midpoints. Tapered ends. Glow = a wide faint pass under the
 * core. Segments with the same (quantized) alpha and width are batched into one path.
 */
export function renderInk(
  ctx: CanvasRenderingContext2D,
  strokes: readonly Stroke[],
  now: number,
  sx: number,
  sy: number,
  vw: number,
  vh: number,
): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const s of strokes) {
    const pts = s.pts;
    const n = pts.length;
    if (n < 2) continue;
    // Cull strokes entirely off screen.
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of pts) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
    const pad = INK[s.kind].width * INK.glowWidth;
    if (maxX - sx < -pad || minX - sx > vw + pad || maxY - sy < -pad || minY - sy > vh + pad) continue;

    // Cumulative length for the taper.
    const dist = new Float32Array(n);
    for (let i = 1; i < n; i++) {
      const a = pts[i - 1] as InkPoint;
      const b = pts[i] as InkPoint;
      dist[i] = (dist[i - 1] ?? 0) + Math.hypot(b.x - a.x, b.y - a.y);
    }
    const total = dist[n - 1] ?? 0;
    const base = INK[s.kind].width;

    for (const pass of ['glow', 'core'] as const) {
      ctx.strokeStyle = s.color;
      let key = '';
      let open = false;
      const flush = () => {
        if (open) ctx.stroke();
        open = false;
      };
      for (let i = 0; i < n - 1; i++) {
        const a = pts[i] as InkPoint;
        const b = pts[i + 1] as InkPoint;
        const alpha = inkAlpha(s.kind, now - b.t) * (pass === 'glow' ? INK.glowAlpha : 1);
        if (alpha <= 0.005) {
          flush();
          key = '';
          continue;
        }
        const d = ((dist[i] ?? 0) + (dist[i + 1] ?? 0)) / 2;
        const taper = Math.min(1, (d + 2) / INK.taper, (total - d + 2) / INK.taper);
        const w = base * Math.max(0.25, taper) * (pass === 'glow' ? INK.glowWidth : 1);
        const k = `${Math.round(alpha * 40)}|${Math.round(w * 2)}`;
        // Segment: from the midpoint before a, through a (control), to the midpoint of a-b.
        const prev = i > 0 ? (pts[i - 1] as InkPoint) : null;
        const m0x = prev ? (prev.x + a.x) / 2 : a.x;
        const m0y = prev ? (prev.y + a.y) / 2 : a.y;
        const last = i === n - 2;
        const m1x = last ? b.x : (a.x + b.x) / 2;
        const m1y = last ? b.y : (a.y + b.y) / 2;
        if (k !== key) {
          flush();
          key = k;
          ctx.globalAlpha = Math.round(alpha * 40) / 40;
          ctx.lineWidth = Math.round(w * 2) / 2;
          ctx.beginPath();
          ctx.moveTo(m0x - sx, m0y - sy);
          open = true;
        }
        ctx.quadraticCurveTo(a.x - sx, a.y - sy, m1x - sx, m1y - sy);
      }
      flush();
    }
  }
  ctx.globalAlpha = 1;
}

/* ------------------------------------------------------------------ empty space */

/** Anything that is not "empty space": controls, form fields, dialogs, sliders, editable text. */
export const NOT_EMPTY =
  'a, button, input, textarea, select, label, summary, dialog, [role="button"], [role="slider"], ' +
  '[role="dialog"], [contenteditable=""], [contenteditable="true"], [data-interactive]';

interface CaretDoc {
  caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
  caretRangeFromPoint?: (x: number, y: number) => Range | null;
}

/** Whether a visible (non-space) character is under the client point. */
export function overText(x: number, y: number): boolean {
  const doc = document as unknown as CaretDoc;
  let node: Node | null = null;
  let offset = 0;
  if (doc.caretPositionFromPoint) {
    const p = doc.caretPositionFromPoint(x, y);
    node = p?.offsetNode ?? null;
    offset = p?.offset ?? 0;
  } else if (doc.caretRangeFromPoint) {
    const r = doc.caretRangeFromPoint(x, y);
    node = r?.startContainer ?? null;
    offset = r?.startOffset ?? 0;
  }
  if (!node || node.nodeType !== Node.TEXT_NODE) return false;
  const text = node.textContent ?? '';
  const range = document.createRange();
  for (const o of [offset - 1, offset]) {
    if (o < 0 || o >= text.length || /\s/.test(text.charAt(o))) continue;
    range.setStart(node, o);
    range.setEnd(node, o + 1);
    for (const r of Array.from(range.getClientRects())) {
      if (x >= r.left - 1 && x <= r.right + 1 && y >= r.top - 1 && y <= r.bottom + 1) return true;
    }
  }
  return false;
}

/** Empty space = not on a control / interactive element and not on text. */
export function isEmptyAt(target: EventTarget | null, x: number, y: number): boolean {
  const el = target instanceof Element ? target : null;
  if (el?.closest(NOT_EMPTY)) return false;
  return !overText(x, y);
}
