import { health, stepSeason, newDistrict } from '../src/sim/ecology';
import { noneBot, plannedBot, runBot } from '../src/sim/ecobots';
import { causeLines, WEIGHTS, zoneShades } from '../src/sim/report';
import { record } from '../src/sim/season';

describe('season report: why the valley changed (part 3.4)', () => {
  it('the cause lines add up to the change in the Health Index (when nothing caps it)', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const a = runBot(seed, plannedBot, 6);
      const b = stepSeason(a, plannedBot(a, { next: () => 0.5, range: (lo: number, hi: number) => (lo + hi) / 2 } as never));
      const sum = causeLines(a, b).reduce((t, l) => t + l.points, 0);
      expect(Math.abs(sum - (health(b).index - health(a).index))).toBeLessThanOrEqual(4); // rounding per part
    }
  });

  it('names the biggest cause first, with the numbers in words', () => {
    const a = runBot(9, noneBot, 6);
    const b = stepSeason(a);
    const lines = causeLines(a, b);
    for (let i = 1; i < lines.length; i++) expect(Math.abs(lines[i - 1]!.points)).toBeGreaterThanOrEqual(Math.abs(lines[i]!.points));
    for (const l of lines) expect(l.text).toMatch(/\d/);
    expect(Object.values(WEIGHTS).reduce((t, w) => t + w, 0)).toBeCloseTo(1, 6);
  });

  it('shades the map: an overgrazed valley shows damaged woods; a managed one does not', () => {
    const wild = record(runBot(10, noneBot, 16), 0, 0);
    const kept = record(runBot(10, plannedBot, 16), 0, 0);
    expect(zoneShades(wild)[0]).toBeGreaterThan(zoneShades(kept)[0]!);
    for (const z of [...zoneShades(wild), ...zoneShades(record(newDistrict(1), 0, 0))]) {
      expect(z).toBeGreaterThanOrEqual(0);
      expect(z).toBeLessThanOrEqual(1);
    }
  });
});
