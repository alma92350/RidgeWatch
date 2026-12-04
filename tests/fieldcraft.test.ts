import { describe, expect, it } from 'vitest';
import { AMMO, RIFLES, withAmmo } from '../src/content/gear';
import { boreFrom, fireShot, zeroAngle } from '../src/sim/ballistics';
import { canBuildBrush, cover, highSeats, shade } from '../src/sim/hide';
import { addOuting, ALL_CLASSES, classLabel, newJournal, normalizeJournal } from '../src/sim/observe';
import { endSeason, newSeasonState, raptorSeason, reconcile } from '../src/sim/season';
import { detectRate } from '../src/sim/detect';
import { makeWind } from '../src/sim/wind';
import type { Terrain } from '../src/sim/terrain';

const flat: Terrain = { size: 2048, heightAt: () => 50, slopeAt: () => 0 } as unknown as Terrain;

/** Height of the shot at `range` m when zeroed at 100 m (positive = above the line of sight). */
function dropAt(rifle: typeof RIFLES.heron, range: number): number {
  const z = zeroAngle(rifle, 100);
  const r = fireShot({ origin: { x: 0, y: 100, z: 0 }, dir: boreFrom({ x: 1, y: 0, z: 0 }, z, 0), rifle, collide: (a, b) => (a.x <= range && b.x >= range ? { f: (range - a.x) / (b.x - a.x), id: 'plane' } : null), maxTime: 3 });
  return (r.impact?.y ?? 0) - (100 + rifle.sightHeight);
}

describe('lead-free ammunition: a sidegrade, not an upgrade (part 5.10, RW-38)', () => {
  it('both loads zero at 100 m; lead-free shoots a little differently further out, never wildly', () => {
    for (const r of [RIFLES.heron, RIFLES.cairn]) {
      const lf = withAmmo(r, 'lead-free');
      expect(Math.abs(dropAt(lf, 100) - dropAt(r, 100))).toBeLessThan(0.01);
      const d500 = dropAt(lf, 500) - dropAt(r, 500);
      expect(Math.abs(d500)).toBeGreaterThan(0.01);
      expect(Math.abs(d500)).toBeLessThan(0.25);
    }
    expect(withAmmo(RIFLES.heron, 'standard')).toBe(RIFLES.heron);
    expect(AMMO['lead-free'].note).toMatch(/drop/);
  });

  it('lead in remains lowers the raptors; with lead-free they recover', () => {
    let lead = 0.8;
    let free = 0.8;
    for (let i = 0; i < 12; i++) {
      lead = raptorSeason(lead, 4, 10);
      free = raptorSeason(free, 0, 10);
    }
    expect(free).toBeGreaterThan(lead + 0.1);
    expect(raptorSeason(0.3, 0, 0)).toBeGreaterThan(0.3);
    let s = newSeasonState(2);
    s = reconcile(s, { removed: [], breaks: 0, shots: 0, alarms: 0, leadShots: 3 }).state;
    expect(s.leadShots).toBe(3);
    const after = endSeason(s);
    expect(after.leadShots).toBe(0);
    expect(after.raptors).toBeLessThan(endSeason(newSeasonState(2)).raptors);
  });
});

describe('hides and fieldcraft (part 5.10, RW-31)', () => {
  it('a brush hide needs cover, works best in shade, and only while you keep still inside it', () => {
    expect(canBuildBrush(1)).toBe(false);
    expect(canBuildBrush(3)).toBe(true);
    const h = { kind: 'brush' as const, x: 0, z: 0 };
    expect(shade(6.5)).toBeGreaterThan(shade(13));
    expect(cover(h, { x: 1, z: 0 }, 0, 6.5).sight).toBeGreaterThan(cover(h, { x: 1, z: 0 }, 0, 13).sight);
    expect(cover(h, { x: 1, z: 0 }, 1.4, 6.5).sight).toBeLessThan(cover(h, { x: 1, z: 0 }, 0, 6.5).sight / 2);
    expect(cover(h, { x: 8, z: 0 }, 0, 6.5)).toEqual({ sight: 0, scent: 0 });
    expect(cover(null, { x: 0, z: 0 }, 0, 6.5)).toEqual({ sight: 0, scent: 0 });
  });

  it('a high seat cuts scent as well as sight, and stands at a field edge toward the start', () => {
    const [seat] = highSeats([{ x: 0, z: 0 }, { x: 300, z: 0 }], { x: 0, z: 500 });
    expect(seat).toMatchObject({ kind: 'high-seat', x: 0, z: 90 });
    expect(cover(seat ?? null, { x: 0, z: 90 }, 0, 9).scent).toBeGreaterThan(0.4);
  });

  it('in the shared detection model, cover means the animals notice you later', () => {
    const wind = makeWind(1, flat, { speed: 0.1, toward: 0, gustiness: 0, hour: 12 });
    const seen = { eye: { x: 1000, y: 51.7, z: 1000 }, speed: 0, posture: 1, glint: false };
    const o = { x: 1080, z: 1000, eyeH: 1.3, sense: { sight: 1, sightRange: 330, hearing: 1, smell: 0, smellRange: 1 }, look: 1 };
    const c = cover({ kind: 'brush', x: 1000, z: 1000 }, seen.eye, 0, 6.5);
    expect(detectRate(o, { ...seen, sightMul: 1 - c.sight }, flat, wind, 0).sight).toBeLessThan(detectRate(o, seen, flat, wind, 0).sight * 0.5);
  });
});

describe('observation mode: count and photograph, no weapon (part 5.10, RW-19)', () => {
  it('the journal keeps each kind ever photographed and the best outing', () => {
    let j = newJournal();
    j = addOuting(j, [{ id: 'a:1', cls: 'deer f adult' }, { id: 'a:1', cls: 'deer f adult' }, { id: 'a:2', cls: 'boar m young' }, { id: 'w:3', cls: 'wolf' }]);
    expect(j).toEqual({ photos: 4, classes: ['boar m young', 'deer f adult', 'wolf'], best: 3 });
    j = addOuting(j, [{ id: 'a:9', cls: 'deer f adult' }]);
    expect(j.best).toBe(3);
    expect(j.classes).toHaveLength(3);
    expect(ALL_CLASSES).toHaveLength(21);
    expect(classLabel('deer f adult')).toBe('Deer, adult female');
    expect(classLabel('boar m young')).toBe('Boar, young');
    expect(classLabel('duck')).toBe('Waterfowl');
    expect(normalizeJournal({ photos: -3, classes: ['wolf', 'dragon'], best: 'x' })).toEqual({ photos: 0, classes: ['wolf'], best: 0 });
  });
});
