import { newDistrict, stepSeason, total } from '../src/sim/ecology';
import { endSeason, newSeasonState, reconcile, standing, toolContract, zeroPlan, type Removed } from '../src/sim/season';
import { dartOutcome, missingFromCollars, rightDose, TOOL_COST, type Purpose } from '../src/sim/tools';
import { takeCensus } from '../src/sim/census';

const deer = (sex: 'f' | 'm', age: Removed['age']) => ({ species: 'deer' as const, sex, age });
const dart = (purpose: Purpose, a: { species: 'deer' | 'boar'; sex: 'f' | 'm'; age: Removed['age'] }, extra: Partial<{ dose: 'S' | 'M' | 'L'; warm: boolean; roll: number }> = {}) => dartOutcome({ purpose, animal: a, dose: extra.dose ?? rightDose(a), warm: extra.warm ?? false, roll: extra.roll ?? 0.9 });

describe('the toolbox (part 3.5, RW-10)', () => {
  it('invasive animals cannot be relocated (plan gate)', () => {
    for (const age of ['young', 'yearling', 'adult', 'old'] as const) for (const sex of ['f', 'm'] as const) expect(dart('relocate', { species: 'boar', sex, age }).result).toBe('refused');
    expect(dart('relocate', deer('f', 'adult')).result).toBe('relocated');
  });

  it('the dose must match the weight; warm days put relocation at risk', () => {
    expect(rightDose(deer('f', 'young'))).toBe('S');
    expect(rightDose(deer('f', 'adult'))).toBe('M');
    expect(rightDose(deer('m', 'adult'))).toBe('L');
    expect(dart('collar', deer('f', 'adult'), { dose: 'S' }).result).toBe('ran off');
    const over = dart('collar', deer('f', 'young'), { dose: 'L' });
    expect(over.result).toBe('released');
    expect(over.points).toBeLessThan(0);
    expect(dart('relocate', deer('f', 'adult'), { warm: true, roll: 0.1 }).result).toBe('released');
    expect(dart('relocate', deer('f', 'adult'), { warm: true, roll: 0.9 }).result).toBe('relocated');
    expect(dart('fertility', deer('m', 'adult')).result).toBe('released');
  });

  it('collars reveal missing animals; without collars nothing shows (plan gate)', () => {
    let s = newSeasonState(3);
    const lost = zeroPlan();
    lost.deer.f[2] = 6; // poached, never booked
    expect(endSeason(s, { unrecorded: lost }).history.at(-1)?.missing).toBe(0);
    s = reconcile(s, { removed: [], breaks: 0, shots: 1, alarms: 0, darted: [{ ...deer('f', 'adult'), lead: false, purpose: 'collar', result: 'collared', groupSize: 30 }] }).state;
    expect(s.tools.collared.deer).toBe(30);
    expect(endSeason(s, { unrecorded: lost }).history.at(-1)?.missing).toBeGreaterThan(0);
    expect(missingFromCollars(0, 30, 200)).toBe(0);
  });

  it('collared groups narrow the census band', () => {
    const d = stepSeason(newDistrict(4));
    const width = (c: ReturnType<typeof takeCensus>) => c.deer.hi - c.deer.lo;
    expect(width(takeCensus(d, ['transect'], { deer: total(d.deer) * 0.5, boar: 0 }))).toBeLessThan(width(takeCensus(d, ['transect'])));
  });

  it('relocated deer leave the district, cost funds, and are not a cull', () => {
    let s = newSeasonState(5);
    const before = total(standing(s).deer);
    s = reconcile(s, { removed: [], breaks: 0, shots: 1, alarms: 0, darted: [{ ...deer('f', 'yearling'), lead: false, purpose: 'relocate', result: 'relocated', groupSize: 5 }] }).state;
    expect(total(standing(s).deer)).toBe(before - 1);
    expect(s.funds).toBe(100 - TOOL_COST.relocate);
    expect(total(s.taken.deer)).toBe(0);
    expect(s.tools.relocated).toBe(1);
  });

  it('fertility control lowers births only noticeably in a small, contained group', () => {
    const small = { ...newDistrict(6), t: 0, deer: { f: [0, 0, 8, 0] as [number, number, number, number], m: [0, 0, 2, 0] as [number, number, number, number] } };
    const births = (d: typeof small, treated: number) => {
      const n = stepSeason(d, { fertility: treated });
      return n.deer.f[0] + n.deer.m[0];
    };
    expect(births(small, 6)).toBeLessThan(births(small, 0) * 0.5);
    const big = newDistrict(6);
    expect(births(big, 6)).toBeGreaterThan(births(big, 0) * 0.85);
  });

  it('a Wren outing takes no animals and costs per animal worked', () => {
    const s = newSeasonState(7);
    const c = toolContract(s, 'relocate');
    expect(c.allowed).toBe(0);
    expect(c.orders).toEqual([]);
    expect(c.briefing).toMatch(/never relocated/);
  });
});

describe('dart conduct', () => {
  it('scores darts by what working the animal did; never as a cull', async () => {
    const { evaluate } = await import('../src/sim/contract');
    const s = newSeasonState(8);
    const c = toolContract(s, 'collar');
    const shot = (dart: { result: string | null; points: number; text: string }) => ({ animal: { species: 'deer' as const, sex: 'f' as const, age: 'adult' as const, role: 'follower' as const, groupHasYoung: true, groupSize: 6 }, zone: 'vitals' as const, checkOk: true, violation: false, jerk: 0, inspected: true, recovered: dart.result !== null, pushed: 0, reported: true, dart });
    const good = evaluate(c, { shots: [shot({ result: 'collared', points: 8, text: 'Collared: her group is tracked now.' })], passed: 0, alarms: 0 });
    expect(good.violations).toEqual([]);
    expect(good.filled).toBe(0);
    const left = evaluate(c, { shots: [shot({ result: null, points: 0, text: '' })], passed: 0, alarms: 0 });
    expect(left.score).toBeLessThan(good.score);
  });
});
