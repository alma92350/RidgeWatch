// End-to-end smoke test: drives the built game in Chromium on a desktop and a phone profile.
// Checks the install path (manifest, icons, service worker), offline start, save export/import and the update banner.
// Usage: npm run build && node e2e/smoke.mjs [baseUrl] [screenshotDir]   (needs Playwright: npm i --no-save playwright)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const outDir = process.argv[3] ?? 'e2e/screenshots';
// The current save version, read from the source so a save bump does not break this test.
const SAVE_VERSION = Number(/export const SAVE_VERSION = (\d+)/.exec(readFileSync(new URL('../src/core/save.ts', import.meta.url), 'utf8'))?.[1]);
mkdirSync(outDir, { recursive: true });

let server;
let base = process.argv[2];
const local = !base;
if (local) {
  server = spawn('npx', ['vite', 'preview', '--port', '4330', '--strictPort'], { stdio: 'ignore' });
  base = 'http://localhost:4330/';
  await new Promise((r) => setTimeout(r, 2500));
}

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failures = 0;
const check = (ok, msg) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`);
  if (!ok) failures++;
};

/**
 * Phone layout (0.17.0): visible touch buttons never overlap each other, the contract bar or the HUD panels,
 * and together they cover a small share of the screen.
 */
async function layoutCheck(page, name, where) {
  const r = await page.evaluate(() => {
    const vis = (el) => { const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0 && getComputedStyle(el).visibility !== 'hidden' ? b : null; };
    const buttons = [...document.querySelectorAll('#touch-ui button')].map((el) => ({ id: el.id, b: vis(el) })).filter((x) => x.b);
    const others = [...document.querySelectorAll('#range-hud > *, #contract-bar, #valley-top > *')].map((el) => ({ id: el.id || el.className, b: vis(el) })).filter((x) => x.b);
    const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    const overlaps = [];
    buttons.forEach((x, i) => {
      buttons.slice(i + 1).forEach((y) => hit(x.b, y.b) && overlaps.push(`${x.id}/${y.id}`));
      others.forEach((y) => hit(x.b, y.b) && overlaps.push(`${x.id}/${y.id}`));
    });
    const area = buttons.reduce((t, x) => t + x.b.width * x.b.height, 0) / (innerWidth * innerHeight);
    return { overlaps, area, n: buttons.length, ids: buttons.map((x) => x.id) };
  });
  check(r.overlaps.length === 0, `${name}: ${where}: no control overlaps another (${r.overlaps.join(', ') || 'none'})`);
  check(r.area < 0.14, `${name}: ${where}: ${r.n} touch buttons cover ${(r.area * 100).toFixed(1)}% of the screen (< 14%): ${r.ids.join(' ')}`);
  return r;
}

for (const [name, ctxOpts] of [
  ['desktop', { viewport: { width: 1280, height: 720 } }],
  ['phone', { ...devices['Pixel 7'], viewport: { width: 915, height: 412 } }],
]) {
  const ctx = await browser.newContext({ ...ctxOpts, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('dialog', (d) => d.accept());
  await page.goto(base);
  check((await page.title()) === 'Ridgewatch', `${name}: title`);
  check(await page.locator('h1').isVisible(), `${name}: menu shows the title`);
  check(/^v\d+\.\d+\.\d+$/.test((await page.locator('#version').textContent()) ?? ''), `${name}: version shown`);
  // Open beta (plan part 7.1): a label, feedback links to the issue forms, and a stats file to attach.
  const fb = await page.evaluate(() => ({ badge: document.querySelector('footer .badge')?.textContent, href: document.getElementById('feedback').href }));
  check(fb.badge === 'Beta' && /github\.com\/[^/]+\/[^/]+\/issues\/new\?template=playtest\.yml.*version=\d/.test(fb.href ?? ''), `${name}: the menu says Beta and links to the playtest form (${fb.href})`);
  const [statsDl] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }).catch(() => null), page.click('#beta-stats')]);
  check(!!statsDl && /^ridgewatch-stats-\d+\.\d+\.\d+\.json$/.test(statsDl.suggestedFilename()), `${name}: "Download my stats" gives a stats file`);
  check(((await page.locator('#install-note').textContent()) ?? '').includes('Chrome'), `${name}: install hint for PC`);
  await page.screenshot({ path: `${outDir}/${name}-menu.png` });

  // Manifest and icons: what Chrome needs to offer "Install app".
  const manifest = await page.evaluate(async () => (await fetch('./manifest.webmanifest')).json());
  check(manifest.display_override?.includes('standalone') && manifest.start_url === './', `${name}: manifest is installable (display, start_url)`);
  let iconsOk = true;
  for (const ic of manifest.icons) {
    const res = await page.request.get(new URL(ic.src, base).toString());
    if (!res.ok()) iconsOk = false;
  }
  check(iconsOk, `${name}: every manifest icon loads`);

  // Service worker: registered and controlling, so the game runs offline.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  check(await page.evaluate(() => !!navigator.serviceWorker.controller), `${name}: service worker controls the page`);
  await ctx.setOffline(true);
  await page.reload();
  check(await page.locator('h1').isVisible(), `${name}: opens offline`);
  await ctx.setOffline(false);

  // Save: counted a session, export gives a tagged file, import replaces after confirmation.
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('ridgewatch.save')));
  check(saved.version === SAVE_VERSION && saved.stats.sessions >= 1, `${name}: save written (v${SAVE_VERSION}, sessions counted)`);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#export')]);
  const path = `${outDir}/${name}-export.json`;
  await dl.saveAs(path);
  const exported = JSON.parse(readFileSync(path, 'utf8'));
  check(exported.tag === 'ridgewatch-save' && exported.save.version === SAVE_VERSION, `${name}: export is a tagged v${SAVE_VERSION} save`);
  exported.save.profile.name = 'Importer';
  writeFileSync(path, JSON.stringify(exported));
  await page.setInputFiles('#import-file', path);
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem('ridgewatch.save')));
  check(after.profile.name === 'Importer', `${name}: import replaces the save`);

  // Greybox valley (spike A): enters, renders, the scope shows its reticle, and Menu comes back.
  await page.click('#valley-btn');
  await page.waitForFunction(() => window.__ridgewatchStats?.() != null, null, { timeout: 30000 }).catch(() => {});
  const vs = await page.evaluate(() => window.__ridgewatchStats?.());
  check(!!vs && vs.calls > 0 && vs.triangles > 0, `${name}: valley renders (${vs?.calls} draw calls, ${Math.round((vs?.triangles ?? 0) / 1000)}k triangles)`);
  // The herd (parts 2.2–2.3) lives in Pine Ridge.
  await page.waitForFunction(() => window.__ridgewatchField?.herd?.animals?.length > 0, null, { timeout: 15000 }).catch(() => {});
  check((await page.evaluate(() => window.__ridgewatchField?.herd?.animals?.length ?? 0)) >= 10, `${name}: Pine Ridge has a herd`);
  // The scope key toggles by default (players with a touchpad and no mouse): press once, it stays up.
  if (name === 'desktop') await page.keyboard.press('KeyZ');
  else await page.tap('#t-scope');
  await page.waitForTimeout(400);
  check(await page.locator('#reticle').isVisible(), `${name}: scope shows the reticle${name === 'desktop' ? ' and stays up after the key is released' : ''}`);
  check((await page.evaluate(() => window.__ridgewatchStats?.().scoped)) === true, `${name}: scope is on in the renderer`);
  await page.screenshot({ path: `${outDir}/${name}-scope.png` });
  if (name === 'desktop') await page.keyboard.press('KeyZ');
  else await page.tap('#t-scope');
  await page.waitForTimeout(200);
  check(await page.locator('#reticle').isHidden(), `${name}: pressing the scope key again lowers the scope`);
  await page.click('#back');
  check(await page.locator('h1').isVisible(), `${name}: Menu returns from the valley`);

  // Controls (part 1.6): rebinding a key in the menu saves it; Reset clears it.
  if (name === 'desktop') {
    await page.click('#controls summary');
    await page.click('#controls-table [data-action="stance"]');
    await page.keyboard.press('KeyV');
    check(await page.evaluate(() => JSON.parse(localStorage.getItem('ridgewatch.save')).settings.keys.stance === 'KeyV'), `${name}: a key can be remapped`);
    await page.click('#keys-reset');
  }

  // The range (part 1.1): zero on paper, then dial the card and ring the 400 m plate (still air: ?calm).
  await page.goto(`${base}?calm`);
  await page.click('#range-btn');
  await page.waitForFunction(() => window.__ridgewatchRange != null, null, { timeout: 30000 }).catch(() => {});
  check(await page.locator('#range-hud').isVisible(), `${name}: range shows its HUD`);
  await page.evaluate(() => window.__ridgewatchRange.setSteady(true));
  await page.waitForTimeout(200);
  await page.evaluate(() => { window.__ridgewatchDebug.setScope(true, 16); window.__ridgewatchRange.aim('paper-100'); window.__ridgewatchRange.fire(); });
  await page.waitForFunction(() => window.__ridgewatchRange.shots.length >= 1, null, { timeout: 15000 }).catch(() => {});
  const paper = await page.evaluate(() => window.__ridgewatchRange.shots[0]?.words ?? '');
  check(paper.includes('paper'), `${name}: a shot at 100 m holes the paper (${paper})`);
  await page.evaluate(() => {
    const r = window.__ridgewatchRange;
    r.setDial(r.card.find((c) => c.range === 400).elevation);
    r.aim('steel-400');
    r.fire();
  });
  await page.waitForFunction(() => window.__ridgewatchRange.shots.length >= 2, null, { timeout: 15000 }).catch(() => {});
  const steel = await page.evaluate(() => window.__ridgewatchRange.shots[0]?.words ?? '');
  check(steel.includes('400 m: ding'), `${name}: dialling the card rings the 400 m plate (${steel})`);
  check((await page.locator('#range-log li').count()) >= 2, `${name}: shot log lists the shots`);
  // Assist tiers (part 1.6): phones start on Guided (aim-point dot), PCs on Standard (no dot).
  await page.waitForTimeout(300);
  check((await page.locator('#aimdot').isVisible()) === (name === 'phone'), `${name}: Guided aim point ${name === 'phone' ? 'shows on the phone' : 'hidden on Standard'}`);
  // The data book (part 1.5): the 400 m hit wrote a line; N (or BOOK) shows it; it is saved.
  check(await page.evaluate(() => !!window.__ridgewatchRange.book.heron?.rows['400']), `${name}: the hit wrote a data-book line`);
  if (name === 'desktop') await page.keyboard.press('KeyN');
  else {
    // Phones: the less used actions live in the tray behind "⋯"; the screen stays clear (0.17.0).
    check(await page.locator('#t-book').isHidden(), `${name}: BOOK is in the tray, not on screen`);
    await layoutCheck(page, name, 'range');
    await page.tap('#t-more');
    await page.tap('#t-book');
  }
  check(await page.locator('#range-book-wrap').isVisible(), `${name}: the data book opens`);
  check(await page.evaluate(() => !!JSON.parse(localStorage.getItem('ridgewatch.save')).dataBook.heron?.rows['400']), `${name}: the data book is saved`);
  // The trigger (part 1.4): a held squeeze then release fires; a stab is logged as a jerk.
  const n0 = await page.evaluate(() => window.__ridgewatchRange.shots.length);
  await page.evaluate(() => { window.__ridgewatchRange.aim('paper-100'); window.__ridgewatchRange.trigger(true); });
  await page.waitForTimeout(900);
  await page.evaluate(() => window.__ridgewatchRange.trigger(false));
  await page.waitForFunction((n) => window.__ridgewatchRange.shots.length > n, n0, { timeout: 15000 }).catch(() => {});
  check((await page.evaluate(() => window.__ridgewatchRange.shots[0]?.jerk)) === 0, `${name}: a held squeeze breaks clean`);
  await page.evaluate(() => { window.__ridgewatchRange.trigger(true); window.__ridgewatchRange.trigger(false); });
  await page.waitForFunction((n) => window.__ridgewatchRange.shots.length > n + 1, n0, { timeout: 15000 }).catch(() => {});
  check((await page.evaluate(() => window.__ridgewatchRange.shots[0]?.jerk ?? 0)) > 0, `${name}: a stab on the trigger is a jerk`);

  // The body (part 1.3): changing position changes the eye height, and the sway moves the view.
  await page.evaluate(() => window.__ridgewatchRange.setSteady(false));
  const stanceBefore = await page.evaluate(() => window.__ridgewatchRange.body.stance);
  if (name === 'desktop') await page.keyboard.press('KeyC');
  else {
    if (await page.locator('#t-pos').isHidden()) await page.tap('#t-more');
    await page.tap('#t-pos');
  }
  const stanceAfter = await page.evaluate(() => window.__ridgewatchRange.body.stance);
  check(stanceBefore !== stanceAfter, `${name}: C / POS changes stance (${stanceBefore} → ${stanceAfter})`);
  check(/pulse \d+/.test((await page.locator('#range-body').textContent()) ?? ''), `${name}: body line shows stance and pulse`);
  await page.screenshot({ path: `${outDir}/${name}-range.png` });
  await page.click('#back');
  check(await page.locator('h1').isVisible(), `${name}: Menu returns from the range`);

  // Academy (part 1.7): four lessons; a lesson opens on the range at its first step, and a scripted
  // player completes lesson 3 (squeeze, don't stab).
  check((await page.locator('#academy-list [data-lesson]').count()) === 4, `${name}: Academy lists four lessons`);
  await page.click('#academy-list [data-lesson="trigger"]');
  await page.waitForFunction(() => window.__ridgewatchRange != null, null, { timeout: 30000 }).catch(() => {});
  check(((await page.locator('#lesson-step').textContent()) ?? '').startsWith('1/3'), `${name}: a lesson shows its first step`);
  await page.evaluate(() => { window.__ridgewatchRange.setSteady(true); window.__ridgewatchDebug.setScope(true, 16); });
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => { window.__ridgewatchRange.aim('paper-100'); window.__ridgewatchRange.trigger(true); });
    // Hold long enough in game time (frames are slow in this emulated browser; each counts at most 0.1 s).
    await page.waitForTimeout(900);
    await page.evaluate(() => window.__ridgewatchRange.trigger(false));
    await page.waitForTimeout(400);
  }
  await page.waitForFunction(() => window.__ridgewatchRange.lessonStep >= 1, null, { timeout: 15000 }).catch(() => {});
  check((await page.evaluate(() => window.__ridgewatchRange.lessonStep)) >= 1, `${name}: three clean breaks complete the first step`);
  await page.click('#back');
  check(await page.locator('h1').isVisible(), `${name}: Menu returns from the lesson`);

  // The hunt (parts 2.4–2.5): a clean shot on a deer, it goes down, inspect the strike site, recover it.
  await page.goto(`${base}?calm`);
  await page.click('#hunt-btn');
  await page.waitForFunction(() => window.__ridgewatchHunt != null && window.__ridgewatchField?.herd, null, { timeout: 30000 }).catch(() => {});
  // Finding animals (owner report): groups start in view; glassing one with the binoculars spots it.
  const spot = await page.evaluate(() => {
    const F = window.__ridgewatchField;
    const H = window.__ridgewatchHunt;
    const before = H.spotted.length;
    window.__ridgewatchDebug.setScope(true, 7);
    for (const g of F.herd.groups) {
      const a = F.herd.animals[g.members[0]];
      window.__ridgewatchDebug.aimAt(a.x, F.ground(a.x, a.z) + 0.9, a.z);
      H.frame(0.3);
      if (H.spotted.length > before) break;
    }
    window.__ridgewatchDebug.setScope(false);
    return { spotted: H.spotted.length, log: document.getElementById('range-log').textContent };
  });
  check(spot.spotted > 0 && /Spotted:/.test(spot.log), `${name}: glassing a group spots it and says where (${spot.log.slice(0, 90)})`);
  // Stand 120 m off a deer's side and fire a clean break at its chest; try deer in turn until the ground between allows it.
  await page.evaluate(() => {
    window.__ridgewatchHunt.setSteady(true);
    const h = window.__ridgewatchField.herd;
    for (const d of h.animals.filter((a) => a.species === 'deer' && a.age !== 'young')) {
      window.__ridgewatchDebug.moveTo(d.x - Math.sin(d.heading) * 120, d.z + Math.cos(d.heading) * 120);
      if (window.__ridgewatchHunt.fireAt(d.id, true)?.zone === 'vitals') return;
    }
  });
  check((await page.evaluate(() => window.__ridgewatchHunt.follow?.zone)) === 'vitals', `${name}: a shot through the chest is a vitals hit`);
  // Captions for sounds (plan part 6.6): the strike is heard, and written, a moment later.
  await page.waitForFunction(() => /dull thump/.test(document.getElementById('captions').textContent), null, { timeout: 5000 }).catch(() => {});
  check(await page.evaluate(() => /dull thump/.test(document.getElementById('captions').textContent)), `${name}: the strike shows as a caption`);
  if (name === 'phone') {
    await page.waitForTimeout(300);
    const lay = await layoutCheck(page, name, 'hunt after a shot');
    check(!lay.ids.includes('t-book') && !lay.ids.includes('t-foc-in'), `${name}: the hunt shows no range-only buttons`);
  }
  await page.waitForFunction(() => window.__ridgewatchHunt.follow?.phase === 'down', null, { timeout: 60000 }).catch(() => {});
  check((await page.evaluate(() => window.__ridgewatchHunt.follow?.phase)) === 'down', `${name}: the deer goes down after a short run`);
  await page.evaluate(() => { const f = window.__ridgewatchHunt.follow; window.__ridgewatchDebug.moveTo(f.site.x + 2, f.site.z); });
  await page.waitForTimeout(500);
  if (name === 'phone') {
    await page.waitForFunction(() => { const b = document.getElementById('t-act'); return b && !b.hidden && b.textContent === 'Inspect'; }, null, { timeout: 15000 }).catch(() => {});
    const ok = (await page.locator('#t-act').textContent()) === 'Inspect' && (await page.locator('#t-act').isVisible());
    check(ok, `${name}: at the strike site the context button says Inspect`);
    if (ok) await page.tap('#t-act');
    else await page.evaluate(() => window.__ridgewatchHunt.inspect());
  } else await page.evaluate(() => window.__ridgewatchHunt.inspect());
  check(await page.evaluate(() => window.__ridgewatchHunt.follow?.inspected === true), `${name}: the strike site can be inspected`);
  await page.evaluate(() => { const f = window.__ridgewatchHunt.follow; window.__ridgewatchDebug.moveTo(f.pos.x + 5, f.pos.z); });
  await page.waitForTimeout(300);
  await page.evaluate(() => window.__ridgewatchHunt.inspect());
  check((await page.evaluate(() => window.__ridgewatchHunt.follow?.phase)) === 'recovered', `${name}: the deer is recovered and tagged`);
  // The shot replay after recovery (part 2.8, RW-45): flight in two views, holds and grades; no animal shown.
  await page.evaluate(() => window.__ridgewatchHunt.replay(true));
  check(await page.locator('#replay').isVisible(), `${name}: the shot replay opens after the recovery`);
  check((await page.locator('#replay svg.replay-plot').count()) === 2 && (await page.locator('#replay .replay-table tr').count()) === 7, `${name}: the replay shows the side and top traces, the holds and the grades`);
  await page.screenshot({ path: `${outDir}/${name}-replay.png` });
  await page.click('#replay-close');
  check(await page.locator('#replay').isHidden(), `${name}: the replay closes`);
  await page.click('#back');

  // The field course (owner request): cardboard targets in the valley, no animals; hits scored on the board.
  await page.goto(`${base}?calm`);
  await page.click('#course-btn');
  await page.waitForFunction(() => window.__ridgewatchCourse != null && window.__ridgewatchHunt != null, null, { timeout: 30000 }).catch(() => {});
  const course = await page.evaluate(() => ({ n: window.__ridgewatchCourse.targets.length, animals: window.__ridgewatchField.herd.animals.length }));
  check(course.n === 6 && course.animals === 0, `${name}: the field course sets out 6 cardboard targets and no animals (${course.n}, ${course.animals})`);
  const card = await page.evaluate(() => {
    const C = window.__ridgewatchCourse;
    const H = window.__ridgewatchHunt;
    H.setSteady(true);
    const t = C.targets[1];
    const ax = Math.cos(t.heading), az = Math.sin(t.heading);
    const nx = -az, nz = ax;
    const vit = t.kind === 'deer' ? { u: 0.38, v: 1.05 } : { u: 0.3, v: 0.58 };
    window.__ridgewatchDebug.setScope(true, 12);
    // Stand off its side where the ground between is clear, as a shooter would.
    for (const side of [1, -1]) {
      for (const d of [60, 40, 25, 90]) {
        if (t.hits.length) break;
        window.__ridgewatchDebug.moveTo(t.x + nx * d * side, t.z + nz * d * side);
        H.fireAtPoint(t.x + ax * vit.u, C.ground(t.x, t.z) + vit.v, t.z + az * vit.u);
      }
    }
    return { hits: t.hits.map((h) => h.zone), log: document.getElementById('range-log').textContent };
  });
  await page.screenshot({ path: `${outDir}/${name}-course.png` });
  check(card.hits[0] === 'vitals' && /vitals ring/.test(card.log), `${name}: a shot at the vitals ring is scored on the cardboard (${card.hits}; ${card.log.slice(0, 80)})`);
  await page.evaluate(() => window.__ridgewatchDebug.setScope(false));
  // Regression (owner report): walking with the arrow keys must not turn the dial; with the scope up they dial.
  if (name === 'desktop') {
    await page.evaluate(() => window.__ridgewatchDebug.setScope(false));
    for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowUp');
    const walked = await page.locator('#range-dial').textContent();
    await page.evaluate(() => window.__ridgewatchDebug.setScope(true));
    await page.keyboard.press('ArrowUp');
    const dialled = await page.locator('#range-dial').textContent();
    await page.keyboard.press('Backspace');
    const zeroed = await page.locator('#range-dial').textContent();
    await page.evaluate(() => window.__ridgewatchDebug.setScope(false));
    check(/Dial 0\.0 up/.test(walked) && /Dial 0\.1 up/.test(dialled) && /Dial 0\.0 up/.test(zeroed), `${name}: arrow keys walk with the scope down and dial only with it up (${walked} → ${dialled} → ${zeroed})`);
  }
  // Regression (owner report): after the binoculars, the scope key must bring the rifle back; shots must fire.
  if (name === 'desktop') {
    await page.keyboard.press('KeyB');
    await page.waitForTimeout(200);
    await page.keyboard.press('KeyZ');
  } else {
    await page.tap('#t-bino');
    await page.waitForTimeout(200);
    await page.tap('#t-scope');
  }
  await page.waitForTimeout(300);
  const afterBinos = await page.evaluate(async () => {
    const C = window.__ridgewatchCourse;
    const H = window.__ridgewatchHunt;
    const t = C.targets.find((x) => x.hits.length) ?? C.targets[1];
    const ax = Math.cos(t.heading), az = Math.sin(t.heading);
    const vit = t.kind === 'deer' ? { u: 0.38, v: 1.05 } : { u: 0.3, v: 0.58 };
    window.__ridgewatchDebug.aimAt(t.x + ax * vit.u, C.ground(t.x, t.z) + vit.v, t.z + az * vit.u);
    const n = t.hits.length;
    H.trigger(true);
    await new Promise((r) => setTimeout(r, 900));
    H.trigger(false);
    await new Promise((r) => setTimeout(r, 400));
    return { bino: document.getElementById('valley').classList.contains('bino'), scoped: window.__ridgewatchStats().scoped, newHits: t.hits.length - n };
  });
  check(!afterBinos.bino && afterBinos.scoped && afterBinos.newHits === 1, `${name}: after the binoculars, one press of the scope key brings the rifle back and the shot fires (${JSON.stringify(afterBinos)})`);
  await page.click('#back');

  // A contract (parts 2.6–2.7): briefing, a clean cull on the order, follow-up, the report and the conduct result.
  await page.goto(`${base}?calm`);
  await page.click('#contract-btn');
  check(await page.locator('#briefing').isVisible(), `${name}: a contract shows its briefing`);
  await page.click('#briefing-start');
  await page.waitForFunction(() => window.__ridgewatchContract != null && window.__ridgewatchField?.herd, null, { timeout: 30000 }).catch(() => {});
  check(await page.locator('#contract-bar').isVisible(), `${name}: the contract bar shows the order and the time`);
  if (name === 'phone') {
    await page.evaluate(() => window.__ridgewatchDebug.setScope(true));
    await page.waitForTimeout(300);
    await layoutCheck(page, name, 'contract, scoped');
    const land = page.viewportSize();
    await page.setViewportSize({ width: land.height, height: land.width });
    await page.waitForTimeout(400);
    await layoutCheck(page, name, 'portrait contract, scoped');
    await page.setViewportSize(land);
    await page.waitForTimeout(300);
    await page.evaluate(() => window.__ridgewatchDebug.setScope(false));
  }
  await page.evaluate(() => {
    window.__ridgewatchHunt.setSteady(true);
    const c = window.__ridgewatchContract.contract;
    const species = c.orders[0].cls.startsWith('deer') ? 'deer' : 'boar';
    // Young and yearlings are always on the order and never protected; try the larger ones first.
    const order = { yearling: 0, young: 1 };
    const pick = window.__ridgewatchField.herd.animals.filter((a) => a.species === species && a.age in order).sort((a, b) => order[a.age] - order[b.age]);
    // Stand off its side where the clean-shot check passes (a backstop behind it, nothing in the way), as a careful player would.
    const H = window.__ridgewatchHunt;
    let fallback = null;
    for (const d of pick) {
      // Broadside first, then other angles off its flank: the herd is random, so look around.
      for (const turn of [0, 0.35, -0.35, 0.7, -0.7]) {
        for (const side of [1, -1]) {
          for (const dist of [90, 70, 100, 60, 50]) {
            const ang = d.heading + Math.PI / 2 * side + turn;
            const x = d.x + Math.cos(ang) * dist;
            const z = d.z + Math.sin(ang) * dist;
            window.__ridgewatchDebug.moveTo(x, z);
            const c = H.checkFor(d.id);
            if (c?.ok) {
              if (H.fireAt(d.id, true)?.zone === 'vitals') return;
            } else if (c && !c.violation && !fallback) fallback = { d, x, z };
          }
        }
      }
    }
    if (fallback) {
      window.__ridgewatchDebug.moveTo(fallback.x, fallback.z);
      H.fireAt(fallback.d.id, true);
    }
  });
  check((await page.evaluate(() => window.__ridgewatchHunt.follow?.zone)) === 'vitals', `${name}: a clean shot on an animal on the order`);
  // Inspect the strike site, wait for it to go down, then walk up to the animal itself and recover it.
  await page.evaluate(() => { const f = window.__ridgewatchHunt.follow; if (f) window.__ridgewatchDebug.moveTo(f.site.x + 2, f.site.z); });
  await page.waitForTimeout(300);
  await page.evaluate(() => window.__ridgewatchHunt.inspect());
  await page.waitForFunction(() => window.__ridgewatchHunt.follow?.phase === 'down', null, { timeout: 60000 }).catch(() => {});
  for (let i = 0; i < 3 && (await page.evaluate(() => window.__ridgewatchHunt.follow?.phase)) !== 'recovered'; i++) {
    await page.evaluate(() => {
      const f = window.__ridgewatchHunt.follow;
      const a = f && window.__ridgewatchField.herd.animals[f.animalId];
      if (a) window.__ridgewatchDebug.moveTo(a.x + 4, a.z);
    });
    await page.waitForTimeout(400);
    await page.evaluate(() => window.__ridgewatchHunt.inspect());
    await page.waitForTimeout(200);
  }
  const rec = await page.evaluate(() => window.__ridgewatchContract.records.map((r) => ({ zone: r.zone, inspected: r.inspected, recovered: r.recovered })));
  check(rec.length >= 1 && rec.at(-1)?.recovered && rec.at(-1) && rec.at(-1).inspected, `${name}: the contract records the shot, the check and the recovery (${JSON.stringify(rec)}, ${await page.evaluate(() => window.__ridgewatchHunt.follow?.phase)})`);
  await page.click('#contract-end');
  check(await page.locator('#contract-result').isVisible(), `${name}: "End the day" opens the report`);
  check((await page.locator('#report-shots li').count()) === rec.length, `${name}: the report lists every shot`);
  await page.screenshot({ path: `${outDir}/${name}-contract-report.png` });
  await page.click('#report-submit');
  const res = await page.evaluate(() => window.__ridgewatchContract.result);
  check(res && res.filled === 1 && (rec.length > 1 || res.violations.length === 0), `${name}: the conduct result fills the order (${res?.grade}, ${res?.score}/100, ${res?.violations})`);
  await page.screenshot({ path: `${outDir}/${name}-contract-result.png` });
  await page.click('#report-menu');
  check(await page.locator('h1').isVisible(), `${name}: Menu returns from the contract`);
  check((await page.locator('#contract-list li').count()) >= 1, `${name}: the finished contract is listed and saved`);
  check(await page.evaluate(() => JSON.parse(localStorage.getItem('ridgewatch.save')).contracts.length >= 1), `${name}: the contract is in the save`);

  // The Daily Contract (plan part 6.5): today's order, no shot, the report, a code; the code compares to itself.
  await page.click('#daily-btn');
  await page.waitForFunction(() => /^Daily/.test(document.getElementById('briefing-title').textContent), null, { timeout: 5000 }).catch(() => {});
  const dTitle = await page.locator('#briefing-title').textContent();
  check(/^Daily Contract, \d{1,2} [A-Z][a-z]{2} \d{4}: /.test(dTitle ?? '') && (await page.locator('#briefing-next').isHidden()), `${name}: the Daily Contract has today's briefing and no "another one" (${dTitle})`);
  await page.click('#briefing-start');
  await page.waitForFunction(() => window.__ridgewatchContract != null && window.__ridgewatchField?.herd, null, { timeout: 30000 }).catch(() => {});
  await page.click('#contract-end');
  await page.click('#report-submit');
  const dCode = await page.locator('#report-daily-code').textContent();
  check(/^RWD-\d{8}-[A-E]\d{1,3}-\dof\d-(GUI|STD|PUR)-T1-[0-9A-Z]{4}$/.test(dCode ?? ''), `${name}: the Daily Contract report gives a code to share (${dCode})`);
  await page.click('#report-menu');
  check((await page.locator('#daily-code').textContent()) === dCode && /one try/.test((await page.locator('#daily-status').textContent()) ?? ''), `${name}: the menu shows today's result and its code`);
  await page.click('#daily-friend summary');
  await page.fill('#daily-code-in', ` ${dCode.toLowerCase()} `);
  await page.click('#daily-compare');
  await page.waitForFunction(() => document.getElementById('daily-compare-out').textContent !== '', null, { timeout: 5000 }).catch(() => {});
  check(/Level/.test((await page.locator('#daily-compare-out').textContent()) ?? ''), `${name}: a friend's code compares with yours (${await page.locator('#daily-compare-out').textContent()})`);
  await page.fill('#daily-code-in', dCode.replace(/-T1-/, '-T2-'));
  await page.click('#daily-compare');
  await page.waitForFunction(() => /not a Daily/.test(document.getElementById('daily-compare-out').textContent), null, { timeout: 5000 }).catch(() => {});
  check(/not a Daily Contract code/.test((await page.locator('#daily-compare-out').textContent()) ?? ''), `${name}: an edited code is refused`);
  check(await page.evaluate(() => JSON.parse(localStorage.getItem('ridgewatch.save')).daily[0]?.attempts === 1), `${name}: the Daily Contract result is in the save`);

  // Season mode (parts 3.1–3.2): the board, an outing from the plan, reconciliation, the season's end in the Worker.
  await page.goto(`${base}?calm`);
  await page.click('#season-open');
  await page.waitForSelector('#board:not([hidden])', { timeout: 10000 }).catch(() => {});
  check(await page.locator('#board').isVisible(), `${name}: the season board opens`);
  check((await page.locator('#board-plan tbody tr').count()) >= 8, `${name}: the cull plan lists the classes by sex and age`);
  check(/protected/.test((await page.locator('#board-plan').textContent()) ?? ''), `${name}: prime males are shown as protected`);
  await page.waitForFunction(() => /Forecast/.test(document.getElementById('board-forecast')?.textContent ?? ''), null, { timeout: 10000 }).catch(() => {});
  check(/Forecast with this plan/.test((await page.locator('#board-forecast').textContent()) ?? ''), `${name}: the forecast comes back from the season Worker`);
  // The census (part 3.3): estimates with bands; paying for camera traps is remembered.
  check(/\(\d+–\d+\)/.test((await page.locator('#board-census').textContent()) ?? ''), `${name}: the census shows estimates with a band`);
  await page.check('#board-methods input[data-method="camera"]');
  check(await page.evaluate(() => JSON.parse(localStorage.getItem('ridgewatch.save')).season.methods.includes('camera')), `${name}: camera traps are chosen for next season's census`);
  await page.screenshot({ path: `${outDir}/${name}-board.png`, fullPage: true });
  const seasonBefore = await page.evaluate(() => JSON.parse(localStorage.getItem('ridgewatch.save')).season);
  await page.click('#board-go');
  await page.waitForFunction(() => window.__ridgewatchContract != null && window.__ridgewatchField?.herd, null, { timeout: 30000 }).catch(() => {});
  check(/outing 1 of 3/.test((await page.evaluate(() => window.__ridgewatchContract?.contract.title)) ?? ''), `${name}: the outing's contract comes from the plan`);
  // Take one animal on the plan, cleanly, and recover it (as in the contract test).
  const took = await page.evaluate(() => {
    window.__ridgewatchHunt.setSteady(true);
    const c = window.__ridgewatchContract.contract;
    const wants = new Set(c.orders.map((o) => o.cls));
    const cls = (a) => (a.age === 'young' ? `${a.species}-young` : a.age === 'yearling' ? `${a.species}-yearling` : null);
    const H = window.__ridgewatchHunt;
    for (const d of window.__ridgewatchField.herd.animals.filter((a) => wants.has(cls(a)))) {
      for (const side of [1, -1]) {
        for (const dist of [90, 70, 100, 60]) {
          window.__ridgewatchDebug.moveTo(d.x - Math.sin(d.heading) * dist * side, d.z + Math.cos(d.heading) * dist * side);
          if (H.checkFor(d.id)?.ok && H.fireAt(d.id, true)?.zone === 'vitals') return { species: d.species, sex: d.sex, age: d.age };
        }
      }
    }
    return null;
  });
  check(!!took, `${name}: a clean shot on a class on the plan (${JSON.stringify(took)})`);
  await page.evaluate(() => { const f = window.__ridgewatchHunt.follow; if (f) window.__ridgewatchDebug.moveTo(f.site.x + 2, f.site.z); });
  await page.waitForTimeout(300);
  await page.evaluate(() => window.__ridgewatchHunt.inspect());
  await page.waitForFunction(() => window.__ridgewatchHunt.follow?.phase === 'down', null, { timeout: 60000 }).catch(() => {});
  for (let i = 0; i < 3 && (await page.evaluate(() => window.__ridgewatchHunt.follow?.phase)) !== 'recovered'; i++) {
    await page.evaluate(() => { const f = window.__ridgewatchHunt.follow; const a = f && window.__ridgewatchField.herd.animals[f.animalId]; if (a) window.__ridgewatchDebug.moveTo(a.x + 4, a.z); });
    await page.waitForTimeout(400);
    await page.evaluate(() => window.__ridgewatchHunt.inspect());
    await page.waitForTimeout(200);
  }
  const endBox = await page.locator('#contract-end').boundingBox();
  const vp = page.viewportSize();
  check(!!endBox && endBox.x >= 0 && endBox.x + endBox.width <= vp.width, `${name}: "End the day" stays on screen with a long season order`);
  await page.click('#contract-end');
  await page.click('#report-submit');
  await page.click('#report-menu');
  await page.waitForSelector('#board:not([hidden])', { timeout: 10000 }).catch(() => {});
  check(await page.locator('#board').isVisible(), `${name}: back on the board after the outing`);
  const seasonAfter = await page.evaluate(() => JSON.parse(localStorage.getItem('ridgewatch.save')).season);
  const takenN = (p) => [...p.deer.f, ...p.deer.m, ...p.boar.f, ...p.boar.m].reduce((a, b) => a + b, 0);
  check(seasonAfter.outings === 1 && takenN(seasonAfter.taken) === takenN(seasonBefore.taken) + (took ? 1 : 0), `${name}: the outing is booked against the counts (outings ${seasonAfter.outings}, taken ${takenN(seasonAfter.taken)})`);
  check(/Outings 1 of 3/.test((await page.locator('#board-status').textContent()) ?? ''), `${name}: the board shows one outing used`);
  // The Wren (part 3.5): an outing to collar a deer; the dose for an adult female is M.
  await page.selectOption('#board-tool', 'collar');
  await page.click('#board-go');
  await page.waitForFunction(() => window.__ridgewatchContract != null && window.__ridgewatchField?.herd && window.__ridgewatchHunt, null, { timeout: 30000 }).catch(() => {});
  check(/Wren/.test((await page.evaluate(() => window.__ridgewatchContract?.contract.title)) ?? ''), `${name}: a Wren outing for collaring`);
  const darted = await page.evaluate(() => {
    const H = window.__ridgewatchHunt;
    H.setSteady(true);
    H.setDose('M');
    for (const d of window.__ridgewatchField.herd.animals.filter((a) => a.species === 'deer' && a.sex === 'f' && a.age === 'adult')) {
      for (const side of [1, -1]) {
        for (const dist of [28, 22, 34]) {
          window.__ridgewatchDebug.moveTo(d.x - Math.sin(d.heading) * dist * side, d.z + Math.cos(d.heading) * dist * side);
          const c = H.checkFor(d.id);
          if (c && !c.violation && !c.issues.some((i) => i.includes('far'))) {
            const r = H.fireAt(d.id, true);
            if (r && r.zone !== 'miss' && r.zone !== 'graze') return d.id;
          }
        }
      }
    }
    return null;
  });
  check(darted !== null, `${name}: a dart hits an adult female within 40 m`);
  await page.waitForFunction(() => window.__ridgewatchHunt.follow?.phase === 'down', null, { timeout: 60000 }).catch(() => {});
  for (let i = 0; i < 3 && (await page.evaluate(() => window.__ridgewatchHunt.follow?.phase)) !== 'recovered'; i++) {
    await page.evaluate(() => { const f = window.__ridgewatchHunt.follow; const a = f && window.__ridgewatchField.herd.animals[f.animalId]; if (a) window.__ridgewatchDebug.moveTo(a.x + 4, a.z); });
    await page.waitForTimeout(400);
    await page.evaluate(() => window.__ridgewatchHunt.inspect());
    await page.waitForTimeout(200);
  }
  check((await page.evaluate(() => window.__ridgewatchContract.records.at(-1)?.dart?.result)) === 'collared', `${name}: the sedated deer is collared`);
  await page.click('#contract-end');
  await page.click('#report-submit');
  await page.click('#report-menu');
  await page.waitForSelector('#board:not([hidden])', { timeout: 10000 }).catch(() => {});
  const afterDart = await page.evaluate(() => JSON.parse(localStorage.getItem('ridgewatch.save')).season);
  check(afterDart.tools.collared.deer > 0 && afterDart.funds === seasonAfter.funds - 12, `${name}: the collar is booked and paid (${afterDart.tools.collared.deer} deer tracked, funds ${afterDart.funds})`);
  await page.click('#board-end');
  await page.waitForSelector('#board-report:not([hidden])', { timeout: 10000 }).catch(() => {});
  check(/is over/.test((await page.locator('#board-report').textContent()) ?? ''), `${name}: ending the season shows what changed`);
  check(/Why it changed/.test((await page.locator('#board-report').textContent()) ?? '') && (await page.locator('#board-report .chart').count()) === 4 && (await page.locator('#board-report .vmap .tile').count()) >= 2, `${name}: the season report explains the change and shows the valley over time`);
  check(await page.evaluate(() => JSON.parse(localStorage.getItem('ridgewatch.save')).season.census.deer.methods.includes('camera')), `${name}: next season's census used the camera traps`);
  const seasonNext = await page.evaluate(() => JSON.parse(localStorage.getItem('ridgewatch.save')).season);
  check(seasonNext.district.t === seasonBefore.district.t + 1 && seasonNext.outings === 0 && seasonNext.history.length === seasonBefore.history.length + 1, `${name}: the season advanced and was saved (t ${seasonNext.district.t})`);
  await page.screenshot({ path: `${outDir}/${name}-season-report.png`, fullPage: true });
  await page.click('#report-close');
  await page.click('#board-close');
  check(/Health/.test((await page.locator('#season-summary').textContent()) ?? ''), `${name}: the menu summarises the season`);
  check(/Bench|conduct|contracts/.test((await page.locator('#bench-standing').textContent()) ?? '') && (await page.locator('#bench-exposure').textContent()) === '0', `${name}: the Quiet Bench panel shows the standing and Exposure 0`);
  // Move the valley (part 3.6): a QR code and link; a second browser brings it in.
  await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('no clipboard')); });
  await page.click('#season-move');
  await page.waitForFunction(() => document.getElementById('move-qr')?.getAttribute('src')?.startsWith('data:image'), null, { timeout: 10000 }).catch(() => {});
  check(await page.evaluate(() => document.getElementById('move-qr')?.getAttribute('src')?.startsWith('data:image')), `${name}: the valley shows as a QR code`);
  await page.click('#move-copy');
  const valleyLinkText = (await page.locator('#move-status').textContent()) ?? '';
  check(valleyLinkText.includes('#valley=RV'), `${name}: the valley link is offered`);
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${name}: the long link wraps: the menu never scrolls sideways`);
  const other = await browser.newContext(ctxOpts);
  const p2 = await other.newPage();
  await p2.goto(valleyLinkText.trim());
  await p2.waitForSelector('#move-panel:not([hidden])', { timeout: 10000 }).catch(() => {});
  await p2.click('#move-import');
  await p2.waitForFunction(() => JSON.parse(localStorage.getItem('ridgewatch.save') ?? 'null')?.season, null, { timeout: 10000 }).catch(() => {});
  const moved = await p2.evaluate(() => JSON.parse(localStorage.getItem('ridgewatch.save') ?? 'null')?.season);
  check(moved?.district?.t === seasonNext.district.t && moved?.district?.seed === seasonNext.district.seed, `${name}: the valley arrives on the other device (t ${moved?.district?.t})`);
  await other.close();
  await page.click('#move-close');
  // The Academy card lessons (part 3.6): read the cards, answer the question.
  await page.click('[data-card="plan"]');
  for (let i = 0; i < 5; i++) await page.click('#card-next');
  await page.click('#card-quiz button[data-a="1"]');
  check(await page.evaluate(() => JSON.parse(localStorage.getItem('ridgewatch.save')).academy.includes('plan')), `${name}: the cull-plan lesson is completed by the right answer`);
  await page.click('#card-close');

  // The Quiet Bench (Phase 4): an invitation, a field clue, then a case: the safety lock, evidence, handoff.
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('ridgewatch.save'));
    const good = (i) => ({ id: `c-${i}`, title: 'Pine Ridge', at: '', grade: 'A', score: 86, filled: 1, allowed: 1, violations: [] });
    s.contracts = [good(1), good(2), good(3)];
    localStorage.setItem('ridgewatch.save', JSON.stringify(s));
  });
  await page.goto(`${base}?calm`);
  check(/noticed your work/.test((await page.locator('#bench-standing').textContent()) ?? ''), `${name}: clean conduct brings the Bench's invitation`);
  await page.click('#hunt-btn');
  await page.waitForFunction(() => window.__ridgewatchHunt != null && window.__ridgewatchClue != null, null, { timeout: 30000 }).catch(() => {});
  await page.evaluate(() => { const c = window.__ridgewatchClue; window.__ridgewatchDebug.moveTo(c.x + 2, c.z); });
  await page.waitForTimeout(500);
  if (name === 'phone') {
    await page.waitForFunction(() => document.getElementById('t-act')?.textContent === 'Look closer', null, { timeout: 15000 }).catch(() => {});
    check((await page.locator('#t-act').textContent()) === 'Look closer', `${name}: at the wire the context button says Look closer`);
    await page.tap('#t-act');
  } else await page.evaluate(() => window.__ridgewatchHunt.inspect());
  check(await page.evaluate(() => JSON.parse(localStorage.getItem('ridgewatch.save')).bench.cases['snare-1']?.status === 'open'), `${name}: wire on a game trail opens the first case file`);
  await page.click('#back');
  await page.click('[data-case="snare-1"]');
  check(/Wire on the trail/.test((await page.locator('#case-title').textContent()) ?? ''), `${name}: the case file shows its briefing`);
  await page.click('#case-start');
  await page.waitForFunction(() => window.__ridgewatchCase != null && window.__ridgewatchHunt != null, null, { timeout: 30000 }).catch(() => {});
  check(/Record a snare/.test((await page.locator('#lesson-step').textContent()) ?? ''), `${name}: the case shows its first objective`);
  // The safety lock: aim at the poacher by his truck. The shot is refused, and the lock says why.
  const refusal = await page.evaluate(() => {
    const C = window.__ridgewatchCase;
    const H = window.__ridgewatchHunt;
    C.setWatchersOff(true);
    H.setSteady(true);
    const p = C.scene.people[0];
    // From wherever he can be seen: a shot whose path ends in a rise between us is not near him, and is allowed.
    for (const ang of [0, 0.8, 1.6, 2.4, 3.2, 4, 4.8, 5.6]) {
      for (const d of [80, 140]) {
        window.__ridgewatchDebug.moveTo(p.x + Math.sin(ang) * d, p.z + Math.cos(ang) * d);
        const n = H.events.length;
        H.fireAtPoint(p.x, C.ground(p.x, p.z) + 1, p.z);
        if (H.events.length > n && H.events.at(-1)?.kind === 'refused') return { last: 'refused', log: document.getElementById('range-log').textContent };
      }
    }
    return { last: H.events.at(-1)?.kind, log: document.getElementById('range-log').textContent };
  });
  check(refusal.last === "refused" && /Safety lock/.test(refusal.log) && /never targets|safety radius/.test(refusal.log), `${name}: the safety lock refuses a shot at a person and says why (${refusal.last}: ${refusal.log.slice(0, 160)})`);
  if (name === 'phone') {
    await page.evaluate(() => window.__ridgewatchDebug.setScope(true));
    await page.waitForTimeout(300);
    await layoutCheck(page, name, 'case, scoped');
    check(await page.locator('#t-photo').isVisible() && await page.locator('#t-signal').isVisible(), `${name}: Photo and Signal are on screen in a case`);
    await page.evaluate(() => window.__ridgewatchDebug.setScope(false));
  }
  // Evidence: a scale card and a photograph of a snare as found, free the live deer, a camera trap, the poacher caught on it.
  await page.evaluate(() => {
    const C = window.__ridgewatchCase;
    const H = window.__ridgewatchHunt;
    const P = (id) => C.scene.props.find((x) => x.id === id);
    const b = P('snare-b');
    window.__ridgewatchDebug.moveTo(b.x, b.z + 3);
    H.inspect(); // scale card
    window.__ridgewatchDebug.moveTo(b.x, b.z + 25);
    window.__ridgewatchDebug.setScope(true, 12);
    window.__ridgewatchDebug.aimAt(b.x, C.ground(b.x, b.z) + 0.3, b.z);
    C.photo();
    window.__ridgewatchDebug.setScope(false);
    const a = P('snare-a');
    window.__ridgewatchDebug.moveTo(a.x, a.z + 2);
    H.inspect(); // scale card
    H.inspect(); // free it
    window.__ridgewatchDebug.moveTo(b.x, b.z + 2);
    H.inspect(); // camera trap
    window.__ridgewatchDebug.moveTo(b.x, b.z + 250);
    C.advance(500);
  });
  const steps = await page.evaluate(() => ({ step: window.__ridgewatchCase.run.step, done: window.__ridgewatchCase.ctx.done, ev: window.__ridgewatchCase.ctx.evidence.map((i) => `${i.subject}:${i.source}:${i.quality}`) }));
  check(steps.step >= 4, `${name}: recorded, freed, camera set, poacher caught checking the line (step ${steps.step}; ${steps.done.join(',')}; ${steps.ev.join(' ')})`);
  await page.evaluate(() => { window.__ridgewatchCase.callRangers(); window.__ridgewatchCase.advance(120); });
  await page.waitForSelector('#contract-result:not([hidden])', { timeout: 15000 }).catch(() => {});
  check(/arrest/.test((await page.locator('#report-grade').textContent()) ?? '') && /closed/.test((await page.locator('#report-title').textContent()) ?? ''), `${name}: the rangers make the arrests and the case closes (${await page.locator('#report-grade').textContent()})`);
  await page.screenshot({ path: `${outDir}/${name}-case-debrief.png` });
  await page.click('#report-menu');
  const bench = await page.evaluate(() => JSON.parse(localStorage.getItem('ridgewatch.save')).bench);
  check(bench.cases['snare-1']?.status === 'closed' && bench.cases['snare-1'].score > 0, `${name}: the case is saved closed (evidence ${bench.cases['snare-1']?.score})`);
  check((await page.locator('[data-case="snare-2"]').count()) === 1, `${name}: closing a case opens the next one`);

  // Arcs 2 and 3 (plan parts 5.8–5.9): with arc 1 and the first Buyer case closed, a night case in Marsh Flats.
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('ridgewatch.save'));
    for (const id of ['snare-1', 'snare-2', 'snare-3', 'snare-4', 'buyer-1']) s.bench.cases[id] = { status: 'closed', score: 70, attempts: 1 };
    localStorage.setItem('ridgewatch.save', JSON.stringify(s));
  });
  await page.goto(`${base}?calm`);
  await page.click('[data-case="buyer-2"]');
  check(/The Buyer 2: Lights on the water/.test((await page.locator('#case-title').textContent()) ?? ''), `${name}: arc 2 continues after arc 1 (${await page.locator('#case-title').textContent()})`);
  await page.click('#case-start');
  await page.waitForFunction(() => window.__ridgewatchCase != null && window.__ridgewatchHunt != null, null, { timeout: 30000 }).catch(() => {});
  await page.evaluate(() => window.__ridgewatchDebug.setScope(true, 6));
  await page.waitForTimeout(400);
  const arc2 = await page.evaluate(() => ({ hud: document.getElementById('range-rifle').textContent, thermal: window.__ridgewatchStats?.().thermal, people: window.__ridgewatchCase.scene.people.length }));
  check(/Marsh Flats/.test(arc2.hud) && arc2.thermal === true && arc2.people >= 2, `${name}: the night case plays in Marsh Flats through the thermal optic (${arc2.hud})`);
  await page.evaluate(() => window.__ridgewatchDebug.setScope(false));
  await page.click('#back');

  // The districts (plan parts 5.1–5.3): a chosen valley is the one you hunt in.
  await page.goto(`${base}?calm`);
  await page.selectOption('#district', 'canyon-rim');
  await page.click('#hunt-btn');
  await page.waitForFunction(() => window.__ridgewatchHunt != null && window.__ridgewatchField?.herd, null, { timeout: 30000 }).catch(() => {});
  const valleyNow = await page.evaluate(() => ({ hud: document.getElementById('range-rifle').textContent, n: window.__ridgewatchField.herd.animals.length }));
  check(/Canyon Rim/.test(valleyNow.hud) && valleyNow.n > 0, `${name}: the chosen valley (Canyon Rim) loads with its herd (${valleyNow.hud}, ${valleyNow.n} animals)`);
  const wildNow = await page.evaluate(() => [...new Set(window.__ridgewatchField.wild.list.map((w) => w.kind))].sort().join(','));
  check(/bear/.test(wildNow) && /hare/.test(wildNow), `${name}: other wildlife shares the valley, never as targets (${wildNow})`);
  await page.click('#back');
  await page.selectOption('#district', 'pine-ridge');

  // Weather and night (plan part 5.7): rain shows its streaks; at night the scope is a thermal optic.
  await page.selectOption('#conditions', 'rain');
  await page.click('#hunt-btn');
  await page.waitForFunction(() => window.__ridgewatchHunt != null && window.__ridgewatchField?.herd, null, { timeout: 30000 }).catch(() => {});
  const rainNow = await page.evaluate(() => ({ fx: document.getElementById('weather-fx').className, hud: document.getElementById('range-rifle').textContent }));
  check(rainNow.fx === 'rain' && /Rain/.test(rainNow.hud), `${name}: a rainy hunt shows rain and names the weather (${rainNow.hud})`);
  await page.click('#back');
  await page.selectOption('#conditions', 'night');
  await page.click('#hunt-btn');
  await page.waitForFunction(() => window.__ridgewatchHunt != null && window.__ridgewatchField?.herd, null, { timeout: 30000 }).catch(() => {});
  await page.evaluate(() => window.__ridgewatchDebug.setScope(true, 8));
  await page.waitForTimeout(400);
  const nightNow = await page.evaluate(() => window.__ridgewatchStats?.());
  check(nightNow?.thermal === true, `${name}: at night the scope shows the thermal image`);
  await page.screenshot({ path: `${outDir}/${name}-thermal.png` });
  await page.evaluate(() => window.__ridgewatchDebug.setScope(false));
  await page.click('#back');
  await page.selectOption('#conditions', 'dawn');

  // The compass and walking keys (owner report: no compass; ↑ sometimes walked sideways).
  await page.click('#hunt-btn');
  await page.waitForFunction(() => window.__ridgewatchHunt != null, null, { timeout: 30000 }).catch(() => {});
  const east = await page.evaluate(async () => {
    const e = window.__ridgewatchDebug.eye();
    window.__ridgewatchDebug.aimAt(e.x + 100, e.y, e.z);
    await new Promise((r) => setTimeout(r, 300));
    return document.getElementById('compass-read').textContent;
  });
  check(/^E (8[6-9]|9[0-4])°$/.test(east), `${name}: the compass reads east when facing +x (${east})`);
  const eyeAt = () => page.evaluate(() => window.__ridgewatchDebug.eye());
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(300);
  await page.evaluate(() => window.dispatchEvent(new Event('blur'))); // the release is lost with the focus
  const a0 = await eyeAt();
  await page.waitForTimeout(800);
  const a1 = await eyeAt();
  await page.keyboard.up('ArrowLeft');
  check(Math.hypot(a1.x - a0.x, a1.z - a0.z) < 0.05, `${name}: a key whose release was lost does not keep walking`);
  await page.keyboard.press('KeyB');
  const b0 = await eyeAt();
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(800);
  await page.keyboard.up('ArrowUp');
  const b1 = await eyeAt();
  await page.keyboard.press('KeyB');
  // Facing east, ↑ walks along +x and not sideways.
  check(b1.x - b0.x > 0.5 && Math.abs(b1.z - b0.z) < 0.2 * (b1.x - b0.x), `${name}: with the binoculars up, ↑ walks straight ahead (${(b1.x - b0.x).toFixed(2)}, ${(b1.z - b0.z).toFixed(2)})`);
  await page.click('#back');

  // The AI spotter (plan part 6.3): settle on an animal in the scope and it names it, ranges it and holds.
  await page.selectOption('#spotter', 'steady');
  await page.click('#hunt-btn');
  await page.waitForFunction(() => window.__ridgewatchHunt != null && window.__ridgewatchField?.herd, null, { timeout: 30000 }).catch(() => {});
  // The animal walks off the crosshair on a slow machine: keep the scope on it until the calls come. Where two
  // animals overlap (a doe and her fawn), the target flips between them and the calls start over: after 12 s
  // without the hold call, try the next group.
  await page.evaluate(() => window.__ridgewatchDebug.setScope(true, 8));
  const groups = await page.evaluate(() => window.__ridgewatchField.herd.groups.length);
  const held = () => page.evaluate(() => (window.__ridgewatchAi?.calls() ?? []).some((c) => /^Dial|No dial/.test(c)));
  search: for (let g = 0; g < Math.min(4, groups); g++) {
    for (let i = 0; i < 8; i++) {
      await page.evaluate((g) => window.__ridgewatchField.focus(g), g);
      for (let k = 0; k < 3; k++) {
        if (await held()) break search;
        await page.waitForTimeout(500);
      }
    }
  }
  const aiCalls = await page.evaluate(() => window.__ridgewatchAi?.calls() ?? []);
  check(aiCalls.some((c) => c.startsWith('Target:')) && aiCalls.some((c) => /^[A-Z][a-z]+(-[a-z]+)+\.$/.test(c)) && aiCalls.some((c) => /^Dial|No dial/.test(c)), `${name}: the AI spotter names the target, the range and the hold (${aiCalls.slice(0, 3).join(' | ')})`);
  check(await page.evaluate(() => document.querySelectorAll('#coop-log li').length >= 3), `${name}: its calls show as subtitles`);
  // The field instructor (0.46.0): on by default, it speaks in the same subtitles.
  const tutor = await page.evaluate(() => (window.__ridgewatchInstructor?.calls() ?? []).map((c) => c.topic));
  check(tutor.includes('intro') && (await page.evaluate(() => document.querySelectorAll('#coop-log li.instructor').length >= 1)), `${name}: the field instructor speaks (${tutor.join(', ')})`);
  await page.evaluate(() => window.__ridgewatchDebug.setScope(false));
  await page.click('#back');
  await page.selectOption('#spotter', 'off');
  const spotSaved = await page.evaluate(() => JSON.parse(localStorage.getItem('ridgewatch.save')).settings.spotter);
  check(spotSaved === 'off', `${name}: the AI spotter setting is saved`);
  await page.uncheck('#instructor-box');
  check((await page.evaluate(() => JSON.parse(localStorage.getItem('ridgewatch.save')).settings.instructor)) === false, `${name}: the instructor setting is saved`);
  await page.check('#instructor-box');

  // French (plan part 6.6): the menu switches, the choice is saved, English comes back.
  await page.selectOption('#lang', 'fr');
  const fr = await page.evaluate(() => ({ lang: document.documentElement.lang, hunt: document.getElementById('hunt-btn').textContent, saved: JSON.parse(localStorage.getItem('ridgewatch.save')).settings.lang }));
  check(fr.lang === 'fr' && fr.hunt === 'Chasse libre (sans contrat)' && fr.saved === 'fr', `${name}: French translates the menu and is saved (${fr.hunt})`);
  await page.selectOption('#lang', 'en');
  check((await page.locator('#hunt-btn').textContent()) === 'Practice hunt (no contract)', `${name}: English comes back`);

  // Observation mode (plan part 5.10): a camera instead of a rifle; photographs go into the field journal.
  await page.selectOption('#ammo', 'lead-free');
  await page.click('#observe-btn');
  await page.waitForFunction(() => window.__ridgewatchHunt != null && window.__ridgewatchField?.herd, null, { timeout: 30000 }).catch(() => {});
  // A frame can miss (the animal steps behind a tree): refocus and try again, up to four frames.
  for (let i = 0; i < 4; i++) {
    await page.evaluate((k) => { window.__ridgewatchField.focus(k); window.__ridgewatchDebug.setScope(true, 8); }, i);
    await page.waitForTimeout(300);
    await page.evaluate(() => { window.__ridgewatchHunt.trigger(true); window.__ridgewatchHunt.trigger(false); });
    if (await page.evaluate(() => window.__ridgewatchHunt.photos.some((p) => p.id !== 'none'))) break;
  }
  const obs = await page.evaluate(() => ({ hud: document.getElementById('range-rifle').textContent, photos: window.__ridgewatchHunt.photos.length, shots: window.__ridgewatchHunt.events.filter((e) => e.kind === 'shot').length }));
  check(/^Camera/.test(obs.hud) && obs.photos >= 1 && obs.shots === 0, `${name}: observation mode photographs and never fires (${obs.hud})`);
  await page.evaluate(() => window.__ridgewatchDebug.setScope(false));
  await page.click('#back');
  const journal = await page.evaluate(() => JSON.parse(localStorage.getItem('ridgewatch.save')));
  check(journal.journal.photos >= 1 && journal.settings.ammo === 'lead-free', `${name}: the field journal and the lead-free choice are saved (${journal.journal.photos} photo, ${journal.journal.classes.join(', ') || 'no class'})`);
  await page.selectOption('#ammo', 'standard');

  // Readability test (spike B): one animal answered with the real buttons, the rest by script, then results.
  await page.click('#read-btn');
  await page.waitForFunction(() => window.__ridgewatchQuiz != null, null, { timeout: 30000 }).catch(() => {});
  check(await page.locator('#quiz').isVisible(), `${name}: readability test shows its questions`);
  check((await page.evaluate(() => window.__ridgewatchStats?.().scoped)) === true, `${name}: readability test looks through the scope`);
  await page.screenshot({ path: `${outDir}/${name}-readability.png` });
  await page.click('#quiz [data-q="species"] [data-v="deer"]');
  await page.click('#quiz [data-q="sex"] [data-v="f"]');
  check(await page.locator('#quiz-next').isDisabled(), `${name}: Next waits for all three answers`);
  await page.click('#quiz [data-q="age"] [data-v="adult"]');
  await page.click('#quiz-next');
  for (let i = 1; i < 12; i++) {
    await page.evaluate((i) => {
      const t = window.__ridgewatchQuiz.trials[i];
      window.__ridgewatchQuiz.answer({ species: t.species, sex: t.age === 'young' ? 'unknown' : t.sex, age: t.age });
    }, i);
  }
  check(await page.locator('#quiz-results').isVisible(), `${name}: results screen after 12 animals`);
  const rr = await page.evaluate(() => window.__ridgewatchReadability);
  check(rr?.tag === 'ridgewatch-readability' && rr.trials.length === 12 && rr.scores.trials === 12, `${name}: results record 12 trials (both ${rr?.scores?.speciesAndSex}%)`);
  const [rdl] = await Promise.all([page.waitForEvent('download'), page.click('#quiz-download')]);
  await rdl.saveAs(`${outDir}/${name}-readability.json`);
  check(JSON.parse(readFileSync(`${outDir}/${name}-readability.json`, 'utf8')).tag === 'ridgewatch-readability', `${name}: results file downloads`);
  await page.click('#quiz-menu');
  check(await page.locator('h1').isVisible(), `${name}: Menu returns from the readability test`);

  // Update banner: a newer build on the server shows "Update ready".
  if (local && name === 'desktop') {
    const vf = 'dist/version.json';
    const original = readFileSync(vf, 'utf8');
    writeFileSync(vf, JSON.stringify({ version: '9.9.9', build: 'NEWER' }));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.waitForSelector('#update', { timeout: 5000 }).catch(() => {});
    check(await page.locator('#update').isVisible().catch(() => false), `${name}: "Update ready" appears when a newer build is published`);
    writeFileSync(vf, original);
  }

  check(errors.length === 0, `${name}: no page errors${errors.length ? ' - ' + errors.join('; ') : ''}`);
  await ctx.close();
}

