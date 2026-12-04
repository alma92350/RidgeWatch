/**
 * Beta stats aggregator (plan part 7.2): sums the stats files players attached to playtest issues.
 *   npm run beta-stats -- path/to/folder-or-files…
 * Reads every *.json that carries the beta-stats tag (others are skipped and named), and prints what the
 * balance pass needs: grades by assist tier, mean scores, the most common violations, season health and
 * the Daily Contract tries. Nothing is sent anywhere; the files hold no names, dates or codes.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { aggregate, STATS_TAG, type BetaStats } from '../src/core/betastats';

const args = process.argv.slice(2).filter((a) => a !== '--');
if (!args.length) {
  console.log('Usage: npm run beta-stats -- <folder or files>');
  process.exit(1);
}
const files: string[] = [];
for (const a of args) {
  if (statSync(a).isDirectory()) files.push(...readdirSync(a).filter((f) => f.endsWith('.json')).map((f) => join(a, f)));
  else files.push(a);
}
const stats: BetaStats[] = [];
for (const f of files) {
  try {
    const j = JSON.parse(readFileSync(f, 'utf8')) as BetaStats;
    if (j?.tag === STATS_TAG) stats.push(j);
    else console.log(`skipped (not a beta stats file): ${f}`);
  } catch {
    console.log(`skipped (not JSON): ${f}`);
  }
}
const r = aggregate(stats);
console.log(`\nBeta stats: ${r.files} file(s)\n`);
console.log(`Versions: ${Object.entries(r.versions).map(([k, v]) => `${k} ×${v}`).join(', ') || 'none'}`);
console.log(`Platforms: ${Object.entries(r.platforms).map(([k, v]) => `${k} ×${v}`).join(', ') || 'none'}`);
console.log(`\nContracts by assist tier (grade counts, mean score):`);
for (const [tier, t] of Object.entries(r.tiers)) console.log(`  ${tier.padEnd(9)} ${t.contracts} contract(s), mean ${t.meanScore}, grades ${['A', 'B', 'C', 'D', 'E'].map((g) => `${g}:${t.grades[g] ?? 0}`).join(' ')}`);
console.log(`\nMost common violations:`);
for (const [v, n] of r.violations.slice(0, 8)) console.log(`  ${String(n).padStart(4)}  ${v}`);
console.log(`\nSeasons: ${r.seasons} closed, final health mean ${r.meanHealth}; suspended districts ${r.suspended}`);
console.log(`Daily Contract: ${r.dailyDays} day(s) played, mean score ${r.dailyMeanScore}, mean tries ${r.dailyMeanTries}`);
