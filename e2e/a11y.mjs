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
// Keyboard and comfort (plan part 7.4), on PC.
{
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  await page.goto(`${base}?calm`);
  await page.waitForTimeout(500);
  // Tab from the top reaches the main buttons, and each shows a visible focus ring.
  const seen = new Set();
  let ringless = [];
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press('Tab');
    const f = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const cs = getComputedStyle(el);
      return { id: el.id, ring: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0 };
    });
    if (!f) continue;
    if (f.id) seen.add(f.id);
    if (!f.ring && f.id) ringless.push(f.id);
  }
  check(['hunt-btn', 'range-btn'].every((id) => seen.has(id)), `Tab reaches the main buttons (${['hunt-btn', 'range-btn'].filter((id) => seen.has(id)).join(', ')})`);
  ringless = [...new Set(ringless)];
  check(ringless.length === 0, `every focused control shows a focus ring${ringless.length ? ` (none on: ${ringless.slice(0, 6).join(', ')})` : ''}`);
  // The Comfortable preset sets the sliders and the steady view, and survives a reload.
  await page.evaluate(() => (document.getElementById('comfort').open = true));
  await page.selectOption('#comfort-preset', 'comfortable');
  const c = await page.evaluate(() => ({ sway: document.getElementById('comfort-sway').value, hold: document.getElementById('comfort-hold').value, steady: document.getElementById('comfort-steady').checked }));
  check(c.sway === '50' && c.hold === '6' && c.steady, `the Comfortable preset: sway 50%, hold 6 s, steady view (${JSON.stringify(c)})`);
  await page.reload();
  await page.waitForTimeout(500);
  const kept = await page.evaluate(() => document.getElementById('comfort-preset').value);
  check(kept === 'comfortable', `the preset is kept after a reload (${kept})`);
  // The steady view: behind the scope the picture holds still while the reticle sways.
  await page.click('#hunt-btn');
  await page.waitForFunction(() => window.__ridgewatchHunt != null && window.__ridgewatchField?.herd, null, { timeout: 30000 }).catch(() => {});
  await page.evaluate(() => window.__ridgewatchDebug.setScope(true, 8));
  const views = [];
  const marks = [];
  for (let i = 0; i < 8; i++) {
    await page.waitForTimeout(250);
    views.push(await page.evaluate(() => window.__ridgewatchDebug.view()));
    marks.push(await page.evaluate(() => document.getElementById('reticle').style.transform));
  }
  const still = views.every((v) => Math.abs(v.yaw - views[0].yaw) < 1e-9 && Math.abs(v.pitch - views[0].pitch) < 1e-9);
  check(views[0]?.steady && still, 'steady view: the picture holds still behind the scope');
  check(new Set(marks).size > 1, `steady view: the reticle sways instead (${new Set(marks).size} positions)`);
  await page.close();
}

await browser.close();
server?.kill();
console.log(failures ? `${failures} check(s) failed` : 'all checks passed');
process.exit(failures ? 1 : 0);
