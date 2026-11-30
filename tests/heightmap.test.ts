import { bakeHeightmap, heightmapTerrain } from '../src/sim/heightmap';
import { makeTerrain } from '../src/sim/terrain';
import { PINE_RIDGE } from '../src/sim/district';

describe('baked heightmap (part 2.1)', () => {
  const t = makeTerrain(PINE_RIDGE.seed, PINE_RIDGE.size);
  const { meta, data } = bakeHeightmap(t, PINE_RIDGE.samples, 0, 512);
  const h = heightmapTerrain(meta, data);

  it('matches the seeded ground closely at sample points and between them', () => {
    let worst = 0;
    for (let x = -1000; x <= 1000; x += 37) for (let z = -1000; z <= 1000; z += 41) worst = Math.max(worst, Math.abs(h.heightAt(x, z) - t.heightAt(x, z)));
    expect(worst).toBeLessThan(1.5); // 4 m spacing, bilinear
  });

  it('is the same bake every time from the same seed', () => {
    const again = bakeHeightmap(makeTerrain(PINE_RIDGE.seed, PINE_RIDGE.size), PINE_RIDGE.samples, 0, 512);
    expect(again.data).toEqual(data);
    expect(data.byteLength).toBeLessThan(600 * 1024);
  });
});
