import { spawnHerd } from '../src/sim/animal';
import { layCourse } from '../src/sim/course';
import { DISTRICTS, districtById } from '../src/sim/district';
import { bakeHeightmap, heightmapTerrain } from '../src/sim/heightmap';
import { lineOfSight } from '../src/sim/readability';
import { lookout, makeTerrain, slopeAt } from '../src/sim/terrain';

const sample = (f: (x: number, z: number) => number) => {
  const out: number[] = [];
  for (let x = -700; x <= 700; x += 25) for (let z = -700; z <= 700; z += 25) out.push(f(x, z));
  return out;
};
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

describe('the districts of Alder Reach (plan parts 5.1–5.3)', () => {
  it('each bakes deterministically into a pack far inside the 8 MB budget, heights inside the bake range', () => {
    for (const d of DISTRICTS) {
      const t = makeTerrain(d.seed, d.size, d.kind);
      const a = bakeHeightmap(t, d.samples, 0, 512);
      expect(a.data.byteLength).toBeLessThan(8 * 1024 * 1024);
      expect(bakeHeightmap(makeTerrain(d.seed, d.size, d.kind), d.samples, 0, 512).data).toEqual(a.data);
      const hs = sample(t.heightAt);
      expect(Math.min(...hs)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...hs)).toBeLessThanOrEqual(512);
    }
  }, 60_000); // eight full bakes: seconds on a slow CI runner

  it('each plays differently: the marsh holds water, the canyon is steep, the winter valley is high', () => {
    const t = (id: string) => {
      const d = districtById(id);
      return { d, t: makeTerrain(d.seed, d.size, d.kind) };
    };
    const marsh = t('marsh-flats');
    const water = sample(marsh.t.heightAt).filter((h) => h < (marsh.d.lake as number)).length / sample(marsh.t.heightAt).length;
    expect(water).toBeGreaterThan(0.1);
    expect(water).toBeLessThan(0.6);
    const steep = (x: { t: ReturnType<typeof makeTerrain> }) => sample((a, b) => slopeAt(x.t, a, b)).filter((s) => s > 0.8).length;
    expect(steep(t('canyon-rim'))).toBeGreaterThan(steep(t('pine-ridge')) * 2);
    expect(mean(sample(t('winter-valley').t.heightAt))).toBeGreaterThan(mean(sample(marsh.t.heightAt)) + 40);
  });

  it('in every valley the herd starts in view and the field course lays out from the lookout', () => {
    for (const d of DISTRICTS) {
      const base = makeTerrain(d.seed, d.size, d.kind);
      const { meta, data } = bakeHeightmap(base, d.samples, 0, 512);
      const terrain = heightmapTerrain(meta, data); // what the game plays on
      const start = lookout(terrain);
      const eye = { x: start.x, y: start.h + 1.7, z: start.z };
      let good = 0;
      for (let i = 0; i < 10; i++) {
        const h = spawnHerd(300 + i * 17, terrain, start, { ...d.herd, inView: true }, 7, d.lake);
        const seen = h.groups.filter((g) => Math.hypot(g.home.x - eye.x, g.home.z - eye.z) < 650 && lineOfSight(terrain, eye, { x: g.home.x, y: terrain.heightAt(g.home.x, g.home.z) + 1.2, z: g.home.z })).length;
        if (seen >= 2) good++;
      }
      expect(good, d.name).toBeGreaterThanOrEqual(8);
      expect(layCourse(5, terrain, start, d.lake).length, d.name).toBeGreaterThanOrEqual(5);
    }
  });
});
