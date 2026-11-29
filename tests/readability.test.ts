import { findSpot, lineOfSight, makeTrials, score, type Answer } from '../src/sim/readability';
import { Rng } from '../src/sim/rng';
import { makeTerrain } from '../src/sim/terrain';

describe('readability spike: trials', () => {
  it('covers six deer and six boar, every class, in a seeded order', () => {
    const a = makeTrials(42);
    expect(a).toHaveLength(12);
    expect(a.filter((t) => t.species === 'deer')).toHaveLength(6);
    expect(new Set(a.map((t) => `${t.species}-${t.sex}-${t.age}`)).size).toBe(12);
    expect(makeTrials(42)).toEqual(a);
    expect(makeTrials(43).map((t) => t.species + t.age + t.sex)).not.toEqual(a.map((t) => t.species + t.age + t.sex));
  });

  it('scores species, sex (young: "can\'t tell" is right), both, and age', () => {
    const trials = makeTrials(1);
    const perfect: Answer[] = trials.map((t) => ({ species: t.species, sex: t.age === 'young' ? 'unknown' : t.sex, age: t.age, ms: 3000 }));
    expect(score(trials, perfect)).toMatchObject({ trials: 12, species: 100, sex: 100, speciesAndSex: 100, age: 100, medianMs: 3000 });
    const youngI = trials.findIndex((t) => t.age === 'young');
    const wrongYoung = perfect.map((a, i) => (i === youngI ? { ...a, sex: trials[i]!.sex } : a));
    expect(score(trials, wrongYoung).sex).toBeCloseTo((11 / 12) * 100, 0);
    const allDeer = perfect.map((a) => ({ ...a, species: 'deer' as const }));
    expect(score(trials, allDeer).species).toBe(50);
    expect(score(trials, allDeer).speciesAndSex).toBe(50);
  });
});

describe('readability spike: placement', () => {
  const t = makeTerrain(1);
  const eye = { x: 300, y: t.heightAt(300, 300) + 40, z: 300 };

  it('finds a spot at the asked distance with a clear line of sight', () => {
    const rng = new Rng(9);
    for (let i = 0; i < 10; i++) {
      const s = findSpot(t, eye, Math.PI * 1.25, 400, rng);
      expect(s).not.toBeNull();
      if (!s) continue;
      expect(Math.hypot(s.x - eye.x, s.z - eye.z)).toBeCloseTo(400, 3);
      expect(lineOfSight(t, eye, { x: s.x, y: s.y + 0.7, z: s.z })).toBe(true);
    }
  });

  it('respects extra obstacles', () => {
    expect(findSpot(t, eye, 0, 400, new Rng(1), () => true)).toBeNull();
  });

  it('sees no line through a hill', () => {
    const low = { x: 0, y: t.heightAt(0, 0) + 1, z: 0 };
    const far = { x: 0, y: t.heightAt(0, 990) + 1, z: 990 };
    const blockedSomewhere = [far, { x: 990, y: t.heightAt(990, 0) + 1, z: 0 }, { x: -990, y: t.heightAt(-990, 0) + 1, z: 0 }].some((b) => !lineOfSight(t, low, b));
    expect(blockedSomewhere).toBe(true);
  });
});
