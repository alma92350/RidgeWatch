// Trailer clips (plan part 7.5): records short scenes of the built game as 1280×720 WebM files in e2e/trailer/,
// for editing into a trailer. Not a test, and not run in CI. Real GPUs look better: pass CHROME_PATH to a
// desktop Chrome and drop the software-GL flags with HEADED=1 on a machine with a screen.
// Usage: npm run build && node e2e/trailer.mjs [baseUrl]   (needs Playwright: npm i --no-save playwright)
// The scenes follow the content rules: glassing, the scope, steel on the range; no animal is shot on camera.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, renameSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const OUT = 'e2e/trailer';
mkdirSync(OUT, { recursive: true });
let server;
let base = process.argv[2];
if (!base) {
  server = spawn('npx', ['vite', 'preview', '--port', '4339', '--strictPort'], { stdio: 'ignore' });
  base = 'http://localhost:4339/';
  await new Promise((r) => setTimeout(r, 2500));
}
const headed = process.env.HEADED === '1';
const browser = await chromium.launch({ headless: !headed, executablePath: process.env.CHROME_PATH, args: headed ? [] : ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const size = { width: 1280, height: 720 };

/** One scene: a fresh page recording to `${name}.webm`. */
async function scene(name, run) {
  const ctx = await browser.newContext({ viewport: size, recordVideo: { dir: OUT, size } });
  const page = await ctx.newPage();
  await page.goto(`${base}?calm`);
  await page.waitForSelector('h1', { state: 'visible' });
  try {
    await run(page);
  } catch (e) {
    console.log(`${name}: ${e.message.split('\n')[0]}`);
  }
  const video = page.video();
  await ctx.close();
  const path = await video?.path();
  if (path) {
    renameSync(path, `${OUT}/${name}.webm`);
    console.log(`wrote ${OUT}/${name}.webm`);
  }
}

const huntReady = (page) => page.waitForFunction(() => window.__ridgewatchHunt != null && window.__ridgewatchField?.herd, null, { timeout: 60000 });
/** A slow pan: turns the view by `deg` over `ms`. */
async function pan(page, deg, ms) {
  const steps = Math.max(1, Math.round(ms / 50));
  for (let i = 0; i < steps; i++) {
    await page.mouse.move(640 + ((i + 1) * deg * 4) / steps, 360);
    await page.waitForTimeout(50);
  }
}

await scene('01-menu', async (page) => {
  await page.waitForTimeout(2500);
  await page.mouse.wheel(0, 500);
  await page.waitForTimeout(1500);
});

await scene('02-valley-at-dawn', async (page) => {
  await page.click('#hunt-btn');
  await huntReady(page);
  await page.waitForTimeout(1000);
  await page.mouse.click(640, 360);
  await pan(page, 40, 6000);
  await page.waitForTimeout(1000);
});

await scene('03-glassing', async (page) => {
  await page.click('#hunt-btn');
  await huntReady(page);
  await page.waitForTimeout(800);
  await page.keyboard.press('KeyB');
  for (let g = 0; g < 2; g++) {
    await page.evaluate((g) => window.__ridgewatchField.focus(g), g);
    await page.waitForTimeout(3000);
  }
  await page.keyboard.press('KeyB');
});

await scene('04-the-scope', async (page) => {
  await page.click('#hunt-btn');
  await huntReady(page);
  await page.evaluate(() => window.__ridgewatchDebug.setScope(true, 6));
  await page.evaluate(() => window.__ridgewatchField.focus(0));
  for (const mag of [8, 10, 12, 14]) {
    await page.evaluate((m) => window.__ridgewatchDebug.setScope(true, m), mag);
    await page.evaluate(() => window.__ridgewatchField.focus(0));
    await page.waitForTimeout(1200);
  }
  await page.waitForTimeout(2000);
});

await scene('05-steel-at-400', async (page) => {
  await page.click('#range-btn');
  await page.waitForFunction(() => window.__ridgewatchRange != null, null, { timeout: 60000 });
  await page.evaluate(() => {
    const r = window.__ridgewatchRange;
    r.setSteady(true);
    window.__ridgewatchDebug.setScope(true, 16);
    r.setDial(r.card.find((c) => c.range === 400).elevation);
    r.aim('steel-400');
  });
  await page.waitForTimeout(2500);
  await page.evaluate(() => window.__ridgewatchRange.fire());
  await page.waitForFunction(() => window.__ridgewatchRange.shots.length >= 1, null, { timeout: 15000 });
  console.log(`05: ${await page.evaluate(() => window.__ridgewatchRange.shots[0]?.words)}`);
  await page.waitForTimeout(3000);
});

await browser.close();
server?.kill();
