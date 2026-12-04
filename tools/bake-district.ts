/**
 * Bakes every district of Alder Reach (plan parts 2.1, 5.1–5.3): samples each seeded terrain into a 16-bit
 * heightmap and writes public/districts/<id>.bin (+ .json). Runs before every build (npm "prebuild"), so CI
 * makes the same files every time from the same seeds. About 0.5 MB each, far inside the 8 MB pack budget.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { bakeHeightmap } from '../src/sim/heightmap';
import { makeTerrain } from '../src/sim/terrain';
import { DISTRICTS } from '../src/sim/district';

mkdirSync('public/districts', { recursive: true });
for (const d of DISTRICTS) {
  const t = makeTerrain(d.seed, d.size, d.kind);
  const { meta, data } = bakeHeightmap(t, d.samples, 0, 512);
  writeFileSync(`public/districts/${d.id}.bin`, Buffer.from(data.buffer));
  writeFileSync(`public/districts/${d.id}.json`, JSON.stringify(meta));
  console.log(`baked ${d.name}: ${meta.n}×${meta.n}, ${(data.byteLength / 1024).toFixed(0)} KB`);
}
