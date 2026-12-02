import { cameraCapture, evidenceScore, photograph, pixels, tippedOff, type View } from '../src/sim/evidence';
import { actAt, shootProp, signal, truckStopped } from '../src/sim/interventions';
import { safetyLock } from '../src/sim/safety';
import { newScene, person, prop, stepPeople } from '../src/sim/scene';
import { makeRangeTerrain } from '../src/sim/range';

const terrain = makeRangeTerrain();
const ground = terrain.heightAt;
/** A view from 120 m south of a point, looking at it, through the scope at 12×. */
const viewOf = (x: number, z: number, dist = 120, fovDeg = 4, source: View['source'] = 'scope'): View => {
  const eye = { x, y: ground(x, z + dist) + 1.6, z: z + dist };
  const t = { x, y: ground(x, z) + 0.5, z };
  const l = Math.hypot(t.x - eye.x, t.y - eye.y, t.z - eye.z);
  return { eye, dir: { x: (t.x - eye.x) / l, y: (t.y - eye.y) / l, z: (t.z - eye.z) / l }, fovDeg, px: 800, source };
};
const okLock = { allowed: true, reasons: [] };

describe('evidence (part 4.3, RW-40)', () => {
  it('disturbing a scene weakens the case (plan gate)', () => {
    const asFound = newScene([prop('snare', 's1', 0, -300, { caught: 'alive', scale: true })], []);
    const before = photograph(asFound, viewOf(0, -300, 40), ground, 0).find((i) => i.subject === 's1')!;
    const freedFirst = newScene([prop('snare', 's1', 0, -300, { caught: 'alive', scale: true })], []);
    actAt(freedFirst, freedFirst.props[0]!, 'free');
    const after = photograph(freedFirst, viewOf(0, -300, 40), ground, 0).find((i) => i.subject === 's1')!;
    expect(after.quality).toBeLessThan(before.quality * 0.6);
    expect(after.notes.join(' ')).toMatch(/disturbed/);
    // A disturbed snare tips off the poacher; a camera on it then catches a weaker case.
    expect(tippedOff(freedFirst.props[0]!)).toBe(true);
    const p = person('p1', 'poacher', 0, -300);
    p.doing = 'checking a snare';
    asFound.props[0]!.camera = true;
    freedFirst.props[0]!.camera = true;
    expect(cameraCapture(freedFirst, p, freedFirst.props[0]!, 1)!.quality).toBeLessThan(cameraCapture(asFound, p, asFound.props[0]!, 1)!.quality);
  });

  it('scores identifiability by size in the frame, logs, and scale', () => {
    const s = newScene([prop('snare', 's1', 0, -300)], []);
    const near = photograph(s, viewOf(0, -300, 40), ground, 0)[0]!;
    const far = photograph(s, viewOf(0, -300, 600), ground, 0)[0]!;
    expect(far.parts.identifiable).toBeLessThan(near.parts.identifiable);
    expect(near.parts.scale).toBeLessThan(1); // no scale card yet
    const bino = photograph(s, viewOf(0, -300, 40, 8, 'binoculars'), ground, 0)[0]!;
    expect(bino.parts.logged).toBe(0.5);
    expect(pixels(1, 100, { fovDeg: 4, px: 800 })).toBeGreaterThan(pixels(1, 400, { fovDeg: 4, px: 800 }));
  });

  it('reads a plate only from behind and close enough; people count by their action, never their face', () => {
    const truck = prop('truck', 't1', 0, -300, { plate: 'ARX 41', heading: Math.PI / 2 }); // facing +z: back toward −z
    const s = newScene([truck], []);
    const fromBehind = viewOf(0, -300, -150); // eye at z = −450: behind it
    const fromFront = viewOf(0, -300, 150);
    expect(photograph(s, fromBehind, ground, 0).some((i) => i.kind === 'plate')).toBe(true);
    expect(photograph(s, fromFront, ground, 0).some((i) => i.kind === 'plate')).toBe(false);
    const h = person('p1', 'poacher', 0, -300);
    h.doing = 'setting a snare';
    const withAction = photograph(newScene([], [h]), viewOf(0, -300, 100), ground, 0);
    expect(withAction[0]?.what).toMatch(/setting a snare/);
    expect(withAction[0]?.notes.join(' ')).toMatch(/faces are never recorded/);
  });

  it('the case score takes the best item for each need', () => {
    const s = newScene([prop('snare', 's1', 0, -300, { scale: true })], []);
    const items = [...photograph(s, viewOf(0, -300, 300), ground, 0), ...photograph(s, viewOf(0, -300, 40), ground, 1)];
    const r = evidenceScore(items, [{ subject: 's1', weight: 1, label: 'the snare' }]);
    expect(r.score).toBe(Math.round(Math.max(...items.map((i) => i.quality)) * 100));
  });
});

