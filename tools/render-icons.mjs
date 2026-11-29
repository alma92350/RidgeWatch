// Renders public/icon.svg to the PNG icons the manifest needs. Run after changing the SVG:
//   node tools/render-icons.mjs        (Playwright and Chromium come with the cloud container)
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const svg = readFileSync('public/icon.svg', 'utf8');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const jobs = [
  ['icon-192.png', 192, 0],
  ['icon-512.png', 512, 0],
  ['apple-touch-icon.png', 180, 0],
  ['icon-maskable-512.png', 512, 0.2], // maskable icons keep the art inside the central safe zone
];
for (const [file, size, pad] of jobs) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  const inner = Math.round(size * (1 - pad * 2));
  const off = Math.round(size * pad);
  await page.setContent(`<body style="margin:0;background:#101a14"><div style="position:absolute;left:${off}px;top:${off}px;width:${inner}px;height:${inner}px">${svg.replace('<svg ', '<svg width="100%" height="100%" ')}</div></body>`);
  await page.screenshot({ path: `public/${file}` });
  await page.close();
}
await browser.close();
console.log('icons rendered');
