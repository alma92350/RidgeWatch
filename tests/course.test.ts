import { crossBoard, layCourse, offVitals, zoneOn, CARD, courseSummary } from '../src/sim/course';
import { PINE_RIDGE } from '../src/sim/district';
import { lineOfSight } from '../src/sim/readability';
import { lookout, makeTerrain } from '../src/sim/terrain';

const terrain = makeTerrain(PINE_RIDGE.seed, PINE_RIDGE.size);
const start = lookout(terrain);
const eye = { x: start.x, y: start.h + 1.7, z: start.z };

describe('the field course (owner request: cardboard targets in the valley)', () => {
  it('lays six targets in view of the start, near to far, apart, broadside, the same for a seed', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const ts = layCourse(seed, terrain, start, PINE_RIDGE.lake);
      expect(ts.length).toBe(6);
      expect(ts[0]!.dist).toBeLessThan(130);
      expect(ts.at(-1)!.dist).toBeGreaterThan(250);
      for (const t of ts) {
        expect(lineOfSight(terrain, eye, { x: t.x, y: terrain.heightAt(t.x, t.z) + 1, z: t.z })).toBe(true);
        // Broadside: the body axis is square to the line from the start.
        const los = Math.atan2(t.z - start.z, t.x - start.x);
        expect(Math.abs(Math.cos(t.heading - los))).toBeLessThan(1e-6);
      }
      expect(layCourse(seed, terrain, start, PINE_RIDGE.lake)).toEqual(ts);
    }
  });

  it('scores the vitals ring, the body, and misses off the board', () => {
    for (const kind of ['deer', 'boar'] as const) {
      const v = CARD[kind].vitals;
      expect(zoneOn(kind, v.u, v.v)).toBe('vitals');
      expect(zoneOn(kind, v.u + v.r + 0.05, v.v)).toBe('body');
      expect(zoneOn(kind, -0.6, CARD[kind].body.v1 + 0.3)).toBeNull();
    }
  });

  it('finds where a shot crosses the board, and says how far off the ring it went', () => {
    const t = { id: 0, kind: 'deer' as const, x: 0, z: -100, heading: 0, dist: 100, hits: [] };
    const g = 0;
    const v = CARD.deer.vitals;
    // A shot from the south straight through the vitals point.
    const hit = crossBoard(t, g, { x: v.u, y: v.v, z: 0 }, { x: v.u, y: v.v, z: -200 });
    expect(hit && zoneOn('deer', hit.u, hit.v)).toBe('vitals');
    expect(crossBoard(t, g, { x: 5, y: 1, z: 0 }, { x: 5, y: 1, z: -200 })).toBeNull();
    expect(offVitals(t, v.u + 0.04, v.v + 0.09, 1)).toBe('9 cm high and 4 cm right');
    expect(offVitals(t, v.u, v.v, 1)).toBe('dead centre');
    expect(courseSummary([{ ...t, hits: [{ u: 0, v: 0, zone: 'vitals' }] }, t])).toMatch(/1 of 2/);
  });
});
