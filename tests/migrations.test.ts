/**
 * The migration matrix (plan part 7.5, Gate 7): a save written by every save version's own code
 * (tests/fixtures/saves, made by `npm run fixtures`) loads with today's code, keeps the player's choices and
 * play, survives a round trip and an export, and plays on: a migrated season still runs.
 */
// Node's file functions (the project has no Node type declarations; the tests run in Node).
// @ts-ignore
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { betaStats } from '../src/core/betastats';
import { deserialize, exportText, importText, SAVE_VERSION, serialize } from '../src/core/save';
import { endSeason, forecast, remaining, scenePlan } from '../src/sim/season';

const DIR = new URL('./fixtures/saves/', import.meta.url);
const files: string[] = (readdirSync(DIR) as string[])
  .filter((f: string) => /^v\d+\.json$/.test(f))
  .sort((a: string, b: string) => Number(a.slice(1, -5)) - Number(b.slice(1, -5)));

describe('the save migration matrix (plan part 7.5)', () => {
  it('has a fixture from every save version, v1 to today (run `npm run fixtures` after a bump)', () => {
    expect(files.map((f) => Number(f.slice(1, -5)))).toEqual(Array.from({ length: SAVE_VERSION }, (_, i) => i + 1));
  });

  for (const f of files) {
    const text = readFileSync(new URL(f, DIR), 'utf8') as string;
    const old = JSON.parse(text) as Record<string, unknown> & { version: number };
    it(`a v${old.version} save loads, keeps what the player did and plays on`, () => {
      const r = deserialize(text);
      if (!r.ok) throw new Error(`v${old.version}: ${r.reason}`);
      const s = r.save;
      expect(s.version).toBe(SAVE_VERSION);
      expect(s.profile.name).toBe(`Fixture v${old.version}`);
      expect(s.settings.assist).toBe('purist');
      expect(s.settings.quality).toBe('low');
      expect(s.stats.sessions).toBe(old.version + 3);
      expect(s.createdAt).toBe(old.createdAt);
      if (Array.isArray(old.academy)) expect(s.academy).toEqual(old.academy);
      if (Array.isArray(old.contracts)) expect(s.contracts.map((c) => [c.id, c.grade, c.score])).toEqual([['c-fixture', 'B', 78]]);
      if (old.dataBook && Object.keys(old.dataBook).length) expect(Object.keys(s.dataBook.heron?.rows ?? {}).length).toBeGreaterThan(0);
      if (old.season) {
        const season = s.season;
        if (!season) throw new Error(`v${old.version}: the season was lost`);
        // Plays on with today's rules.
        expect(scenePlan(season).plan).toBeTruthy();
        expect(Object.keys(remaining(season)).length).toBeGreaterThan(0);
        expect(forecast(season.district, season.plan, 2)).toBeTruthy();
        expect(endSeason(season).history.length).toBe(season.history.length + 1);
      }
      // A round trip changes nothing, an export reads back, and the beta stats can be made.
      const again = deserialize(serialize(s));
      expect(again.ok && again.save).toEqual(s);
      const imported = importText(exportText(s));
      expect(imported.ok && imported.save.profile.name).toBe(s.profile.name);
      expect(betaStats(s, '1.0.0', 'pc').saveVersion).toBe(SAVE_VERSION);
    });
  }
});
