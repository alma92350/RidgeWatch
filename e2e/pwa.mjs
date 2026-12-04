// Install and load checks (plan part 7.3): the installability criteria Chrome uses (Lighthouse no longer
// audits PWAs, so they are checked here), the time to the menu, and the whole game offline from the first
// launch: the hunt is opened for the first time with the network off.
// Usage: npm run build && node e2e/pwa.mjs [baseUrl]   (needs Playwright: npm i --no-save playwright)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let server;
let base = process.argv[2];
if (!base) {
  server = spawn('npx', ['vite', 'preview', '--port', '4337', '--strictPort'], { stdio: 'ignore' });
  base = 'http://localhost:4337/';
  await new Promise((r) => setTimeout(r, 2500));
}
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failures = 0;
const check = (ok, msg) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`);
  if (!ok) failures++;
};
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

// Time to the menu on a cold first visit (a local server: this measures the page's own work, not the network).
await page.goto(`${base}?calm`);
await page.waitForSelector('h1', { state: 'visible' });
const t = await page.evaluate(() => {
  const nav = performance.getEntriesByType('navigation')[0];
  return { dcl: Math.round(nav.domContentLoadedEventEnd), menu: Math.round(performance.now()) };
});
check(t.dcl < 2500, `the page is parsed and running in ${t.dcl} ms (budget 2500 ms)`);

// Installability: the manifest Chrome reads, its icons, the worker.
const html = await page.content();
check(/<meta name="viewport"/.test(html) && /<meta name="theme-color"/.test(html), 'viewport and theme-color meta tags');
const manifestUrl = new URL('manifest.webmanifest', base).href;
const m = await (await page.request.get(manifestUrl)).json();
check(!!m.name && !!m.short_name && m.short_name.length <= 12, `name and a short name of 12 characters or fewer ("${m.short_name}")`);
check(['fullscreen', 'standalone', 'minimal-ui'].includes(m.display), `an app display mode (${m.display})`);
check(!!m.start_url && !!m.scope && !!m.id, 'start_url, scope and id');
check(/^#[0-9a-f]{6}$/i.test(m.theme_color ?? '') && /^#[0-9a-f]{6}$/i.test(m.background_color ?? ''), 'theme and background colours');
for (const size of ['192x192', '512x512']) {
  const icon = m.icons.find((i) => i.sizes === size && i.type === 'image/png' && (i.purpose ?? 'any').includes('any'));
  const res = icon ? await page.request.get(new URL(icon.src, manifestUrl).href) : null;
  const dims = res?.ok() ? await page.evaluate(async (src) => { const im = new Image(); im.src = src; await im.decode(); return `${im.naturalWidth}x${im.naturalHeight}`; }, new URL(icon.src, manifestUrl).href) : null;
  check(dims === size, `a ${size} PNG icon that really is ${size} (${dims})`);
}
check(m.icons.some((i) => (i.purpose ?? '').includes('maskable')), 'a maskable icon');

await page.evaluate(() => navigator.serviceWorker.ready);
await page.reload();
await page.waitForSelector('h1', { state: 'visible' });
check(await page.evaluate(() => !!navigator.serviceWorker.controller), 'the service worker controls the page');
// The precache: every hashed file of the build is in a cache once the worker is installed.
const sw = await (await page.request.get(new URL('sw.js', base).href)).text();
const listed = JSON.parse(/const PRECACHE = (\[.*?\]);/.exec(sw)?.[1] ?? '[]');
check(listed.length > 10, `the worker lists the build's files (${listed.length})`);
let missing = listed;
for (let i = 0; i < 20 && missing.length; i++) {
  missing = await page.evaluate(async (urls) => {
    const out = [];
    for (const u of urls) if (!(await caches.match(new URL(u, location.href).href, { ignoreVary: true }))) out.push(u);
    return out;
  }, listed);
  if (missing.length) await page.waitForTimeout(500);
}
check(missing.length === 0, `every file is cached at install (${listed.length - missing.length} of ${listed.length}${missing.length ? `; missing ${missing.join(' ')}` : ''})`);

// Offline from the first launch: the hunt was never opened online, yet it starts with the network off.
await ctx.setOffline(true);
await page.reload();
await page.waitForSelector('h1', { state: 'visible', timeout: 10000 }).catch(() => {});
check(await page.locator('h1').isVisible(), 'the menu opens offline');
await page.click('#hunt-btn');
await page.waitForFunction(() => window.__ridgewatchHunt != null && window.__ridgewatchField?.herd, null, { timeout: 45000 }).catch(() => {});
check(await page.evaluate(() => window.__ridgewatchHunt != null), 'a first hunt starts offline (every part was cached at install)');
await ctx.setOffline(false);
check(errors.length === 0, `no page errors${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`);

// Old saves in the real page (plan part 7.5, Gate 7): a save from every version, put in storage as that version
// left it, loads, is upgraded in place, and the hunt opens with it.
{
  const { readdirSync, readFileSync } = await import('node:fs');
  const dir = new URL('../tests/fixtures/saves/', import.meta.url);
  const now = Number(/export const SAVE_VERSION = (\d+)/.exec(readFileSync(new URL('../src/core/save.ts', import.meta.url), 'utf8'))?.[1]);
  const bad = [];
  for (const f of readdirSync(dir).filter((x) => /^v\d+\.json$/.test(x))) {
    const text = readFileSync(new URL(f, dir), 'utf8');
    const c = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    await c.addInitScript((t) => {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem('ridgewatch.save', t);
        sessionStorage.setItem('seeded', '1');
      }
    }, JSON.stringify(JSON.parse(text)));
    const p = await c.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(String(e)));
    await p.goto(`${base}?calm`);
    await p.waitForSelector('h1', { state: 'visible' });
    await p.waitForTimeout(300);
    const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('ridgewatch.save') ?? 'null'));
    const backup = await p.evaluate(() => localStorage.getItem('ridgewatch.save.backup'));
    if (saved?.version !== now || saved?.profile?.name !== JSON.parse(text).profile.name || backup || errs.length) bad.push(`${f}: v${saved?.version} ${saved?.profile?.name}${backup ? ' (backed up as corrupt)' : ''}${errs.length ? ` ${errs[0]}` : ''}`);
    await c.close();
  }
  check(bad.length === 0, `a save from every version loads in the page and is upgraded to v${now}${bad.length ? `: ${bad.join('; ')}` : ''}`);
}

await browser.close();
server?.kill();
console.log(failures ? `${failures} check(s) failed` : 'all checks passed');
process.exit(failures ? 1 : 0);
