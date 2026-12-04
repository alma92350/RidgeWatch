/**
 * Load-time budgets (plan part 7.3): gzip sizes of what a first visit downloads before the menu shows, of
 * the 3D engine, and of the whole game (what the service worker caches at install). Run after a build:
 *   npm run build && npm run budget
 * Exits 1 when a budget is exceeded. Raise a budget only with a CHANGELOG note saying why.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const DIST = process.argv[2] ?? 'dist';
/** Budgets in kB, gzip. */
export const BUDGET = { initial: 75, three: 140, total: 330 };

const gz = (f: string) => gzipSync(readFileSync(f), { level: 9 }).length / 1024;
const html = readFileSync(join(DIST, 'index.html'), 'utf8');
// What the page asks for itself: its entry script, its stylesheet and the parts Vite preloads with it.
const refs = [...html.matchAll(/(?:src|href)="\.?\/?(assets\/[^"]+)"/g)].map((m) => m[1] as string);
const initial = gz(join(DIST, 'index.html')) + refs.reduce((t, f) => t + gz(join(DIST, f)), 0);
const assets = readdirSync(join(DIST, 'assets'));
const three = assets.filter((f) => f.startsWith('three-')).reduce((t, f) => t + gz(join(DIST, 'assets', f)), 0);
const total = gz(join(DIST, 'index.html')) + assets.reduce((t, f) => t + gz(join(DIST, 'assets', f)), 0);
const raw = assets.reduce((t, f) => t + statSync(join(DIST, 'assets', f)).size, 0) / 1024;

const rows: Array<[string, number, number]> = [
  [`First visit, before the menu (index.html + ${refs.length} file(s))`, initial, BUDGET.initial],
  ['The 3D engine (loaded with the first valley)', three, BUDGET.three],
  [`The whole game (${assets.length} files, ${Math.round(raw)} kB unzipped; the district packs are apart)`, total, BUDGET.total],
];
let over = 0;
console.log('Load budgets (gzip)\n');
for (const [what, kb, max] of rows) {
  const ok = kb <= max;
  if (!ok) over++;
  console.log(`${ok ? 'ok  ' : 'OVER'} ${kb.toFixed(1).padStart(6)} kB / ${max} kB  ${what}`);
}
process.exit(over ? 1 : 0);
