/**
 * Save fixtures from every save version (plan part 7.5, Gate 7: "the save survives every migration path").
 *   npm run fixtures
 * For each save version, the source of its last commit (just before the next version, or HEAD) is unpacked to a temporary folder and
 * that version's own code writes a save: a new save with a name, settings and play in it (a lesson, a
 * contract, a data book row, a season where the version has seasons), normalised by its own loader so the
 * file is exactly what that version stored. The files go to tests/fixtures/saves/vN.json and are committed;
 * tests/migrations.test.ts loads every one with today's code. Run it again when SAVE_VERSION changes.
 */
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve('.');
const OUT = join(ROOT, 'tests/fixtures/saves');
mkdirSync(OUT, { recursive: true });
const sh = (cmd: string, cwd = ROOT) => execSync(cmd, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

const commits = sh(`git log --format=%H -G"SAVE_VERSION = [0-9]+" -- src/core/save.ts`).split('\n').filter(Boolean);
const work = mkdtempSync(join(tmpdir(), 'rw-fixtures-'));
const seen = new Set<number>();
try {
  // Each version's last state: the commit before the next version came in (HEAD for the current one).
  for (const [i, intro] of commits.entries()) {
    const c = i === 0 ? sh('git rev-parse HEAD') : sh(`git rev-parse ${commits[i - 1]}^`);
    const v = Number(/SAVE_VERSION = (\d+)/.exec(sh(`git show ${c}:src/core/save.ts`))?.[1]);
    if (v !== Number(/SAVE_VERSION = (\d+)/.exec(sh(`git show ${intro}:src/core/save.ts`))?.[1])) throw new Error(`${c.slice(0, 7)}: expected the version from ${intro.slice(0, 7)}`);
    if (!v || seen.has(v)) continue;
    seen.add(v);
    const dir = join(work, `v${v}`);
    mkdirSync(dir);
    sh(`git archive ${c} src | tar -x -C ${dir}`);
    const has = (p: string) => existsSync(join(dir, p));
    const script = `
import * as S from './src/core/save';
${has('src/sim/season.ts') ? "import * as Season from './src/sim/season';" : 'const Season = null;'}
${has('src/sim/databook.ts') ? "import * as Book from './src/sim/databook';" : 'const Book = null;'}
const at = new Date('2026-12-01T09:00:00.000Z');
const s: any = S.newSave(at);
s.profile.name = 'Fixture v${v}';
s.settings.assist = 'purist';
s.settings.quality = 'low';
s.settings.reducedMotion = true;
s.stats.sessions = ${v + 3};
if (Array.isArray(s.academy)) s.academy.push('trigger');
if (Array.isArray(s.contracts)) s.contracts.push({ id: 'c-fixture', title: 'Pine Ridge: thin the deer', at: at.toISOString(), grade: 'B', score: 78, filled: 1, allowed: 2, violations: ['protected class'] });
if (Book && s.dataBook && typeof (Book as any).recordHit === 'function') s.dataBook = (Book as any).recordHit(s.dataBook, 'heron', 300, 2.4, 0.6, 3, at);
if (Season && 'season' in s && typeof (Season as any).newSeasonState === 'function') s.season = (Season as any).newSeasonState(4242);
const r: any = S.deserialize(JSON.stringify(s));
if (!r.ok) throw new Error('v${v}: its own loader refused the fixture: ' + r.reason);
process.stdout.write(S.serialize(r.save));
`;
    writeFileSync(join(dir, 'capture.ts'), script);
    const json = sh(`npx vite-node --root ${dir} ${join(dir, 'capture.ts')}`);
    const parsed = JSON.parse(json) as { version: number };
    if (parsed.version !== v) throw new Error(`v${v}: wrote version ${parsed.version}`);
    writeFileSync(join(OUT, `v${v}.json`), `${JSON.stringify(parsed, null, 1)}\n`);
    console.log(`v${v}  ${c.slice(0, 7)}  ${json.length} bytes`);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
