import { chooseLod, scopeFov, screenError } from '../src/render/lod';
import { defaultTier, TIERS, withinBudget } from '../src/render/tiers';

const errors = [0.25, 0.5, 1, 2]; // finest → coarsest, metres

describe('zoom-aware level of detail (RW-46)', () => {
  it('uses coarser detail further away', () => {
    const near = chooseLod(errors, 50, 60, 1080, 2);
    const far = chooseLod(errors, 2000, 60, 1080, 2);
    expect(far).toBeGreaterThan(near);
  });

  it('uses finer detail through a 20× scope at the same distance', () => {
    const naked = chooseLod(errors, 400, 60, 1080, 2);
    const scoped = chooseLod(errors, 400, scopeFov(60, 20), 1080, 2);
    expect(scoped).toBeLessThan(naked);
  });

  it('makes a 400 m error through 20× look like a 20 m error without the scope', () => {
    const scoped = screenError(1, 400, scopeFov(60, 20), 1000);
    const naked = screenError(1, 20, 60, 1000);
    expect(scoped / naked).toBeCloseTo(1, 1);
  });

  it('falls back to the finest level when nothing is fine enough', () => {
    expect(chooseLod(errors, 1, 60, 4000, 0.01)).toBe(0);
  });
});

describe('quality tiers (RW-48)', () => {
  it('guesses Ultra on PC and a phone tier on touch screens', () => {
    expect(defaultTier({ coarsePointer: false })).toBe('ultra');
    expect(defaultTier({ coarsePointer: true, deviceMemoryGb: 8, cores: 8 })).toBe('high');
    expect(defaultTier({ coarsePointer: true, deviceMemoryGb: 3 })).toBe('low');
  });

  it('checks the PRD budgets', () => {
    expect(TIERS.high.budget).toEqual({ drawCalls: 90, triangles: 350_000 });
    expect(withinBudget('low', 60, 150_000)).toBe(true);
    expect(withinBudget('low', 61, 1000)).toBe(false);
    expect(withinBudget('ultra', 200, 1_600_000)).toBe(false);
  });
});
