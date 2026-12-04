/**
 * Balance report (plan part 7.2): how hard the shot is, from the game's own body model, with no browser.
 *   npm run balance            → the table and the checks (exits 1 when a check fails)
 *   SEEDS=200 npm run balance  → more bodies per cell
 * For each stance and support, a body breathes for two minutes; every frame in the natural pause is a
 * possible break (a clean squeeze, no jerk). A break hits when its sway lands inside an adult deer's vitals
 * (the box `zoneOf` uses, seen broadside). A second table adds the wind call of each AI spotter reliability.
 * A perfect aim and squeeze: an upper bound on what a player gets, so the shape matters more than the numbers.
 * Gameplay values, never real shooting advice.
 */
import { RELIABILITY } from '../src/sim/aispotter';
import { newBody, stepBody, SUPPORTS, STANCES, type Stance, type Support } from '../src/body/shooter';
import { Rng } from '../src/sim/rng';
import { ethicalRange } from '../src/sim/hunt';

const SEEDS = Number(process.env.SEEDS ?? 60);
const RANGES = [100, 200, 300, 400];
/** Half-sizes (m) of an adult doe's vitals seen broadside: zoneOf's box on bodyOf's ellipsoid (l 0.78, h 0.30). */
const VITALS = { x: ((0.62 - 0.15) * 0.78) / 2, y: ((0.35 + 0.6) * 0.3) / 2 };

type Mode = 'pause' | 'hold';
/**
 * Break samples (mrad) for a position, over many bodies, measured from the point the player aims: the mean
 * of the samples (the reticle's resting offset in the pause or the hold is aimed off, as a player does).
 * 'pause': every frame in the natural pause, breathing normally. 'hold': the steady first 3 s of a held
 * breath, then 5 s of normal breathing to recover, again and again.
 */
function samples(stance: Stance, support: Support, mode: Mode): Array<{ x: number; y: number }> {
  const raw: Array<{ x: number; y: number }> = [];
  const dt = 1 / 30;
  for (let s = 1; s <= SEEDS; s++) {
    const b = newBody(s * 7919, stance, support);
    for (let t = 0; t < 120; t += dt) {
      const phase = (t - 10) % 8;
      const hold = mode === 'hold' && t > 10 && phase < 3;
      const o = stepBody(b, dt, { holdBreath: hold });
      // Skip the first 10 s: the body is still settling into the position.
      if (t > 10 && (mode === 'pause' ? o.pause : hold && phase > 0.5)) raw.push(o.sway);
    }
  }
  const mx = raw.reduce((a, p) => a + p.x, 0) / (raw.length || 1);
  const my = raw.reduce((a, p) => a + p.y, 0) / (raw.length || 1);
  return raw.map((p) => ({ x: p.x - mx, y: p.y - my }));
}

const hitRate = (sw: Array<{ x: number; y: number }>, range: number, wind: (i: number) => number = () => 0): number => {
  let n = 0;
  sw.forEach((p, i) => {
    const x = ((p.x + wind(i)) * range) / 1000;
    const y = (p.y * range) / 1000;
    if (Math.abs(x) <= VITALS.x && Math.abs(y) <= VITALS.y) n++;
  });
  return sw.length ? n / sw.length : 0;
};

const pct = (v: number) => `${Math.round(v * 100)}%`.padStart(5);
const rows: Array<{ pos: string; mode: Mode; rates: number[] }> = [];
const cache = new Map<string, Array<{ x: number; y: number }>>();
const started = Date.now();
for (const mode of ['pause', 'hold'] as const)
  for (const st of STANCES)
    for (const su of SUPPORTS[st]) {
      const sw = samples(st, su, mode);
      cache.set(`${mode}:${st}:${su}`, sw);
      rows.push({ pos: `${st}, ${su}`, mode, rates: RANGES.map((r) => hitRate(sw, r)) });
    }

console.log(`Shot balance: vitals hit chance, adult deer broadside, a clean squeeze (${SEEDS} bodies per position, ${((Date.now() - started) / 1000).toFixed(1)} s)`);
console.log(`Ethical range limits (the clean-shot check): ${STANCES.map((st) => SUPPORTS[st].map((su) => `${st} ${su} ${ethicalRange(st, su)} m`).join(', ')).join('; ')}`);
for (const mode of ['pause', 'hold'] as const) {
  console.log(`\n${mode === 'pause' ? 'In the natural pause' : 'In the first 3 s of a held breath'}`);
  console.log(`${'position'.padEnd(22)}${RANGES.map((r) => `${r} m`.padStart(7)).join('')}`);
  for (const r of rows.filter((x) => x.mode === mode)) console.log(`${r.pos.padEnd(22)}${r.rates.map((v) => pct(v).padStart(7)).join('')}`);
}

// The AI spotter's wind call: each reliability strays by a normal error (mrad, before gustiness).
console.log('\nWith the AI spotter\'s wind hold (prone on a pack, 300 m; error from RELIABILITY, calm air):');
const rng = new Rng(4242);
const normal = () => Math.sqrt(-2 * Math.log(Math.max(1e-9, rng.next()))) * Math.cos(2 * Math.PI * rng.next());
const pack = cache.get('pause:prone:pack') ?? [];
const spotter: Record<string, number> = {};
for (const [k, r] of Object.entries(RELIABILITY)) {
  const errs = pack.map(() => normal() * r.wind);
  spotter[k] = hitRate(pack, 300, (i) => errs[i] ?? 0);
  console.log(`  ${k.padEnd(8)}${pct(spotter[k] ?? 0)}`);
}

// Design checks (the balance targets for the beta; change them here, with a CHANGELOG note, when the beta says so).
const rate = (pos: string, range: number, mode: Mode = 'pause') => rows.find((r) => r.pos === pos && r.mode === mode)?.rates[RANGES.indexOf(range)] ?? 0;
const checks: Array<[string, boolean]> = [
  ['Prone on a loaded bipod at 300 m: nearly always (≥ 90%)', rate('prone, bipod-loaded', 300) >= 0.9],
  ['Prone on a pack at 300 m: usually (≥ 70%)', rate('prone, pack', 300) >= 0.7],
  ['Standing on sticks at 150–200 m is a fair shot (≥ 50% at 200 m)', rate('standing, sticks', 200) >= 0.5],
  ['Standing unsupported at 200 m is a poor choice (≤ 50%)', rate('standing, none', 200) <= 0.5],
  ['Standing unsupported at 400 m: almost never (≤ 20%)', rate('standing, none', 400) <= 0.2],
  ['Any support beats none in the same stance, at every range', STANCES.every((st) => SUPPORTS[st].filter((s) => s !== 'none').every((su) => RANGES.every((r) => rate(`${st}, ${su}`, r) >= rate(`${st}, none`, r))))],
  ['Prone beats standing unsupported at every range', RANGES.every((r) => rate('prone, none', r) > rate('standing, none', r))],
  ['Inside every position\'s ethical range, a clean break in the pause is nearly sure (≥ 90%)', STANCES.every((st) => SUPPORTS[st].every((su) => RANGES.filter((r) => r <= ethicalRange(st, su)).every((r) => rate(`${st}, ${su}`, r) >= 0.9)))],
  ['Holding the breath helps standing unsupported at 200 m', rate('standing, none', 200, 'hold') > rate('standing, none', 200)],
  ['A steady spotter beats a shaky one', (spotter.steady ?? 0) > (spotter.shaky ?? 0)],
];
console.log('');
let failed = 0;
for (const [what, ok] of checks) {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failed++;
}
process.exit(failed ? 1 : 0);
