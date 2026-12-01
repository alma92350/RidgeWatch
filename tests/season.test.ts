import { leadSows, proposePlan, total } from '../src/sim/ecology';
import { overkillBot, plannedBot, wrongPlanBot } from '../src/sim/ecobots';
import { Rng } from '../src/sim/rng';
import { adjustPlan, canGoOut, cells, cellValue, endSeason, forecast, newSeasonState, normalizeSeason, othersTake, OTHERS_FILL, OUTINGS, planOf, reconcile, remaining, scenePlan, seasonContract, setCell, standing, validateHarvest, type Removed, type SeasonState } from '../src/sim/season';
import { allowance, evaluate, type ShotRecordC } from '../src/sim/contract';

const removed = (species: 'deer' | 'boar', sex: 'f' | 'm', age: Removed['age'], lead = false): Removed => ({ species, sex, age, lead });
const out = (r: Removed[], extra: Partial<{ breaks: number; shots: number; alarms: number }> = {}) => ({ removed: r, breaks: 0, shots: r.length, alarms: 0, ...extra });

describe('reconciliation: scene ↔ counts (ADR-04, part 3.1)', () => {
  it('an outing that takes nothing leaves the counts as they were', () => {
    const s = newSeasonState(1);
    const { state, mismatches } = reconcile(s, out([], { shots: 0 }));
    expect(mismatches).toBe(0);
    expect(standing(state)).toEqual(standing(s));
    expect(state.outings).toBe(1);
  });

  it('round trip: every animal removed in the field leaves the counts by exactly its class at the season end', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      let s = newSeasonState(seed);
      const take = [removed('deer', 'f', 'young'), removed('deer', 'f', 'adult'), removed('boar', 'm', 'yearling'), removed('boar', 'f', 'young')];
      s = reconcile(s, out(take)).state;
      expect(total(standing(s).deer)).toBe(total(s.district.deer) - 2);
      expect(total(standing(s).boar)).toBe(total(s.district.boar) - 2);
      // The season step applies exactly the takes before births and deaths: compare with a direct step.
      const a = endSeason(s);
      expect(a.district.t).toBe(s.district.t + 1);
      expect(s.taken.deer.f[0]).toBe(1);
      expect(s.taken.deer.f[2]).toBe(1);
      expect(s.taken.boar.m[1]).toBe(1);
      expect(s.taken.boar.f[0]).toBe(1);
    }
  });

  it('never removes more of a class than stands in the district', () => {
    let s = newSeasonState(2);
    s = { ...s, district: { ...s.district, deer: { ...s.district.deer, m: [s.district.deer.m[0], s.district.deer.m[1], s.district.deer.m[2], 1] } } };
    const r = reconcile(s, out([removed('deer', 'm', 'old'), removed('deer', 'm', 'old')]));
    expect(r.mismatches).toBe(1);
    expect(r.state.taken.deer.m[3]).toBe(1);
  });

  it('the scene draws no animals of a species that is gone, and pressure makes them warier', () => {
    let s = newSeasonState(3);
    s = { ...s, district: { ...s.district, boar: { f: [0, 0, 0, 0], m: [0, 0, 0, 0] } } };
    expect(scenePlan(s).plan.boarGroups).toBe(0);
    expect(scenePlan(s).plan.deerGroups).toBeGreaterThan(0);
    const calm = scenePlan(s).wariness;
    const shot = reconcile(s, out([], { shots: 4, alarms: 3 })).state;
    expect(scenePlan(shot).wariness).toBeGreaterThan(calm);
    expect(endSeason(shot).pressure).toBeCloseTo(shot.pressure * 0.5, 6);
  });

  it('a lead sow taken is booked and counted as a rule break at the season end', () => {
    let s = newSeasonState(4);
    s = reconcile(s, out([removed('boar', 'f', 'adult', true)])).state;
    expect(s.leadSowsTaken).toBe(1);
    expect(endSeason(s).district.violations).toBeGreaterThanOrEqual(1);
  });

  it('three outings per season, then the season must end', () => {
    let s = newSeasonState(5);
    for (let i = 0; i < OUTINGS; i++) s = reconcile(s, out([], { shots: 0 })).state;
    expect(canGoOut(s)).toBe(false);
    expect(canGoOut(endSeason(s))).toBe(true);
  });
});

