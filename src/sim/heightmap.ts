/**
 * Baked heightmaps (plan part 2.1, PRD "Terrain"): a district's ground as a square grid of 16-bit heights,
 * made offline by tools/bake-district.ts and loaded at run time. Read with bilinear interpolation behind the
 * same `Terrain` interface as the seeded greybox, so the simulation never knows the difference. Pure.
 */
import type { Terrain } from './terrain';

export interface HeightmapMeta {
  /** Samples per side (n × n). */
  n: number;
  /** Side of the district in metres, centred on the origin. */
  size: number;
  /** Height of sample value 0 and of 65535, metres. */
  min: number;
  max: number;
  seed: number;
}

export function heightmapTerrain(meta: HeightmapMeta, data: Uint16Array): Terrain {
  const { n, size, min, max } = meta;
  const scale = (max - min) / 65535;
  const step = size / (n - 1);
  const half = size / 2;
  const at = (i: number, j: number) => min + (data[Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))] ?? 0) * scale;
  return {
    seed: meta.seed,
    size,
    heightAt(x: number, z: number): number {
      const u = (x + half) / step;
      const v = (z + half) / step;
      const i = Math.floor(u);
      const j = Math.floor(v);
      const fu = u - i;
      const fv = v - j;
      const a = at(i, j);
      const b = at(i + 1, j);
      const c = at(i, j + 1);
      const d = at(i + 1, j + 1);
      return a + (b - a) * fu + (c - a) * fv + (a - b - c + d) * fu * fv;
    },
  };
}

/** Samples a terrain into a heightmap (the bake). */
export function bakeHeightmap(t: Terrain, n: number, min: number, max: number): { meta: HeightmapMeta; data: Uint16Array } {
  const data = new Uint16Array(n * n);
  const step = t.size / (n - 1);
  const half = t.size / 2;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const h = t.heightAt(-half + i * step, -half + j * step);
      data[j * n + i] = Math.round(Math.min(1, Math.max(0, (h - min) / (max - min))) * 65535);
    }
  }
  return { meta: { n, size: t.size, min, max, seed: t.seed }, data };
}
