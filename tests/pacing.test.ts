import { spawnHerd, stepHerd } from '../src/sim/animal';
import { PINE_RIDGE } from '../src/sim/district';
import { lineOfSight } from '../src/sim/readability';
import { lookout, makeTerrain } from '../src/sim/terrain';
import { makeWind } from '../src/sim/wind';

const terrain = makeTerrain(PINE_RIDGE.seed, PINE_RIDGE.size);
const start = lookout(terrain);
const eye = { x: start.x, y: start.h + 1.7, z: start.z };

/** Seconds until an animal is in view from the lookout, within glassing range (binoculars, 700 m). */
function firstSighting(seed: number): number | null {
  const herd = spawnHerd(seed, terrain, start, { deerGroups: 3, boarGroups: 2, solitary: 2 }, 6.2, PINE_RIDGE.lake);
  const wind = makeWind(seed, terrain, { speed: 3, toward: seed, gustiness: 0.5, hour: 6.2 });
  const dt = 0.5;
  for (let t = 0; t <= 300; t += dt) {
    for (const a of herd.animals) {
      const d = Math.hypot(a.x - eye.x, a.z - eye.z);
      if (d < 700 && lineOfSight(terrain, eye, { x: a.x, y: terrain.heightAt(a.x, a.z) + 0.8, z: a.z })) return t;
    }
    stepHerd(herd, dt, { eye, speed: 0, posture: 0.6, glint: false, noises: [] }, terrain, wind);
  }
  return null;
}

describe('the five-minute rule (plan, experience pacing)', () => {
  it('from the start, something worth glassing shows within 5 minutes in 19 of 20 contracts', () => {
    const times = Array.from({ length: 20 }, (_, i) => firstSighting(1000 + i * 37));
    const ok = times.filter((t) => t !== null).length;
    expect(ok, `sightings: ${times.join(', ')}`).toBeGreaterThanOrEqual(19);
  });
});
