import { activeMethods, methodsCost, takeCensus, type Method } from '../src/sim/census';
import { total } from '../src/sim/ecology';
import { plannedBot, runBot } from '../src/sim/ecobots';

/** Seasons from planned management across seeds, each with a census. */
function coverage(methods: Method[], collared = 0): { deer: number; boar: number; width: number; impact: number } {
  let n = 0;
  let deer = 0;
  let boar = 0;
  let width = 0;
  let impact = 0;
  for (let seed = 1; seed <= 60; seed++) {
    runBot(seed, plannedBot, 12, undefined, (d) => {
      const nD = total(d.deer);
      const c = takeCensus(d, methods, { deer: nD * collared, boar: 0 });
      n++;
      if (c.deer.lo <= nD && nD <= c.deer.hi) deer++;
      if (c.boar.lo <= total(d.boar) && total(d.boar) <= c.boar.hi) boar++;
      if (c.impactBand[0] <= d.impact + 1e-9 && d.impact <= c.impactBand[1] + 1e-9) impact++;
      width += (c.deer.hi - c.deer.lo) / Math.max(1, nD);
    });
  }
  return { deer: deer / n, boar: boar / n, width: width / n, impact: impact / n };
}

describe('census as an estimate (part 3.3, RW-33)', () => {
  it('the bands contain the true count in at least 90% of seasons, whatever the methods (plan gate)', () => {
    for (const m of [['transect'], ['transect', 'dung'], ['transect', 'dung', 'camera', 'returns']] as Method[][]) {
      const c = coverage(m);
      expect(c.deer, `deer ${m}`).toBeGreaterThanOrEqual(0.9);
      expect(c.boar, `boar ${m}`).toBeGreaterThanOrEqual(0.9);
      expect(c.impact, `impact ${m}`).toBeGreaterThanOrEqual(0.9);
    }
  });

  it('better methods narrow the band; collars narrow it further', () => {
    const one = coverage(['transect']).width;
    const all = coverage(['transect', 'dung', 'camera', 'returns']).width;
    const collared = coverage(['transect', 'dung', 'camera', 'returns'], 0.4).width;
    expect(all).toBeLessThan(one * 0.7);
    expect(collared).toBeLessThan(all);
  });

  it('runs transects always, returns after a real cull, and charges only for paid methods', () => {
    expect(activeMethods([], 0)).toEqual(['transect']);
    expect(activeMethods(['camera'], 30)).toEqual(['transect', 'returns', 'camera']);
    expect(methodsCost(['dung', 'camera'])).toBe(30);
  });

  it('is the same for the same district and season', () => {
    const d = runBot(3, plannedBot, 6);
    expect(takeCensus(d, ['transect', 'dung'])).toEqual(takeCensus(d, ['transect', 'dung']));
  });
});
