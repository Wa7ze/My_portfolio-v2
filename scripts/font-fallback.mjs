// Measures the display face (Unbounded) against its local stand-in (Arial) in Chrome and prints the
// 'Unbounded Fallback' @font-face values for src/styles/global.css. size-adjust comes from the advance
// widths of the text that really uses the face (the name at 600 against Arial Bold, the headings at 500
// against Arial); the vertical metrics are scaled to match (CSS scales overrides by size-adjust).
// With them, the name and the headings break into the same lines before and after the font swap.
// Re-run when the display face, its weights or the heading copy change.
// Usage: node scripts/font-fallback.mjs
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const FONT = 'node_modules/@fontsource-variable/unbounded/files/unbounded-latin-wght-normal.woff2';
const SAMPLES = {
  bold: { weight: 600, local: 700, text: 'Mazen Matran' },
  regular: {
    weight: 500,
    local: 400,
    text: 'About · Technical Skills · Projects · Work Experience · Get In Touch · Education · Languages',
  },
};

const data = (await readFile(FONT)).toString('base64');
const browser = await chromium.launch({ executablePath: CHROME });
const page = await browser.newPage();
const out = await page.evaluate(
  async ({ data, samples }) => {
    const face = new FontFace('Display', `url(data:font/woff2;base64,${data})`, { weight: '200 900' });
    await face.load();
    document.fonts.add(face);
    const ctx = document.createElement('canvas').getContext('2d');
    const measure = (font, text) => {
      ctx.font = font;
      return ctx.measureText(text);
    };
    const res = {};
    for (const [k, s] of Object.entries(samples)) {
      const u = measure(`${s.weight} 100px Display`, s.text);
      const a = measure(`${s.local} 100px Arial`, s.text);
      res[k] = {
        size: u.width / a.width,
        ascent: u.fontBoundingBoxAscent / 100,
        descent: u.fontBoundingBoxDescent / 100,
      };
    }
    return res;
  },
  { data, samples: SAMPLES },
);
await browser.close();

const pct = (v) => `${(v * 100).toFixed(1)}%`;
for (const [k, r] of Object.entries(out)) {
  console.log(
    `${k.padEnd(8)} size-adjust: ${pct(r.size)}; ascent-override: ${pct(r.ascent / r.size)}; ` +
      `descent-override: ${pct(r.descent / r.size)}; line-gap-override: 0%;`,
  );
}