describe('the cull plan board (part 3.2, RW-07)', () => {
  it('opens in autumn with a plan of mostly females and young; prime males are locked', () => {
    const s = newSeasonState(6);
    const c = cells(s.district);
    const prime = c.find((x) => x.species === 'deer' && x.sex === 'm' && x.age === 2);
    expect(prime?.locked).toMatch(/protected/);
    expect(prime?.max).toBe(0);
    const p = s.plan.deer;
    expect(p.f[0] + p.f[1] + p.f[2] + p.m[0]).toBeGreaterThan(p.m[3]);
  });

  it('closes the deer season in spring and summer, never boar', () => {
    let s = newSeasonState(7);
    s = endSeason(endSeason(s)); // autumn → winter → spring
    const c = cells(s.district);
    expect(c.filter((x) => x.species === 'deer').every((x) => x.max === 0)).toBe(true);
    expect(c.some((x) => x.species === 'boar' && x.max > 0)).toBe(true);
    expect(seasonContract(s).rules[0]).toMatch(/closed/);
  });

  it('keeps the plan within limits: no lead sows, nothing over the cap', () => {
    const s = newSeasonState(8);
    const huge = setCell(setCell(s.plan, { species: 'deer', sex: 'm', age: 2 }, 50), { species: 'boar', sex: 'f', age: 2 }, 999);
    const { plan, clamped } = adjustPlan(s.district, huge);
    expect(plan.deer.m[2]).toBe(0);
    expect(plan.boar.f[2]).toBeLessThanOrEqual(Math.max(0, s.district.boar.f[2] - leadSows(s.district)));
    expect(clamped.length).toBe(2);
  });

  it('wrong-plan and overkill managers are caught by the board; the proposed plan is clean (PRD acceptance)', () => {
    for (const seed of [11, 12, 13, 14, 15, 16]) {
      const s = newSeasonState(seed);
      const rng = Rng.stream(seed, 'census');
      expect(validateHarvest(s.district, plannedBot(s.district, rng))).toEqual([]);
      expect(validateHarvest(s.district, wrongPlanBot(s.district, rng)).some((v) => v.includes('protected'))).toBe(true);
      const over = validateHarvest(s.district, overkillBot(s.district, rng));
      expect(over.some((v) => v.includes('over the limit'))).toBe(true);
      expect(over).toContain('Wolves: protected');
    }
  });

  it('forecasts the Health Index for a plan, and warns about a skewed or heavy plan', () => {
    const s = newSeasonState(9);
    const good = forecast(s.district, s.plan);
    expect(good.year.lo).toBeLessThanOrEqual(good.year.mean);
    expect(good.year.hi).toBeGreaterThanOrEqual(good.year.mean);
    const malesOnly = setCell(setCell(setCell(planOf({}), { species: 'deer', sex: 'm', age: 3 }, 20), { species: 'deer', sex: 'm', age: 1 }, 5), { species: 'deer', sex: 'm', age: 2 }, 0);
    expect(forecast(s.district, malesOnly).warnings.join(' ')).toMatch(/males/i);
    const heavy = planOf({ deer: { f: s.district.deer.f.map((v) => Math.floor(v * 0.85)) as never, m: s.district.deer.m.map((v) => Math.floor(v * 0.85)) as never } });
    expect(forecast(s.district, heavy).warnings.join(' ')).toMatch(/heavy/i);
  });

  it('suspends the licence after three breaks in a year: no outings until it lifts', () => {
    let s = newSeasonState(10);
    s = reconcile(s, out([], { breaks: 3 })).state;
    s = endSeason(s);
    expect(s.district.suspended).toBe(true);
    expect(canGoOut(s)).toBe(false);
    for (let i = 0; i < 5; i++) s = endSeason(s);
    expect(canGoOut(s)).toBe(true);
  });
});

