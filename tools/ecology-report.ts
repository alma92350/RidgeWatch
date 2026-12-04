/**
 * Headless ecology report (spike C, docs/DEVELOPMENT-PLAN.md part 0.4).
 *   npm run ecology            → runs the PRD acceptance tests on 1,000 seeds and prints the results
 *   npm run ecology -- --chart → also writes docs/spikes/ecology-50-seasons.svg (one valley, four managers)
 *   npm run ecology -- --check → exits 1 when a row misses its target (CI runs 100 seeds; a weekly run 1,000)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { deerK, health, total, type District } from '../src/sim/ecology';
import { leadSowBot, noneBot, overkillBot, plannedBot, runBot, wrongPlanBot, type Bot } from '../src/sim/ecobots';

const N = Number(process.env.SEEDS ?? 1000);
const seeds = Array.from({ length: N }, (_, i) => i + 1);
const pct = (k: number) => `${((100 * k) / N).toFixed(1)}%`;
const count = (f: (s: number) => boolean) => seeds.filter(f).length;

function year2Impact(bot: Bot, s: number): number {
  let v = 0;
  runBot(s, bot, 8, undefined, (d) => {
    if (d.t > 4) v += d.impact / 4;
  });
  return v;
}

const started = Date.now();
let worst = 100;
const planned = count((s) => {
  let ok = true;
  runBot(s, plannedBot, 200, undefined, (d) => {
    if (d.t > 8) {
      worst = Math.min(worst, health(d).index);
      if (health(d).index < 55) ok = false;
    }
  });
  return ok;
});
/** [what, result, target text, minimum share of seeds that must pass]. */
const rows: Array<[string, string, string, number]> = [
  ['Planned management: Stable or Thriving after year 2, 200 seasons', pct(planned), `all seeds (worst index ${worst})`, 1],
  ['Adult males only: year-2 impact above threshold', pct(count((s) => year2Impact(wrongPlanBot, s) > 0.95)), '≥ 90%', 0.9],
  ['Adult males only: worse than the plan in year 2', pct(count((s) => year2Impact(wrongPlanBot, s) > year2Impact(plannedBot, s))), '≥ 95%', 0.95],
  ['No management: Strained or Collapsing within 12 seasons', pct(count((s) => {
    let hit = false;
    runBot(s, noneBot, 12, undefined, (d) => (hit ||= ['Strained', 'Collapsing'].includes(health(d).rank)));
    return hit;
  })), 'all seeds', 1],
  ['Overkill: Collapsing within 8 seasons (unchecked)', pct(count((s) => {
    let hit = false;
    runBot(s, overkillBot, 8, undefined, (d) => (hit ||= health(d).rank === 'Collapsing'), true);
    return hit;
  })), 'all seeds', 1],
  ['Lead sows taken: more damage and breeding than protecting them', pct(count((s) => {
    let a = 0;
    let b = 0;
    let ya = 0;
    let yb = 0;
    runBot(s, plannedBot, 12, undefined, (d) => ((a += d.impact), (ya += d.boar.f[0] + d.boar.m[0])));
    runBot(s, leadSowBot, 12, undefined, (d) => ((b += d.impact), (yb += d.boar.f[0] + d.boar.m[0])), true);
    return b > a && yb > ya;
  })), '≥ 80%', 0.8],
];
console.log(`Ecology acceptance tests on ${N} seeds (${((Date.now() - started) / 1000).toFixed(1)} s)\n`);
let missed = 0;
for (const [what, got, want, min] of rows) {
  const ok = Number.parseFloat(got) / 100 >= min - 1e-9;
  if (!ok) missed++;
  console.log(`${ok ? 'ok  ' : 'MISS'} ${got.padStart(7)}  ${what}  (target: ${want})`);
}
if (process.argv.includes('--check') && missed) {
  console.log(`\n${missed} target(s) missed`);
  process.exitCode = 1;
}

if (process.argv.includes('--chart')) {
  const W = 960;
  const H = 220;
  const pad = 40;
  const series = (bot: Bot, f: (d: District) => number) => {
    const out: number[] = [];
    runBot(1, bot, 50, undefined, (d) => out.push(f(d)), bot === overkillBot);
    return out;
  };
  const managers: Array<[string, Bot, string]> = [
    ['Planned cull (sex and age)', plannedBot, '#2e7d32'],
    ['Adult males only', wrongPlanBot, '#ef6c00'],
    ['No management', noneBot, '#c62828'],
    ['Overkill (every animal seen)', overkillBot, '#6a1b9a'],
  ];
  const panel = (title: string, y0: number, f: (d: District) => number, max: number, unit: string) => {
    const x = (i: number) => pad + (i / 49) * (W - 2 * pad);
    const y = (v: number) => y0 + H - (Math.min(v, max) / max) * H;
    const lines = managers.map(([, bot, colour]) => `<polyline fill="none" stroke="${colour}" stroke-width="2.2" points="${series(bot, f).map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}"/>`).join('');
    const grid = [0, 0.25, 0.5, 0.75, 1].map((g) => `<line x1="${pad}" x2="${W - pad}" y1="${y(g * max)}" y2="${y(g * max)}" stroke="#ddd"/><text x="${pad - 6}" y="${y(g * max) + 4}" font-size="11" text-anchor="end" fill="#666">${Math.round(g * max)}${unit}</text>`).join('');
    const years = Array.from({ length: 13 }, (_, k) => `<text x="${x(k * 4)}" y="${y0 + H + 16}" font-size="11" text-anchor="middle" fill="#666">${k}</text>`).join('');
    return `<text x="${pad}" y="${y0 - 10}" font-size="15" font-weight="700" fill="#222">${title}</text>${grid}${years}${lines}`;
  };
  const legend = managers.map(([name, , colour], i) => `<rect x="${pad + i * 225}" y="18" width="14" height="14" fill="${colour}"/><text x="${pad + i * 225 + 20}" y="30" font-size="13" fill="#222">${name}</text>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${3 * (H + 70) + 60}" font-family="system-ui, sans-serif"><rect width="100%" height="100%" fill="#fff"/>${legend}
${panel('District Health Index (above 55 = Stable, above 75 = Thriving)', 80, (d) => health(d).index, 100, '')}
${panel('Deer, as % of what the habitat can carry', 80 + H + 70, (d) => (100 * total(d.deer)) / deerK(d), 150, '%')}
${panel('Invasive boar (count)', 80 + 2 * (H + 70), (d) => total(d.boar), 160, '')}
<text x="${W / 2}" y="${3 * (H + 70) + 50}" font-size="12" text-anchor="middle" fill="#666">Years (one valley, seed 1, 50 seasons). Gameplay simulation, not real biology.</text></svg>`;
  mkdirSync('docs/spikes', { recursive: true });
  writeFileSync('docs/spikes/ecology-50-seasons.svg', svg);
  console.log('\nwrote docs/spikes/ecology-50-seasons.svg');
}
