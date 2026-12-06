// Quest mode test (plan part 6.4): an emulated Quest 3 (IWER) starts a VR hunt, raises the rifle to the eye,
// kneels, squeezes the trigger, snap-turns and ends the session.
// Usage: npm run build && node e2e/vr.mjs [baseUrl]   (needs Playwright: npm i --no-save playwright)
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const iwer = readFileSync(new URL('../node_modules/iwer/build/iwer.min.js', import.meta.url), 'utf8');
let server;
let base = process.argv[2];
if (!base) {
  server = spawn('npx', ['vite', 'preview', '--port', '4333', '--strictPort'], { stdio: 'ignore' });
  base = 'http://localhost:4333/';
  await new Promise((r) => setTimeout(r, 2500));
}
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
let failures = 0;
const check = (ok, msg) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`);
  if (!ok) failures++;
};
const errors = [];
const page = await (await browser.newContext({ viewport: { width: 1100, height: 650 } })).newPage();
page.on('pageerror', (e) => errors.push(String(e)));
// The emulated headset is installed before the game's own scripts run, as a real headset browser would be.
await page.addInitScript({ content: `${iwer}\nwindow.__iwer = new IWER.XRDevice(IWER.metaQuest3); window.__iwer.installRuntime({ forceInstall: true });` });
await page.goto(`${base}?calm`);
await page.waitForFunction(() => !document.getElementById('vr-btn').hidden, null, { timeout: 10000 }).catch(() => {});
check(!(await page.locator('#vr-btn').isHidden()), 'the "Hunt in VR" button shows where the browser can start a VR session');

// Standing, head at 1.6 m, both hands low: the rifle is down.
const pose = (o) =>
  page.evaluate((o) => {
    const d = window.__iwer;
    if (o.head) d.position.set(...o.head);
    if (o.right) d.controllers.right.position.set(...o.right);
    if (o.left) d.controllers.left.position.set(...o.left);
    d.quaternion.set(0, 0, 0, 1);
    d.controllers.right.quaternion.set(0, 0, 0, 1);
    d.controllers.left.quaternion.set(0, 0, 0, 1);
  }, o);
await pose({ head: [0, 1.6, 0], right: [0.25, 1.0, -0.2], left: [-0.25, 1.0, -0.2] });
await page.evaluate(() => document.getElementById('vr-btn').click());
await page.waitForFunction(() => window.__ridgewatchVr?.state() != null && window.__ridgewatchField?.herd, null, { timeout: 60000 }).catch(() => {});
const s0 = await page.evaluate(() => window.__ridgewatchVr?.state());
check(!!s0, 'the hunt starts inside the VR session');
const tier = await page.evaluate(() => window.__ridgewatchStats?.()?.tier);
check(tier === 'quest3', `the Quest 3 tier is chosen from the headset (${tier})`);
check(s0 && s0.live === 0 && !s0.scoped, 'with the rifle down, the scope is dark');
check(s0?.card === 'teleport', `a controls card floats ahead at the start (${s0?.card})`);
await page.screenshot({ path: 'e2e/screenshots/vr-card.png' }).catch(() => {});

// Raise the rifle: the right hand under the eye, the left hand on the fore-end ahead. Then correct until the
// eye sits 8 cm behind the ocular, on its axis (the grip's offset in the controller model is not ours to know).
let r = [0, 1.5, -0.15];
let l = [0, 1.5, -0.55];
for (let i = 0; i < 4; i++) {
  await pose({ right: r, left: l });
  await page.waitForTimeout(400);
  const s = await page.evaluate(() => window.__ridgewatchVr.state());
  const d = [s.eye.x, s.eye.y, s.eye.z - 0.08];
  if (Math.hypot(...d) < 0.005) break;
  r = r.map((v, k) => v + d[k]);
  l = l.map((v, k) => v + d[k]);
}
await page.waitForTimeout(400);
const s1 = await page.evaluate(() => window.__ridgewatchVr.state());
check(s1.live > 0.9 && s1.scoped, `lifted to the eye, the scope comes live (eye box ${s1.live.toFixed(2)})`);
await page.screenshot({ path: 'e2e/screenshots/vr-scoped.png' }).catch(() => {});
check(s1.card === null, 'the controls card goes once the rifle comes to the eye');

// Kneel for real: the head drops to 1.0 m and the hunt's stance follows.
await pose({ head: [0, 1.0, 0], right: [r[0], r[1] - 0.6, r[2]], left: [l[0], l[1] - 0.6, l[2]] });
await page.waitForFunction(() => /^Kneeling/.test(document.getElementById('range-body').textContent), null, { timeout: 10000 }).catch(() => {});
const body = await page.evaluate(() => document.getElementById('range-body').textContent);
check(/^Kneeling/.test(body), `kneeling in the room kneels in the valley (${body})`);
await pose({ head: [0, 1.6, 0], right: r, left: l });

// The trigger: squeeze past the break point, then let it go: one round.
const shots = () => page.evaluate(() => window.__ridgewatchHunt.events.filter((e) => e.kind === 'shot').length);
const before = await shots();
await page.evaluate(() => window.__ridgewatchHunt.setSteady(true));
await page.evaluate(() => window.__iwer.controllers.right.updateButtonValue('trigger', 1));
await page.waitForTimeout(1500);
await page.evaluate(() => window.__iwer.controllers.right.updateButtonValue('trigger', 0));
await page.waitForTimeout(800);
const after = await shots();
check(after === before + 1, `a full squeeze on the right trigger fires one round (${after - before})`);

// A snap turn: flick the right stick and back.
const yaw0 = await page.evaluate(() => window.__ridgewatchDebug.eye());
await page.evaluate(() => window.__iwer.controllers.right.updateAxes('thumbstick', 1, 0));
await page.waitForTimeout(1200);
await page.evaluate(() => window.__iwer.controllers.right.updateAxes('thumbstick', 0, 0));
await page.waitForTimeout(1200);
const yaw1 = await page.evaluate(() => window.__ridgewatchDebug.eye());
check(Math.hypot(yaw1.x - yaw0.x, yaw1.z - yaw0.z) < 0.05, 'a snap turn turns around the head and does not move it');

// Teleport: left stick forward, then release.
await pose({ right: [0.25, 1.0, -0.2], left: [-0.2, 1.2, -0.3] });
// The left hand held level (owner report, Quest 2: a level hand never found the ground with a straight ray).
await page.evaluate(() => window.__iwer.controllers.left.quaternion.set(0, 0, 0, 1));
// A slow machine renders a frame or two a second: hold the stick, release, and try again if no frame saw both.
for (let i = 0; i < 5; i++) {
  await page.evaluate(() => window.__iwer.controllers.left.updateAxes('thumbstick', 0, -1));
  await page.waitForTimeout(1200 + i * 600);
  await page.evaluate(() => window.__iwer.controllers.left.updateAxes('thumbstick', 0, 0));
  await page.waitForTimeout(1200 + i * 600);
  const e = await page.evaluate(() => window.__ridgewatchDebug.eye());
  if (Math.hypot(e.x - yaw1.x, e.z - yaw1.z) > 1) break;
}
const moved = await page.evaluate(() => window.__ridgewatchDebug.eye());
check(Math.hypot(moved.x - yaw1.x, moved.z - yaw1.z) > 3, `aiming a teleport with a level hand and releasing moves you (${Math.hypot(moved.x - yaw1.x, moved.z - yaw1.z).toFixed(1)} m)`);

// Binoculars: the rifle down, the left hand raised to the eyes.
await pose({ head: [0, 1.6, 0], right: [0.25, 1.0, -0.2], left: [0, 1.6, -0.1] });
await page.waitForFunction(() => window.__ridgewatchVr.state()?.binoculars, null, { timeout: 10000 }).catch(() => {});
const sb = await page.evaluate(() => window.__ridgewatchVr.state());
check(sb.binoculars && sb.scoped, 'the left hand at the eyes raises the binoculars');
await page.waitForTimeout(600);
await page.screenshot({ path: 'e2e/screenshots/vr-binoculars.png' }).catch(() => {});
const shots2 = await shots();
await page.evaluate(() => window.__iwer.controllers.right.updateButtonValue('trigger', 1));
await page.waitForTimeout(1200);
await page.evaluate(() => window.__iwer.controllers.right.updateButtonValue('trigger', 0));
await page.waitForTimeout(800);
check((await shots()) === shots2, 'no shot breaks while the binoculars are up');
await pose({ left: [-0.25, 1.0, -0.2] });
await page.waitForFunction(() => !window.__ridgewatchVr.state()?.binoculars, null, { timeout: 10000 }).catch(() => {});
check(!(await page.evaluate(() => window.__ridgewatchVr.state().binoculars)), 'lowering the hand lowers the binoculars');

// Walking: click the left stick to switch, then push it forward.
await page.evaluate(() => window.__iwer.controllers.left.updateButtonValue('thumbstick', 1));
await page.waitForFunction(() => window.__ridgewatchVr.state()?.move === 'smooth', null, { timeout: 10000 }).catch(() => {});
await page.evaluate(() => window.__iwer.controllers.left.updateButtonValue('thumbstick', 0));
const sw = await page.evaluate(() => window.__ridgewatchVr.state());
check(sw.move === 'smooth' && sw.caption, `a left stick click switches to walking, and says so (${sw.move}, caption ${sw.caption})`);
const w0 = await page.evaluate(() => window.__ridgewatchDebug.eye());
await page.evaluate(() => window.__iwer.controllers.left.updateAxes('thumbstick', 0, -1));
await page.waitForTimeout(2500);
const walking = await page.evaluate(() => window.__ridgewatchVr.state().walking);
await page.evaluate(() => window.__iwer.controllers.left.updateAxes('thumbstick', 0, 0));
const w1 = await page.evaluate(() => window.__ridgewatchDebug.eye());
const walked = Math.hypot(w1.x - w0.x, w1.z - w0.z);
check(walking > 1 && walked > 0.5 && walked < 6, `the left stick walks at a walking pace (${walking.toFixed(1)} m/s, ${walked.toFixed(1)} m)`);
const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('ridgewatch.save') ?? '{}')?.settings?.comfort?.vrMove);
check(saved === 'smooth', `the choice is kept for next time (${saved})`);

// A button with nothing to do still answers (owner report: "the buttons seem not to work").
await page.waitForTimeout(6000); // let the walking caption fade
await page.evaluate(() => window.__iwer.controllers.right.updateButtonValue('a-button', 1));
await page.waitForTimeout(800);
await page.evaluate(() => window.__iwer.controllers.right.updateButtonValue('a-button', 0));
const sa = await page.evaluate(() => window.__ridgewatchVr.state());
check(sa.caption, 'pressing A with no animal to follow says what A is for');

// B and Y held together leave VR for the menu (the Quest button only opens the headset's menu).
await page.evaluate(() => {
  window.__iwer.controllers.right.updateButtonValue('b-button', 1);
  window.__iwer.controllers.left.updateButtonValue('y-button', 1);
});
await page.waitForFunction(() => !document.getElementById('menu').hidden, null, { timeout: 15000 }).catch(() => {});
await page.evaluate(() => {
  window.__iwer.controllers.right.updateButtonValue('b-button', 0);
  window.__iwer.controllers.left.updateButtonValue('y-button', 0);
});
await page.waitForFunction(() => !document.getElementById('menu').hidden, null, { timeout: 10000 }).catch(() => {});
check(!(await page.locator('#menu').isHidden()), 'holding B and Y leaves VR for the menu');
check(errors.length === 0, `no page errors${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`);

await browser.close();
server?.kill();
console.log(failures ? `${failures} check(s) failed` : 'all checks passed');
process.exit(failures ? 1 : 0);