// Touch layouts (plan part 7.4, RW-15): left-handed and one-thumb layouts keep the controls apart, the fire
// button on the chosen side, and (one thumb) walking on the same side as the fire button.
{
  const ctx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 915, height: 412 } });
  const page = await ctx.newPage();
  for (const layout of ['left', 'one-right', 'one-left']) {
    await page.goto(`${base}?calm`);
    await page.evaluate((l) => {
      const s = document.getElementById('comfort-touch');
      s.value = l;
      s.dispatchEvent(new Event('change'));
    }, layout);
    await page.click('#hunt-btn');
    await page.waitForFunction(() => window.__ridgewatchHunt != null && window.__ridgewatchField?.herd, null, { timeout: 30000 }).catch(() => {});
    await page.evaluate(() => window.__ridgewatchDebug.setScope(true, 8));
    await page.waitForTimeout(400);
    await layoutCheck(page, `phone ${layout}`, 'hunt, scoped');
    const pos = await page.evaluate(() => {
      const mid = (id) => { const b = document.getElementById(id).getBoundingClientRect(); return b.width ? (b.left + b.right) / 2 / innerWidth : null; };
      return { fire: mid('t-scope'), walk: mid('t-walk'), label: document.getElementById('t-scope').getBoundingClientRect().width > 0 && getComputedStyle(document.getElementById('touch-ui')).transform };
    });
    const leftSide = layout.endsWith('left');
    check(pos.fire !== null && (leftSide ? pos.fire < 0.5 : pos.fire > 0.5), `phone ${layout}: the scope and fire buttons are on the ${leftSide ? 'left' : 'right'} (${pos.fire?.toFixed(2)})`);
    if (layout.startsWith('one')) check(pos.walk !== null && (leftSide ? pos.walk < 0.5 : pos.walk > 0.5), `phone ${layout}: Walk is on the same side, under the same thumb (${pos.walk?.toFixed(2)})`);
    await page.click('#back');
    // The range has the dial pad and the tray: no overlaps there either.
    await page.click('#range-btn');
    await page.waitForFunction(() => window.__ridgewatchRange != null, null, { timeout: 30000 }).catch(() => {});
    await page.evaluate(() => window.__ridgewatchDebug.setScope(true, 8));
    await page.waitForTimeout(400);
    await layoutCheck(page, `phone ${layout}`, 'range, scoped');
    await page.click('#back');
  }
  await ctx.close();
}

await browser.close();
server?.kill();
console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed');
process.exit(failures ? 1 : 0);
