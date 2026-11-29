// Performance probe (RW-48): enters the greybox valley in Chromium at each quality tier and checks draw calls
// and triangles against the tier budgets in src/render/tiers.ts, with the scope off and at 20× (both backends).
// Usage: npm run build && node e2e/perf-probe.mjs [baseUrl] [secondsPerView]   (needs Playwright)
// In a headless container the GPU is emulated (SwiftShader): frame times only compare builds on the same
// machine. Draw calls and triangles are exact, so the budget check is reliable. Real fps needs real devices.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const seconds = Number(process.argv[3] ?? 3);
const BUDGETS = { low: { calls: 60, tris: 150_000 }, high: { calls: 90, tris: 350_000 }, ultra: { calls: 250, tris: 1_500_000 } };

let server;
let base = process.argv[2];
if (!base) {
  server = spawn('npx', ['vite', 'preview', '--port', '4331', '--strictPort'], { stdio: 'ignore' });
  base = 'http://localhost:4331/';
  await new Promise((r) => setTimeout(r, 2500));
}
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failures = 0;

const runs = [
  ['ultra', 'desktop', { viewport: { width: 1280, height: 720 } }],
  ['high', 'phone', { ...devices['Pixel 7'], viewport: { width: 915, height: 412 } }],
  ['low', 'phone', { ...devices['Pixel 7'], viewport: { width: 915, height: 412 } }],
];
for (const [tier, profile, opts] of runs) {
  const page = await (await browser.newContext(opts)).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(base);
  await page.selectOption('#quality', tier);
  await page.click('#valley-btn');
  await page.waitForFunction(() => window.__ridgewatchStats?.() != null, null, { timeout: 30000 });
  // The render-to-texture lens is offered on High and Ultra only; Low always narrows the field of view.
  const views = [
    ['scope off', () => window.__ridgewatchDebug.setScope(false)],
    ['20× fov', () => (window.__ridgewatchDebug.setBackend('fov'), window.__ridgewatchDebug.setScope(true, 20))],
    ...(tier === 'low' ? [] : [['20× rtt', () => (window.__ridgewatchDebug.setBackend('rtt'), window.__ridgewatchDebug.setScope(true, 20))]]),
  ];
  for (const [label, fn] of views) {
    await page.evaluate(fn);
    await page.waitForTimeout(600);
    const stats = [];
    const end = Date.now() + seconds * 1000;
    while (Date.now() < end) {
      await page.waitForTimeout(200);
      const s = await page.evaluate(() => window.__ridgewatchStats?.());
      if (s) stats.push(s);
    }
    const ms = stats.map((s) => s.frameMs).sort((a, b) => a - b);
    const calls = Math.max(...stats.map((s) => s.calls));
    const tris = Math.max(...stats.map((s) => s.triangles));
    const b = BUDGETS[tier];
    const ok = calls <= b.calls && tris <= b.tris;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${tier.padEnd(5)} ${profile.padEnd(7)} ${label.padEnd(9)} draw calls ${String(calls).padStart(3)} / ${b.calls}, triangles ${Math.round(tris / 1000)}k / ${b.tris / 1000}k, median frame ${ms[Math.floor(ms.length / 2)]?.toFixed(1)} ms (emulated), levels ${stats.at(-1)?.levels.join('/')}`);
    if (!ok) failures++;
  }
  if (errors.length) {
    console.log(`FAIL ${tier}: page errors: ${errors.join('; ')}`);
    failures++;
  }
  await page.context().close();
}
await browser.close();
server?.kill();
console.log(failures ? `\n${failures} check(s) over budget` : '\nall views within budget');
process.exit(failures ? 1 : 0);
