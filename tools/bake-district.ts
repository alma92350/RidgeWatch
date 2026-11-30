/**
 * Bakes the Pine Ridge district (plan part 2.1): samples the seeded terrain into a 16-bit heightmap and writes
 * public/districts/pine-ridge.bin (+ .json). Runs before every build (npm "prebuild"), so CI makes the
 * same file every time from the same seed. Later districts add hand-painted masks and erosion here.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { bakeHeightmap } from '../src/sim/heightmap';
import { makeTerrain } from '../src/sim/terrain';
import { PINE_RIDGE } from '../src/sim/district';

const t = makeTerrain(PINE_RIDGE.seed, PINE_RIDGE.size);
const { meta, data } = bakeHeightmap(t, PINE_RIDGE.samples, 0, 512);
mkdirSync('public/districts', { recursive: true });
writeFileSync('public/districts/pine-ridge.bin', Buffer.from(data.buffer));
writeFileSync('public/districts/pine-ridge.json', JSON.stringify(meta));
console.log(`baked Pine Ridge: ${meta.n}×${meta.n}, ${(data.byteLength / 1024).toFixed(0)} KB`);
