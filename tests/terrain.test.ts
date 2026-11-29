import { makeTerrain, raycastTerrain, slopeAt } from '../src/sim/terrain';

describe('greybox terrain', () => {
  it('is the same for the same seed and differs between seeds', () => {
    const a = makeTerrain(7);
    const b = makeTerrain(7);
    const c = makeTerrain(8);
    const pts = [[0, 0], [123.4, -567.8], [-900, 900]] as const;
    for (const [x, z] of pts) expect(a.heightAt(x, z)).toBe(b.heightAt(x, z));
    expect(pts.some(([x, z]) => a.heightAt(x, z) !== c.heightAt(x, z))).toBe(true);
  });

  it('stays within a plausible range and rises toward the rim', () => {
    const t = makeTerrain(3);
    let min = Infinity;
    let max = -Infinity;
    for (let x = -1000; x <= 1000; x += 50) {
      for (let z = -1000; z <= 1000; z += 50) {
        const h = t.heightAt(x, z);
        min = Math.min(min, h);
        max = Math.max(max, h);
      }
    }
    expect(min).toBeGreaterThan(0);
    expect(max).toBeLessThan(450);
    const centre = (t.heightAt(0, 0) + t.heightAt(100, 100) + t.heightAt(-100, 50)) / 3;
    const rim = (t.heightAt(1020, 0) + t.heightAt(0, -1020) + t.heightAt(-1020, 1020)) / 3;
    expect(rim).toBeGreaterThan(centre);
  });

  it('is continuous (no cliffs between neighbouring samples)', () => {
    const t = makeTerrain(11);
    for (let x = -1000; x < 1000; x += 37) expect(Math.abs(t.heightAt(x + 1, 200) - t.heightAt(x, 200))).toBeLessThan(5);
    expect(slopeAt(t, 0, 0)).toBeGreaterThanOrEqual(0);
  });

  it('finds where a downward ray meets the ground', () => {
    const t = makeTerrain(5);
    const o = { x: 0, y: t.heightAt(0, 0) + 50, z: 0 };
    const hit = raycastTerrain(t, o, { x: 1, y: -0.5, z: 0 });
    expect(hit).not.toBeNull();
    if (!hit) return;
    expect(Math.abs(hit.y - t.heightAt(hit.x, hit.z))).toBeLessThan(0.05);
    expect(raycastTerrain(t, { x: 0, y: 2000, z: 0 }, { x: 1, y: 0.2, z: 0 }, 500)).toBeNull();
  });
});
