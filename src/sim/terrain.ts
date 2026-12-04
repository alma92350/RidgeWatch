/**
 * Greybox terrain for the Phase 0 spike (docs/DEVELOPMENT-PLAN.md, part 0.2): a seeded height function for
 * one 2×2 km district. Pure and deterministic, so the simulation (animals, bullets, line of sight) and the
 * renderer read the same ground. From Phase 2 the heights come from a baked heightmap file instead
 * (tools/bake-district.ts), behind the same `heightAt` interface.
 */
import { streamSeed } from './rng';

export interface Terrain {
  readonly seed: number;
  /** Side of the square play area in metres, centred on the origin. */
  readonly size: number;
  heightAt(x: number, z: number): number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Hash of an integer lattice point: uniform in [0, 1). */
function hash2(ix: number, iz: number, seed: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ seed;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Smooth value noise in [0, 1). */
function valueNoise(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smooth(x - ix);
  const fz = smooth(z - iz);
  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

/** Fractal sum of octaves, normalised to [0, 1). */
function fbm(x: number, z: number, seed: number, octaves: number): number {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  let f = 1;
  for (let o = 0; o < octaves; o++) {
    sum += amp * valueNoise(x * f, z * f, seed + o * 1013);
    norm += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return sum / norm;
}

export type TerrainKind = 'ridge' | 'marsh' | 'canyon' | 'winter';

/**
 * The ground of a district (plan parts 2.1, 5.1–5.3). Every kind has mountains rising at the edge.
 * - ridge (Pine Ridge): valleys and ridges, roughly 20–320 m;
 * - marsh (Marsh Flats): low and flat, shallow hollows that hold water, 22–60 m;
 * - canyon (Canyon Rim): flat-topped terraces with steep risers, cut by winding canyons;
 * - winter (Winter Valley): higher, rounder hills.
 */
export function makeTerrain(seed: number, size = 2048, kind: TerrainKind = 'ridge'): Terrain {
  const s = streamSeed(seed, 'terrain') | 0;
  const half = size / 2;
  return {
    seed,
    size,
    heightAt(x: number, z: number): number {
      const nx = x / 640;
      const nz = z / 640;
      const base = fbm(nx, nz, s, 5);
      const r = 1 - Math.abs(2 * fbm(nx * 1.7 + 13.1, nz * 1.7 - 7.3, s + 7, 4) - 1);
      const detail = fbm(nx * 9, nz * 9, s + 31, 2);
      const edge = Math.max(Math.abs(x), Math.abs(z)) / half;
      const rim = smooth(Math.min(1, Math.max(0, (edge - 0.72) / 0.5)));
      if (kind === 'marsh') return 22 + 34 * base + 3 * detail + 120 * rim;
      if (kind === 'winter') return 30 + 170 * base + 130 * r * r * base + 5 * detail + 150 * rim;
      if (kind === 'canyon') {
        // Terraces: 36 m steps with short steep risers.
        const p = 50 + 190 * base;
        const step = 36;
        const f = (p % step) / step;
        const terrace = Math.floor(p / step) * step + step * Math.pow(f, 5);
        // Canyons: where a ridged noise is near its crest, cut down steeply.
        const c = Math.abs(2 * fbm(nx * 1.3 - 4.1, nz * 1.3 + 9.7, s + 53, 4) - 1);
        const cut = c < 0.1 ? 75 * smooth(1 - c / 0.1) : 0;
        return terrace - cut + 2 * detail + 140 * rim;
      }
      return 20 + 150 * base + 90 * r * r * base + 6 * detail + 140 * rim;
    },
  };
}

/** Steepness at a point: 0 is flat, 1 is a 45° slope. */
export function slopeAt(t: Terrain, x: number, z: number, step = 2): number {
  const dx = (t.heightAt(x + step, z) - t.heightAt(x - step, z)) / (2 * step);
  const dz = (t.heightAt(x, z + step) - t.heightAt(x, z - step)) / (2 * step);
  return Math.hypot(dx, dz);
}

/**
 * Where a ray first meets the ground (marching, then bisection), or null within `maxDist`.
 * Used for the scope's aim point, and later for line of sight and bullet impacts.
 */
export function raycastTerrain(t: Terrain, o: Vec3, dir: Vec3, maxDist = 3000, step = 4): Vec3 | null {
  const len = Math.hypot(dir.x, dir.y, dir.z) || 1;
  const dx = dir.x / len;
  const dy = dir.y / len;
  const dz = dir.z / len;
  const above = (d: number): boolean => o.y + dy * d > t.heightAt(o.x + dx * d, o.z + dz * d);
  if (!above(0)) return { x: o.x, y: t.heightAt(o.x, o.z), z: o.z };
  let prev = 0;
  for (let d = step; d <= maxDist; d += step) {
    if (!above(d)) {
      let lo = prev;
      let hi = d;
      for (let i = 0; i < 20; i++) {
        const mid = (lo + hi) / 2;
        if (above(mid)) lo = mid;
        else hi = mid;
      }
      return { x: o.x + dx * hi, y: o.y + dy * hi, z: o.z + dz * hi };
    }
    prev = d;
  }
  return null;
}

/** The start of a visit: a high point inside the district, at least 250 m from its centre, looking toward it. */
export function lookout(t: Terrain): { x: number; z: number; h: number; yaw: number } {
  let best = { x: 0, z: 0, h: -Infinity };
  for (let i = 0; i < 24; i++) {
    for (let j = 0; j < 24; j++) {
      const x = -600 + i * 52;
      const z = -600 + j * 52;
      const h = t.heightAt(x, z);
      if (h > best.h && Math.hypot(x, z) > 250) best = { x, z, h };
    }
  }
  return { ...best, yaw: Math.atan2(-best.x, -best.z) + Math.PI };
}
