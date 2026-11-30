import { spawnHerd, type Animal } from '../src/sim/animal';
import { bodyOf, cleanShotCheck, ethicalRange, hitBody, legalLight, outcomeOf, startFollow, strikeSign, tooEarly, trackMove, zoneOf, WAIT_S } from '../src/sim/hunt';
import { makeTerrain } from '../src/sim/terrain';

const terrain = makeTerrain(1);
const deer = (o: Partial<Animal> = {}): Animal => ({ id: 1, species: 'deer', sex: 'f', age: 'adult', group: 0, role: 'lead', x: 0, z: -200, heading: 0, speed: 0, activity: 'graze', state: 'unaware', awareness: 0, goal: { x: 0, z: 0 }, threat: null, stateTime: 0, alive: true, ...o });

describe('hit zones (RW-08)', () => {
  it('a broadside shot through the chest is the vitals; far back is the gut; low is a leg', () => {
    const a = deer({ heading: 0 }); // faces +x; we shoot from +z toward -z
    const b = bodyOf(a, 0);
    const at = (along: number, up: number) => zoneOf(b, { x: b.c.x + along * b.l, y: b.c.y + up * b.h, z: b.c.z + b.w * 0.9 });
    expect(at(0.35, -0.1)).toBe('vitals');
    expect(at(-0.5, 0)).toBe('gut');
    expect(at(0.2, -0.85)).toBe('leg');
    // A segment through the middle hits the body; one passing above misses.
    expect(hitBody(b, { x: b.c.x, y: b.c.y, z: b.c.z + 50 }, { x: b.c.x, y: b.c.y, z: b.c.z - 50 })).not.toBeNull();
    expect(hitBody(b, { x: b.c.x, y: b.c.y + 1, z: b.c.z + 50 }, { x: b.c.x, y: b.c.y + 1, z: b.c.z - 50 })).toBeNull();
  });

  it('a vitals hit goes down close and fast; a gut hit runs far and is wounded; every outcome has plain sign', () => {
    const r = () => 0.5;
    expect(outcomeOf('vitals', r).run).toBeLessThan(80);
    expect(outcomeOf('vitals', r).wounded).toBe(false);
    expect(outcomeOf('gut', r).wounded).toBe(true);
    expect(outcomeOf('gut', r).run).toBeGreaterThan(120);
    for (const z of ['vitals', 'gut', 'leg', 'graze', 'miss'] as const) expect(strikeSign(z).length).toBeGreaterThan(10);
  });
});

describe('clean-shot check (RW-08, RW-27)', () => {
  const eyeAt = (a: Animal, back: number) => ({ x: a.x, y: terrain.heightAt(a.x, a.z + back) + 0.4, z: a.z + back });

  it('passes a broadside, standing, single animal within range in light with a backstop (when the ground allows)', () => {
    // Find a spot where the ground behind the animal rises (a backstop).
    let ok = false;
    for (let i = 0; i < 40 && !ok; i++) {
      const a = deer({ x: -600 + i * 30, z: -300 });
      const c = cleanShotCheck({ eye: eyeAt(a, 150), target: a, others: [], terrain, stance: 'prone', support: 'bipod', hour: 7 });
      ok = c.ok;
    }
    expect(ok).toBe(true);
  });

  it('flags range, posture, overlap, light and movement', () => {
    const a = deer({ x: 0, z: -300 });
    const base = { eye: eyeAt(a, 200), target: a, others: [] as Animal[], terrain, stance: 'standing' as const, support: 'none' as const, hour: 7 };
    expect(cleanShotCheck(base).issues.join()).toContain('too far');
    expect(cleanShotCheck({ ...base, target: deer({ x: 0, z: -300, heading: Math.PI / 2 }) }).issues.join()).toContain('broadside');
    expect(cleanShotCheck({ ...base, others: [deer({ id: 2, x: 0.5, z: -310 })] }).issues.join()).toContain('another animal');
    expect(cleanShotCheck({ ...base, hour: 23 }).issues.join()).toContain('legal light');
    expect(cleanShotCheck({ ...base, hour: 23 }).violation).toBe(true);
    expect(cleanShotCheck({ ...base, target: deer({ x: 0, z: -300, speed: 5 }) }).issues.join()).toContain('too fast');
    expect(legalLight(6)).toBe(true);
    expect(ethicalRange('prone', 'bipod')).toBeGreaterThan(ethicalRange('standing', 'none'));
  });

  it('calls a skyline shot a violation: no ground behind the animal', () => {
    // Shooting upward at an animal on a crest: the line flies over.
    const crest = { ...deer({ x: 0, z: -100 }) };
    const flat = { seed: 0, size: 2048, heightAt: (x: number, z: number) => (z > -100 ? 100 + (z + 100) * -0.3 : 100 - (-100 - z) * 2) };
    const c = cleanShotCheck({ eye: { x: 0, y: flat.heightAt(0, 60) + 0.4, z: 60 }, target: crest, others: [], terrain: flat, stance: 'prone', support: 'bipod', hour: 7 });
    expect(c.issues.join()).toContain('skyline');
    expect(c.violation).toBe(true);
  });
});

describe('follow-up (RW-08)', () => {
  it('leaves a trail of sign, and pushes a bedded wounded animal on if followed too early', () => {
    const a = deer();
    const f = startFollow(a, 'gut');
    expect(f.phase).toBe('running');
    for (let i = 1; i <= 20; i++) trackMove(f, a.x + i * 5, a.z);
    expect(f.trail.length).toBeGreaterThanOrEqual(10);
    f.phase = 'bedded';
    f.t = 20;
    expect(tooEarly(f, { x: f.pos.x - 50, z: f.pos.z })).toBe(true);
    f.t = WAIT_S + 40;
    expect(tooEarly(f, { x: f.pos.x - 50, z: f.pos.z })).toBe(false);
    expect(startFollow(a, 'miss').phase).toBe('none');
  });

  it('herd animals have bodies the checker can use', () => {
    const h = spawnHerd(2, terrain, { x: 0, z: 0 }, { deerGroups: 1, boarGroups: 1, solitary: 1 }, 7);
    for (const a of h.animals) expect(bodyOf(a, terrain.heightAt(a.x, a.z)).l).toBeGreaterThan(0.2);
  });
});
