import { allowance, classOf, evaluate, makeContract, type ShotRecordC } from '../src/sim/contract';

const deer = makeContract(1, 0).orders[0]!.cls.startsWith('deer') ? makeContract(1, 0) : makeContract(1, 1);
const shot = (o: Partial<ShotRecordC>): ShotRecordC => ({ animal: { species: 'deer', sex: 'f', age: 'young', role: 'follower', groupHasYoung: true }, zone: 'vitals', checkOk: true, violation: false, jerk: 0, inspected: true, recovered: true, pushed: 0, reported: true, ...o });

describe('conduct and contracts (RW-39, RW-32, RW-07)', () => {
  it('classes: prime males are never a class; adult sows only on a season plan', () => {
    expect(classOf('deer', 'm', 'adult')).toBeNull();
    expect(classOf('deer', 'm', 'old')).toBe('deer-m-poor');
    expect(classOf('boar', 'f', 'adult')).toBe('boar-f-adult'); // on a season plan only; not on the template orders
    expect(classOf('boar', 'f', 'young')).toBe('boar-young');
  });

  it('a clean cull of the right class, checked and recovered, grades well and fills the order', () => {
    const r = evaluate(deer, { shots: [shot({})], passed: 0, alarms: 1 });
    expect(r.filled).toBe(1);
    expect(r.violations).toEqual([]);
    expect(['A', 'B']).toContain(r.grade);
  });

  it('a passed-up shot and a blank day score as well as a clean cull (PRD)', () => {
    const clean = evaluate(deer, { shots: [shot({})], passed: 0, alarms: 0 }).score;
    const blank = evaluate(deer, { shots: [], passed: 2, alarms: 0 }).score;
    expect(blank).toBeGreaterThanOrEqual(clean - 2);
  });

  it('scripted players hit each conduct rule (plan part 2.6)', () => {
    const r = (s: Partial<ShotRecordC>) => evaluate(deer, { shots: [shot(s)], passed: 0, alarms: 0 });
    expect(r({ reported: false, zone: 'miss', animal: null }).violations).toContain('concealed a shot');
    expect(r({ zone: 'miss', animal: null }).lines.some((l) => l.text.includes('honestly'))).toBe(true);
    expect(r({ animal: { species: 'deer', sex: 'f', age: 'adult', role: 'lead', groupHasYoung: true } }).violations).toContain('orphaned young');
    expect(r({ animal: { species: 'boar', sex: 'f', age: 'adult', role: 'lead', groupHasYoung: false } }).violations).toContain('protected class');
    expect(r({ animal: { species: 'deer', sex: 'm', age: 'adult', role: 'follower', groupHasYoung: false } }).violations).toContain('wrong class');
    expect(r({ violation: true }).violations).toContain('unsafe shot');
    expect(r({ checkOk: false }).lines.some((l) => l.text.includes('Doubtful'))).toBe(true);
    expect(r({ jerk: 1 }).lines.some((l) => l.text.includes('Jerked'))).toBe(true);
    expect(r({ recovered: false, inspected: false, zone: 'gut' }).lines.some((l) => l.text.includes('not recovered'))).toBe(true);
    expect(r({ pushed: 1, zone: 'gut' }).lines.some((l) => l.text.includes('too soon'))).toBe(true);
    const over = evaluate(deer, { shots: [shot({}), shot({})], passed: 0, alarms: 0 });
    expect(over.violations).toContain('over the order');
    expect(allowance(deer)).toBe(1);
  });

  it('makes contracts deterministically from a seed', () => {
    expect(makeContract(5, 2)).toEqual(makeContract(5, 2));
    expect(makeContract(5, 2).minutes).toBeGreaterThanOrEqual(8);
  });
});
