// Text contrast for both themes (STORY.md "Text stays readable everywhere"; WCAG AA 4.5:1).
// Reads the tokens from src/styles/theme.css: the dark values (@theme) and the light overrides
// ([data-theme='light']), then checks every text token on both section tones, plus the text on the
// accent-filled buttons.
// Usage: node scripts/contrast.mjs
import { readFile } from 'node:fs/promises';

const css = await readFile(new URL('../src/styles/theme.css', import.meta.url), 'utf8');
const block = (start) => {
  const i = css.indexOf(start);
  return css.slice(i, css.indexOf('\n}', i));
};
const parse = (text) =>
  Object.fromEntries(
    [...text.matchAll(/--color-([a-z0-9-]+):\s*(#[0-9a-f]{6})\b/gi)].map((m) => [m[1], m[2]]),
  );
const dark = parse(block('@theme static'));
const light = { ...dark, ...parse(block(":root[data-theme='light']")) };

const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const f = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

const TEXT = ['fg', 'fg-2', 'fg-3', 'neon', 'neon-soft', 'warm', 'warm-soft', 'good', 'bad'];
const FILLED = [
  ['on-neon', 'neon'],
  ['on-neon', 'warm'],
];
let fails = 0;
for (const [name, t] of [
  ['dark', dark],
  ['light', light],
]) {
  const rows = [];
  for (const tok of TEXT)
    for (const bg of ['base-0', 'base-1']) rows.push([`${tok} on ${bg}`, ratio(t[tok], t[bg])]);
  for (const [fg, bg] of FILLED) rows.push([`${fg} on ${bg}`, ratio(t[fg], t[bg])]);
  for (const [label, r] of rows) {
    const ok = r >= 4.5;
    if (!ok) fails++;
    console.log(ok ? 'PASS' : 'FAIL', name.padEnd(5), label.padEnd(22), r.toFixed(2));
  }
}
console.log(fails ? `${fails} below 4.5:1` : 'all text tokens >= 4.5:1 in both themes');
process.exitCode = fails ? 1 : 0;
