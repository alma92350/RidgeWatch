import { Rng, streamSeed } from '../src/sim/rng';

describe('subsystem streams', () => {
  it('give each subsystem its own repeatable sequence', () => {
    const wind = Rng.stream(1234, 'wind');
    const animals = Rng.stream(1234, 'animals');
    const w = Array.from({ length: 4 }, () => wind.next());
    const again = Rng.stream(1234, 'wind');
    expect(Array.from({ length: 4 }, () => again.next())).toEqual(w);
    expect(Array.from({ length: 4 }, () => animals.next())).not.toEqual(w);
    expect(streamSeed(1234, 'wind')).not.toBe(streamSeed(1235, 'wind'));
  });

  it('are unaffected by draws on another stream', () => {
    const first = Rng.stream(9, 'ecology').next();
    const other = Rng.stream(9, 'wind');
    for (let i = 0; i < 100; i++) other.next(); // a new feature draws more wind numbers
    expect(Rng.stream(9, 'ecology').next()).toBe(first);
  });
});

describe('seeded rng', () => {
  it('repeats exactly from a seed and differs between seeds', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    const c = new Rng(43);
    const xs = Array.from({ length: 5 }, () => a.next());
    expect(Array.from({ length: 5 }, () => b.next())).toEqual(xs);
    expect(Array.from({ length: 5 }, () => c.next())).not.toEqual(xs);
  });

  it('stays in range and resumes from a saved state', () => {
    const r = new Rng(7);
    for (let i = 0; i < 1000; i++) {
      const v = r.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
    const snap = r.state;
    const next = r.next();
    const resumed = new Rng(0);
    resumed.state = snap;
    expect(resumed.next()).toBe(next);
    expect(new Rng(1).range(10, 20)).toBeGreaterThanOrEqual(10);
  });
});
