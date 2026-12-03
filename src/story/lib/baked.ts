import { getTier, subscribeTier } from '../../lib/quality';
import manifest from '../baked/manifest.json';
import { activeScene, onSceneWindow } from './sceneWindow';

/*
 * Pre-rendered static art (STORY.md "Performance budget": static scene artwork is pre-rendered to
 * images at build time; only moving parts stay live SVG). `npm run bake` (scripts/bake-story.mjs)
 * finds every run of consecutive sibling subtrees that never changes during the whole story and
 * renders it to a WebP per theme (2× for HIGH, 1× for MEDIUM / LOW). Here each run gets ONE <image>
 * in its place (same parent, so paint order and any moving / fading ancestor still apply).
 *
 * Safe by construction:
 *  - a run is only replaced if its markup still hashes to what was baked (art changed since the
 *    bake → it simply stays live SVG);
 *  - the live SVG stays rendered until its image has loaded and decoded, and comes back while a
 *    theme / tier switch loads the other image, so a run is never blank;
 *  - images load for the scenes around the camera only (active − 1 … active + 2).
 * `?nobake` (and the bake run itself, `?bake`) keeps everything live.
 */
interface RunSpec {
  scene: string;
  layer: string;
  path: number[];
  start: number;
  count: number;
  hash: string;
  x: number;
  y: number;
  w: number;
  h: number;
  files: Record<'dark' | 'light', string>;
}
interface Run extends RunSpec {
  image: SVGImageElement;
  originals: SVGElement[];
  url: string;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const BASE = `${import.meta.env.BASE_URL}story/baked/`;

/** FNV-1a (32-bit) of a string, hex: the same function as scripts/bake-story.mjs. */
export function fnv1a(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** The markup a run is baked from (also what the bake hashes). */
export const runMarkup = (els: Element[]) => els.map((e) => e.outerHTML).join('');

const params = () => new URLSearchParams(window.location.search);
export const bakeDisabled = () => params().has('nobake') || params().has('bake');

let runs: Run[] | null = null;
const stats = { baked: 0, stale: 0, missing: 0 };
/** Debug / checks: how many runs are baked, stale (markup changed) or missing. */
export const bakeStats = () => ({ ...stats, total: manifest.runs.length });

function resolve(spec: RunSpec): Run | null {
  let parent: Element | null = document.getElementById(spec.layer);
  for (const i of spec.path) parent = parent?.children[i] ?? null;
  if (!parent) return null;
  const originals = [...parent.children].slice(spec.start, spec.start + spec.count) as SVGElement[];
  if (originals.length !== spec.count || fnv1a(runMarkup(originals)) !== spec.hash) return null;
  const image = document.createElementNS(SVG_NS, 'image');
  image.setAttribute('x', String(spec.x));
  image.setAttribute('y', String(spec.y));
  image.setAttribute('width', String(spec.w));
  image.setAttribute('height', String(spec.h));
  image.setAttribute('preserveAspectRatio', 'none');
  image.setAttribute('data-baked', '');
  image.style.display = 'none';
  return { ...spec, image, originals, url: '' };
}

const theme = () => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
const scale = () => (getTier() === 'high' ? 2 : 1);

/** Shows the run's image once `url` is decoded (the live SVG stays up until then). */
function load(run: Run) {
  const url = `${BASE}${run.files[theme()]}@${scale()}x.webp`;
  if (run.url === url) return;
  run.url = url;
  // Back to live SVG while the new image loads (theme / tier switch).
  run.image.style.display = 'none';
  run.originals.forEach((el) => (el.style.display = ''));
  const img = new Image();
  img.src = url;
  img
    .decode()
    .then(() => {
      if (run.url !== url) return;
      run.image.setAttribute('href', url);
      run.image.style.display = '';
      run.originals.forEach((el) => (el.style.display = 'none'));
    })
    .catch(() => {
      /* missing image: the run stays live SVG */
    });
}

function loadAround(sceneIds: readonly string[]) {
  if (!runs) return;
  const a = activeScene();
  const wanted = new Set(sceneIds.filter((_, i) => i >= a - 1 && i <= a + 2));
  runs.forEach((r) => wanted.has(r.scene) && load(r));
}

/** Swaps the baked runs in (once per page; story rebuilds keep them). */
export function startBake(sceneIds: readonly string[]): void {
  if (runs || bakeDisabled()) {
    loadAround(sceneIds);
    return;
  }
  const resolved = (manifest.runs as RunSpec[]).map((spec) => [spec, resolve(spec)] as const);
  runs = [];
  for (const [spec, run] of resolved) {
    if (!run) {
      stats[document.getElementById(spec.layer) ? 'stale' : 'missing'] += 1;
      continue;
    }
    run.originals[0]?.before(run.image);
    runs.push(run);
  }
  stats.baked = runs.length;
  onSceneWindow(() => loadAround(sceneIds));
  subscribeTier(() => loadAround(sceneIds));
  new MutationObserver(() => loadAround(sceneIds)).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  loadAround(sceneIds);
}
