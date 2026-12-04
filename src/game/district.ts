import { heightmapTerrain, type HeightmapMeta } from '../sim/heightmap';
import type { DistrictSpec } from '../sim/district';
import { makeTerrain, type Terrain } from '../sim/terrain';

/** Loads a district's baked heightmap (cached by the service worker for offline play); falls back to the seeded ground. */
export async function loadDistrict(spec: DistrictSpec): Promise<Terrain> {
  try {
    const [meta, bin] = await Promise.all([fetch(`./districts/${spec.id}.json`).then((r) => r.json() as Promise<HeightmapMeta>), fetch(`./districts/${spec.id}.bin`).then((r) => r.arrayBuffer())]);
    return heightmapTerrain(meta, new Uint16Array(bin));
  } catch {
    return makeTerrain(spec.seed, spec.size, spec.kind);
  }
}