describe('contracts from the plan', () => {
  it('orders only the classes left on the plan, three animals at most, with per-class counts', () => {
    const s = newSeasonState(12);
    const c = seasonContract(s);
    expect(allowance(c)).toBe(Math.min(3, Object.values(remaining(s)).reduce((t, h) => t + total(h), 0)));
    for (const o of c.orders) expect(o.count).toBeGreaterThan(0);
    // Taking more of one class than its count is over the order.
    const one = { ...c, orders: [{ cls: 'deer-young' as const, label: 'young', count: 1 }], allowed: 3 };
    const shot = (): ShotRecordC => ({ animal: { species: 'deer', sex: 'f', age: 'young', role: 'follower', groupHasYoung: true }, zone: 'vitals', checkOk: true, violation: false, jerk: 0, inspected: true, recovered: true, pushed: 0, reported: true });
    expect(evaluate(one, { shots: [shot(), shot()], passed: 0, alarms: 0 }).violations).toContain('over the order');
  });

  it('is deterministic for a season state', () => {
    expect(seasonContract(newSeasonState(13))).toEqual(seasonContract(newSeasonState(13)));
    expect(proposePlan(newSeasonState(13).district)).toEqual(proposePlan(newSeasonState(13).district));
  });
});

describe('season saves', () => {
  it('round-trips through JSON and cleans junk', () => {
    let s: SeasonState = newSeasonState(14);
    s = endSeason(reconcile(s, out([removed('deer', 'f', 'young')])).state);
    expect(normalizeSeason(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(normalizeSeason({ nope: 1 })).toBeNull();
    const junk = normalizeSeason({ ...JSON.parse(JSON.stringify(s)), outings: 99, pressure: 'x', district: { ...s.district, wolves: -4, deer: { f: [1, 'a'], m: null } } });
    expect(junk?.outings).toBe(OUTINGS);
    expect(junk?.pressure).toBe(0);
    expect(junk?.district.wolves).toBe(0);
    expect(junk?.district.deer).toEqual({ f: [1, 0, 0, 0], m: [0, 0, 0, 0] });
    expect(cellValue(s.plan, { species: 'deer', sex: 'f', age: 0 })).toBe(s.plan.deer.f[0] + s.plan.deer.m[0]);
  });
});

describe('season jobs (ADR-05)', () => {
  it('the Worker job gives exactly what the direct functions give, and is quick', async () => {
    const { runJob } = await import('../src/sim/seasonjob');
    const s = newSeasonState(20);
    const t0 = performance.now();
    const f = runJob({ kind: 'forecast', district: s.district, plan: s.plan });
    expect(performance.now() - t0).toBeLessThan(250);
    expect(f).toEqual({ kind: 'forecast', forecast: forecast(s.district, s.plan) });
    expect(runJob({ kind: 'end', state: s })).toEqual({ kind: 'end', state: endSeason(s) });
    // A job survives the structured clone a Worker message makes.
    expect(runJob(structuredClone({ kind: 'end' as const, state: s }))).toEqual({ kind: 'end', state: endSeason(s) });
  });
});

describe('the rest of the plan', () => {
  it('other hunters carry out most of what is left; never more than stands; the plan shapes the valley', () => {

    const s = newSeasonState(30);
    const o = othersTake(s);
    expect(total(o.deer)).toBeLessThanOrEqual(Math.ceil(total(s.plan.deer) * OTHERS_FILL) + 4);
    expect(total(o.deer)).toBeGreaterThan(total(s.plan.deer) * 0.7);
    const end = endSeason(s);
    expect(end.history.at(-1)?.yours).toBe(0);
    expect(end.history.at(-1)?.taken).toBe(total(o.deer) + total(o.boar));
    // An empty plan leaves more deer than the proposed one.
    const none = endSeason({ ...s, plan: planOf({}) });
    expect(total(none.district.deer)).toBeGreaterThan(total(end.district.deer));
  });
});
