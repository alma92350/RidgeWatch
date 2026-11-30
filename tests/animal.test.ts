import { routine, spawnHerd, stepHerd, stateOf, type Herd, type Stimulus } from '../src/sim/animal';
import { makeTerrain } from '../src/sim/terrain';
import { makeWind } from '../src/sim/wind';

const terrain = makeTerrain(1);

/** One deer group in a meadow, the player 520 m away along the wind line, walking in at `pace`. */
function stalk(seed: number, upwind: boolean, pace: number, posture: number): { reached: boolean; detectedAt: number | null } {
  const herd = spawnHerd(seed, terrain, { x: 0, z: 0 }, { deerGroups: 1, boarGroups: 0, solitary: 0 }, 7);
  const g = herd.groups[0]!;
  // Wind blows from the group toward the player (downwind stalk) or from the player toward the group (upwind).
  const startX = g.home.x - 520;
  const startZ = g.home.z;
  // `toward` = direction the air moves: +x is π/2 in our convention.
  const wind = makeWind(seed, terrain, { speed: 4, toward: upwind ? Math.PI / 2 : -Math.PI / 2, gustiness: 0.2, hour: 14 });
  let x = startX;
  const dt = 0.25;
  for (let t = 0; t < 2000; t += dt) {
    const leadPos = herd.animals[g.members[0]!]!;
    const d = Math.hypot(leadPos.x - x, leadPos.z - startZ);
    if (d <= 150) return { reached: true, detectedAt: null };
    const s: Stimulus = { eye: { x, y: terrain.heightAt(x, startZ) + (posture > 0.5 ? 1.6 : 0.6), z: startZ }, speed: pace, posture, glint: false, noises: pace > 1 ? [{ x, z: startZ, loudness: 0.02 }] : [] };
    stepHerd(herd, dt, s, terrain, wind);
    if (herd.animals.some((a) => a.state === 'alert' || a.state === 'spooked' || a.state === 'panic')) return { reached: false, detectedAt: d };
    const ang = Math.atan2(leadPos.z - startZ, leadPos.x - x);
    x += Math.cos(ang) * pace * dt;
  }
  return { reached: false, detectedAt: null };
}

describe('animal awareness (RW-05)', () => {
  it('a careful stalk from downwind, low and slow, reaches 150 m unseen on at least 80% of seeds (plan part 2.3)', () => {
    let ok = 0;
    const seeds = Array.from({ length: 20 }, (_, i) => i + 1);
    for (const s of seeds) if (stalk(s, false, 0.4, 0.3).reached) ok++;
    expect(ok / seeds.length).toBeGreaterThanOrEqual(0.8);
  }, 30000);

  it('walking in upright from upwind is detected before 150 m on at least 90% of seeds', () => {
    let caught = 0;
    const seeds = Array.from({ length: 20 }, (_, i) => i + 1);
    for (const s of seeds) if (!stalk(s, true, 1.4, 1).reached) caught++;
    expect(caught / seeds.length).toBeGreaterThanOrEqual(0.9);
  }, 30000);

  it('a shot nearby spooks the whole group, which flees away from it', () => {
    const herd: Herd = spawnHerd(5, terrain, { x: 0, z: 0 }, { deerGroups: 1, boarGroups: 0, solitary: 0 }, 7);
    const lead = herd.animals[0]!;
    const shooter = { x: lead.x - 250, y: terrain.heightAt(lead.x - 250, lead.z) + 0.5, z: lead.z };
    const calm = makeWind(5, terrain, { speed: 0, toward: 0, gustiness: 0, hour: 14 });
    stepHerd(herd, 0.1, { eye: shooter, speed: 0, posture: 0.2, glint: false, noises: [{ x: shooter.x, z: shooter.z, loudness: 1 }] }, terrain, calm);
    for (let i = 0; i < 30; i++) stepHerd(herd, 0.1, { eye: shooter, speed: 0, posture: 0.2, glint: false, noises: [] }, terrain, calm);
    expect(herd.animals.every((a) => a.activity === 'flee')).toBe(true);
    expect(herd.animals[0]!.x).toBeGreaterThan(lead.x - 1); // moving away (+x) from the shooter
  });

  it('has five awareness states and species routines', () => {
    expect([0, 0.3, 0.6, 0.9].map(stateOf)).toEqual(['unaware', 'curious', 'alert', 'spooked']);
    expect(routine('deer', 7)).toBe('graze');
    expect(routine('deer', 13)).toBe('bed');
    expect(routine('boar', 13)).toBe('bed');
    expect(routine('boar', 23)).toBe('graze');
  });

  it('spawns groups with a lead, a sentinel among deer, and solitary males; deterministic', () => {
    const a = spawnHerd(3, terrain, { x: 0, z: 0 }, { deerGroups: 2, boarGroups: 2, solitary: 2 }, 7, 60);
    expect(a.groups).toHaveLength(6);
    expect(a.animals.filter((x) => x.role === 'sentinel').length).toBeGreaterThanOrEqual(2);
    expect(a.groups.slice(4).every((g) => a.animals[g.members[0]!]!.sex === 'm')).toBe(true);
    expect(spawnHerd(3, terrain, { x: 0, z: 0 }, { deerGroups: 2, boarGroups: 2, solitary: 2 }, 7, 60)).toEqual(a);
  });
});

import { classKey, HerdView } from '../src/render/herd';

describe('herd rendering (RW-49)', () => {
  it('draws any herd in at most 12 draw calls (one instanced mesh per class)', () => {
    const keys = new Set<string>();
    for (const species of ['deer', 'boar'] as const) for (const sex of ['f', 'm'] as const) for (const age of ['young', 'yearling', 'adult', 'old'] as const) keys.add(classKey({ species, sex, age }));
    expect(keys.size).toBeLessThanOrEqual(12);
    const big = spawnHerd(9, terrain, { x: 0, z: 0 }, { deerGroups: 6, boarGroups: 4, solitary: 6 }, 7, 60);
    expect(big.animals.length).toBeGreaterThanOrEqual(50);
    expect(new HerdView(big).drawCalls).toBeLessThanOrEqual(12);
  });
});
