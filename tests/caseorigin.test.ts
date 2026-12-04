import { describe, expect, it } from 'vitest';
import { caseOrigin } from '../src/game/casefield';
import { DISTRICTS } from '../src/sim/district';
import { lookout, makeTerrain } from '../src/sim/terrain';

describe('case scenes stand on dry, flat ground in every valley (parts 5.8–5.9)', () => {
  it('never under the lake, never off the map', () => {
    for (const d of DISTRICTS) {
      const t = makeTerrain(d.seed, d.size, d.kind);
      const look = lookout(t);
      const o = caseOrigin(t, look, d.lake);
      expect(Math.abs(o.x)).toBeLessThan(t.size / 2);
      expect(Math.abs(o.z)).toBeLessThan(t.size / 2);
      if (d.lake !== null) for (const [dx, dz] of [[0, 0], [40, 0], [-40, 0], [0, 40], [0, -40]]) expect(t.heightAt(o.x + dx!, o.z + dz!), `${d.id}`).toBeGreaterThan(d.lake + 1);
    }
  }, 30_000);
});
