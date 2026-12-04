// Accessibility audit (plan part 6.6; RW-23): axe-core on the menu and in the valley, on PC and on a phone.
// Usage: npm run build && node e2e/a11y.mjs [baseUrl]   (needs Playwright: npm i --no-save playwright)
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const axe = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
let server;
let base = process.argv[2];
if (!base) {
  server = spawn('npx', ['vite', 'preview', '--port', '4334', '--strictPort'], { stdio: 'ignore' });
  base = 'http://localhost:4334/';
  await new Promise((r) => setTimeout(r, 2500));
}
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failures = 0;
const check = (ok, msg) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`);
  if (!ok) failures++;
};
const audit = async (page, label) => {
  await page.addScriptTag({ content: axe });
  const r = await page.evaluate(async () => {
    const res = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }, resultTypes: ['violations'] });
    return res.violations.map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, at: v.nodes.slice(0, 3).map((n) => n.target.join(' ')) }));
  });
  const serious = r.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  for (const v of r) console.log(`     ${v.impact} ${v.id} ×${v.n}: ${v.at.join(' | ')}`);
  check(serious.length === 0, `${label}: no serious or critical accessibility violations (${r.length} in all)`);
};
for (const [name, ctx] of [['desktop', { viewport: { width: 1280, height: 800 } }], ['phone', devices['Pixel 7']]]) {
  const page = await (await browser.newContext(ctx)).newPage();
  await page.goto(`${base}?calm`);
  await page.waitForTimeout(800);
  await audit(page, `${name} menu`);
  await page.click('#hunt-btn');
  await page.waitForFunction(() => window.__ridgewatchHunt != null && window.__ridgewatchField?.herd, null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(500);
  await audit(page, `${name} hunt`);
  await page.close();
}
await browser.close();
server?.kill();
console.log(failures ? `${failures} check(s) failed` : 'all checks passed');
process.exit(failures ? 1 : 0);