describe('interventions (part 4.4, RW-41)', () => {
  it('each intervention passes the safety lock: a refused lock means no effect (plan gate)', () => {
    const refused = { allowed: false, reasons: ['A person is 12 m from the aim point (safety radius 30 m).'] };
    for (const kind of ['truck', 'generator', 'floodlight', 'mast', 'bait'] as const) {
      const s = newScene([prop(kind, 'x', 0, 0)], []);
      const r = shootProp(s, s.props[0]!, kind === 'truck' ? 'tyre' : 'body', refused, 'disable');
      expect(r.ok).toBe(false);
      expect(r.text).toMatch(/Safety lock/);
      expect(s.props[0]!.disabled).toBeFalsy();
    }
  });

  it('never touches occupied equipment, even with the lock clear', () => {
    const s = newScene([prop('truck', 't1', 0, 0)], [person('d', 'driver', 3, 0)]);
    expect(shootProp(s, s.props[0]!, 'tyre', okLock, 'disable').ok).toBe(false);
    expect(shootProp(s, s.props[0]!, 'body', okLock, 'tag').ok).toBe(false);
  });

  it('a tag round is the preferred option; disabling without it is noted', () => {
    const s = newScene([prop('truck', 't1', 0, 0)], []);
    const tag = shootProp(s, s.props[0]!, 'body', okLock, 'tag');
    expect(tag.ok && tag.points).toBeGreaterThan(5);
    expect(truckStopped(s, s.props[0]!)).toBe(true);
    const s2 = newScene([prop('truck', 't2', 0, 0)], []);
    expect(shootProp(s2, s2.props[0]!, 'body', okLock, 'disable').ok).toBe(false); // not a tyre
    expect(shootProp(s2, s2.props[0]!, 'tyre', okLock, 'disable').text).toMatch(/tag round would have done/i);
  });

  it('rescue frees a live animal and costs time; block and signal work; a real lock refuses people', () => {
    const s = newScene([prop('snare', 's1', 0, 0, { caught: 'alive' }), prop('gate', 'g1', 50, 0)], []);
    const t0 = s.t;
    expect(actAt(s, s.props[0]!, 'free').points).toBeGreaterThan(10);
    expect(s.t).toBeGreaterThan(t0);
    expect(actAt(s, s.props[1]!, 'close-gate').ok).toBe(true);
    expect(signal(s).ok).toBe(true);
    expect(signal(s).ok).toBe(false);
    const lock = safetyLock({ aim: { x: 0, y: ground(0, -200) + 1, z: -200 }, path: [{ x: 0, y: ground(0, 0) + 1.6, z: 0 }, { x: 0, y: ground(0, -200) + 1, z: -200 }], impact: { x: 0, y: ground(0, -210), z: -210 }, persons: [{ x: 5, y: 0, z: -200 }], terrain });
    expect(lock.allowed).toBe(false);
  });

  it('people follow their plans: walk to a snare, check it, drive off', () => {
    const s = newScene([prop('snare', 's1', 0, -100), prop('truck', 't1', 0, 0)], [person('p', 'poacher', 0, 0, [{ t: 0, to: 's1', action: 'check-snare' }, { t: 0, to: 't1' }, { t: 0, to: { x: 0, z: 400 }, action: 'drive-off' }])]);
    const acts: string[] = [];
    for (let i = 0; i < 2000 && !s.people[0]!.gone; i++) acts.push(...stepPeople(s, 0.5).map((a) => a.action));
    expect(acts).toEqual(['check-snare', 'arrive', 'drive-off']);
  });
});
