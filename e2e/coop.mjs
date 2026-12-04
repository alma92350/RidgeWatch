// Co-op test (plan parts 6.1–6.2): two browser windows pair by swapping codes; the host shoots, the guest spots.
// Usage: npm run build && node e2e/coop.mjs [baseUrl]   (needs Playwright: npm i --no-save playwright)
// Both windows run in one Chromium, so the WebRTC connection uses local addresses (no STUN needed).
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
// PHONE=1: the spotter plays on a phone (touch layout).
const phone = !!process.env.PHONE;
let server;
let base = process.argv[2];
if (!base) {
  server = spawn('npx', ['vite', 'preview', '--port', '4332', '--strictPort'], { stdio: 'ignore' });
  base = 'http://localhost:4332/';
  await new Promise((r) => setTimeout(r, 2500));
}
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-features=WebRtcHideLocalIpsWithMdns'],
});
let failures = 0;
const check = (ok, msg) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`);
  if (!ok) failures++;
};
const errors = [];
const open = async (onPhone = false) => {
  const page = await (await browser.newContext(onPhone ? devices['Pixel 7'] : { viewport: { width: 1100, height: 650 } })).newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${base}?calm`);
  return page;
};
const host = await open();
const guest = await open(phone);

await host.click('#coop-host');
await host.waitForFunction(() => document.getElementById('coop-host-code').value.startsWith('RC'), null, { timeout: 15000 });
const invite = await host.inputValue('#coop-host-code');
check(invite.length > 50 && (await host.locator('#coop-host-qr').getAttribute('src'))?.startsWith('data:image'), `host shows an invite code (${invite.length} chars) and its QR code`);

await guest.click('#coop-join');
await guest.fill('#coop-join-code', invite);
await guest.click('#coop-make-reply');
await guest.waitForFunction(() => document.getElementById('coop-join-reply').value.startsWith('RC'), null, { timeout: 15000 });
const reply = await guest.inputValue('#coop-join-reply');
check(reply.length > 50, `guest makes a reply code (${reply.length} chars)`);

await host.fill('#coop-host-reply', reply);
await host.click('#coop-connect');
await host.waitForFunction(() => window.__ridgewatchHunt != null, null, { timeout: 30000 }).catch(() => {});
await guest.waitForFunction(() => window.__ridgewatchCoop != null, null, { timeout: 30000 }).catch(() => {});
check(await host.evaluate(() => window.__ridgewatchHunt != null), 'the host is out hunting after connecting');
check(await guest.evaluate(() => window.__ridgewatchCoop?.state().role === 'spotter'), 'the guest is out spotting');

// Both valleys grew the same herd: the spotter sees the animals where the host has them.
await guest.waitForTimeout(1500);
const same = await Promise.all([host, guest].map((p) => p.evaluate(() => window.__ridgewatchField.herd.animals.map((a) => [Math.round(a.x), Math.round(a.z)]))));
const off = same[0].reduce((m, [x, z], i) => Math.max(m, Math.hypot(x - (same[1][i]?.[0] ?? 1e9), z - (same[1][i]?.[1] ?? 1e9))), 0);
check(same[0].length > 0 && same[0].length === same[1].length && off < 6, `the spotter draws the host's ${same[0].length} animals where they are (worst ${off.toFixed(1)} m)`);
const partner = await guest.evaluate(() => window.__ridgewatchCoop.state().partner);
check(partner && Number.isFinite(partner.x), 'the spotter sees where the shooter stands');

// The spotter marks the first group's lead animal, then calls target, range and hold.
await guest.evaluate(() => {
  window.__ridgewatchField.focus(0);
  window.__ridgewatchDebug.setScope(true, 15);
});
await guest.waitForTimeout(500);
await guest.keyboard.press('KeyP');
await guest.waitForTimeout(400);
const pin = await guest.evaluate(() => window.__ridgewatchCoop.state().pin);
check(!!pin, 'P sets the mark on what the spotting scope ranges');
for (const k of ['Digit1', 'Digit2', 'Digit4']) {
  await guest.keyboard.press(k);
  await guest.waitForTimeout(150);
}
const read = await guest.evaluate(() => window.__ridgewatchCoop.state().read);
check(/Rangefinder: .* at \d+ m/.test(read) && /· (up|down) \d+\.\d/.test(read), `the spotter's readout ranges and solves (${read.split('\n').slice(0, 3).join(' / ')})`);
await host.waitForTimeout(800);
const hostCalls = await host.evaluate(() => [...document.querySelectorAll('#coop-log li')].map((li) => li.textContent));
check(hostCalls.some((c) => /^Spotter.*Target:/.test(c)) && hostCalls.some((c) => /^Spotter.*-/.test(c)) && hostCalls.some((c) => /^Spotter.*Dial|^Spotter.*No dial/.test(c)), `the shooter sees the calls as subtitles (${hostCalls.slice(0, 3).join(' | ')})`);

// The caret: in the shooter's scope only when the mark is inside the lens.
await host.evaluate((p) => {
  window.__ridgewatchDebug.setScope(true, 8);
  window.__ridgewatchDebug.aimAt(p.x, p.y, p.z);
}, pin);
await host.waitForTimeout(400);
check(await host.evaluate(() => !document.getElementById('pin-caret').hidden), 'the mark shows as a caret in the shooter\'s scope when it is in view');
await host.evaluate((p) => window.__ridgewatchDebug.aimAt(p.x + 300, p.y, p.z + 300), pin);
await host.waitForTimeout(400);
check(await host.evaluate(() => document.getElementById('pin-caret').hidden), 'the caret hides when the mark is outside the lens');

// The shooter answers; a shot reaches the spotter as a trace and a miss call is worked out.
await host.keyboard.press('Digit1');
await host.evaluate((p) => window.__ridgewatchDebug.aimAt(p.x + 3, p.y, p.z), pin);
await host.waitForTimeout(300);
await host.evaluate(() => { window.__ridgewatchHunt.trigger(true); });
await host.waitForTimeout(900);
await host.evaluate(() => { window.__ridgewatchHunt.trigger(false); });
await guest.waitForFunction(() => window.__ridgewatchCoop.state().shots >= 1, null, { timeout: 10000 }).catch(() => {});
check(await guest.evaluate(() => window.__ridgewatchCoop.state().calls.some((c) => c.startsWith('Shooter: Tally'))), 'the spotter hears "Tally"');
check(await guest.evaluate(() => window.__ridgewatchCoop.state().shots) >= 1, 'the spotter sees the shot');
await guest.keyboard.press('Digit9');
await guest.waitForTimeout(300);
const miss = await guest.evaluate(() => window.__ridgewatchCoop.state().calls[0]);
check(/^You: Miss/.test(miss), `the spotter calls the miss with a correction (${miss})`);
await host.screenshot({ path: 'e2e/screenshots/coop-host.png' }).catch(() => {});
await guest.screenshot({ path: `e2e/screenshots/coop-guest${phone ? '-phone' : ''}.png` }).catch(() => {});

// Leaving: when the host goes back to the menu, the spotter is taken back too.
await host.click('#back');
await guest.waitForFunction(() => !document.getElementById('menu').hidden, null, { timeout: 10000 }).catch(() => {});
check(await guest.evaluate(() => !document.getElementById('menu').hidden && /left/.test(document.getElementById('coop-status').textContent)), 'when the host leaves, the spotter is back at the menu and told why');
check(errors.length === 0, `no page errors ${errors.join(' | ')}`);

await browser.close();
server?.kill();
process.exit(failures ? 1 : 0);
