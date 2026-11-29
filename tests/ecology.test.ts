import { health, leadSows, newDistrict, proposePlan, stepSeason, total, deerK, type District } from '../src/sim/ecology';
import { leadSowBot, noneBot, overkillBot, plannedBot, runBot, wrongPlanBot, type Bot } from '../src/sim/ecobots';

// PRD "Balance and acceptance tests" (spike C). The unit tests run 120 seeds; `npm run ecology` runs 1,000.
const SEEDS = Array.from({ length: 120 }, (_, i) => i + 1);
const share = (pass: (seed: number) => boolean): number => SEEDS.filter(pass).length / SEEDS.length;
const year2 = (bot: Bot, seed: number) => {
  let impact = 0;
  let dens = 0;
  runBot(seed, bot, 8, undefined, (d) => {
    if (d.t > 4) {
      impact += d.impact / 4;
      dens += total(d.deer) / deerK(d) / 4;
    }
  });
  return { impact, dens };
};

describe('ecology v0: determinism and rules', () => {
  it('replays exactly from a seed and differs between seeds', () => {
    const a = runBot(5, plannedBot, 40);
    const b = runBot(5, plannedBot, 40);
    const c = runBot(6, plannedBot, 40);
    expect(a).toEqual(b);
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(c));
  });

  it('never changes the district it is given', () => {
    const d = newDistrict(1);
    const before = JSON.stringify(d);
    stepSeason(d, { deer: { f: [5, 5, 5, 5] } });
    expect(JSON.stringify(d)).toBe(before);
  });

  it('proposes a cull by class: mostly females and young, never lead sows, no adult females with dependent young', () => {
    let d: District = newDistrict(2);
    d = stepSeason(stepSeason(d)); // spring, summer → now autumn
    const p = proposePlan(d);
    const f = p.deer?.f ?? [0, 0, 0, 0];
    const m = p.deer?.m ?? [0, 0, 0, 0];
    const females = f[0] + f[1] + f[2];
    expect(females + m[0]).toBeGreaterThan((m[2] ?? 0) + (m[3] ?? 0));
    expect(m[2]).toBe(0); // prime adult males protected
    expect(p.boar?.f?.[2] ?? 0).toBeLessThanOrEqual(Math.max(0, d.boar.f[2] - leadSows(d)));
    const spring = newDistrict(3); // t = 0 is spring: no deer cull
    expect(total({ f: (proposePlan(spring).deer?.f ?? [0, 0, 0, 0]) as never, m: (proposePlan(spring).deer?.m ?? [0, 0, 0, 0]) as never })).toBe(0);
  });

  it('counts violations and suspends the licence for a year after three', () => {
    let d = newDistrict(4);
    d = stepSeason(d, { wolves: 1, leadSows: 1, boar: { f: [0, 0, 1, 0] } });
    expect(d.violations).toBe(2);
    d = stepSeason(d, { wolves: 1 });
    expect(d.suspended).toBe(true);
    for (let i = 0; i < 5; i++) d = stepSeason(d);
    expect(d.suspended).toBe(false);
  });

  it('explains the biggest problem in words', () => {
    const d = runBot(7, noneBot, 12);
    expect(health(d).cause.length).toBeGreaterThan(5);
    expect(['Collapsing', 'Strained']).toContain(health(d).rank);
  });
});

describe('ecology v0: acceptance tests (PRD)', () => {
  it('planned management keeps the district Stable or Thriving after year 2, over 200 seasons', () => {
    expect(
      share((s) => {
        let ok = true;
        runBot(s, plannedBot, 200, undefined, (d) => {
          if (d.t > 8 && health(d).index < 55) ok = false;
        });
        return ok;
      }),
    ).toBe(1);
  });

  it('culling only adult males fails: year-2 browse impact above threshold, and worse than the plan', () => {
    expect(share((s) => year2(wrongPlanBot, s).impact > 0.95)).toBeGreaterThanOrEqual(0.9);
    expect(share((s) => year2(plannedBot, s).impact > 0.95)).toBeLessThanOrEqual(0.2);
    expect(share((s) => year2(wrongPlanBot, s).impact > year2(plannedBot, s).impact)).toBeGreaterThanOrEqual(0.95);
  });

  it('no management: a district with boar falls to Strained or Collapsing within 12 seasons', () => {
    expect(
      share((s) => {
        let hit = false;
        runBot(s, noneBot, 12, undefined, (d) => {
          if (['Strained', 'Collapsing'].includes(health(d).rank)) hit = true;
        });
        return hit;
      }),
    ).toBe(1);
  });

  it('overkill collapses a district within 8 seasons, and the licence is suspended', () => {
    expect(
      share((s) => {
        let hit = false;
        runBot(s, overkillBot, 8, undefined, (d) => {
          if (health(d).rank === 'Collapsing') hit = true;
        }, true);
        return hit;
      }),
    ).toBe(1);
    expect(
      share((s) => {
        let suspended = false;
        runBot(s, overkillBot, 8, undefined, (d) => {
          suspended ||= d.suspended;
        });
        return suspended;
      }),
    ).toBe(1);
  });

  it('taking lead sows raises boar damage and breeding against a plan that protects them (≥ 80% of seeds)', () => {
    expect(
      share((s) => {
        let impactA = 0;
        let impactB = 0;
        let youngA = 0;
        let youngB = 0;
        runBot(s, plannedBot, 12, undefined, (d) => {
          impactA += d.impact;
          youngA += d.boar.f[0] + d.boar.m[0];
        });
        runBot(s, leadSowBot, 12, undefined, (d) => {
          impactB += d.impact;
          youngB += d.boar.f[0] + d.boar.m[0];
        }, true);
        return impactB > impactA && youngB > youngA;
      }),
    ).toBeGreaterThanOrEqual(0.8);
  });
});
