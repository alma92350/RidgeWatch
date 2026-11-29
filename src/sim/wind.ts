/**
 * Wind (PRD RW-03, plan part 1.2): one seeded field that the bullet, the grass, the flags and later the mirage
 * all read, so what the player sees is what the bullet feels. It varies with place (slow noise), with height
 * above the ground (stronger higher up), with time (gust fronts that travel downwind across the valley), and
 * with slope thermals (air flows up slopes in the morning and down them in the evening). Pure and seeded.
 * Speeds in m/s; the vector is the direction the air moves toward.
 */
import { Rng } from './rng';
import type { Terrain, Vec3 } from './terrain';

export interface WindOptions {
  /** Mean speed at 10 m above the ground. */
  speed: number;
  /** Direction the wind blows toward, radians (0 = toward −z, downrange; π/2 = toward +x, left to right). */
  toward: number;
  /** 0 calm and steady … 1 very gusty. */
  gustiness: number;
  /** Hour of day 0–24 (thermals: up the slopes 7–12 h, down them 17–21 h). */
  hour: number;
}

export interface WindField {
  readonly options: WindOptions;
  at(p: Vec3, t: number): Vec3;
}

function hash(ix: number, iz: number, seed: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ seed;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function noise(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz, seed);
  const b = hash(ix + 1, iz, seed);
  const c = hash(ix, iz + 1, seed);
  const d = hash(ix + 1, iz + 1, seed);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

/** Wind speed factor at `agl` metres above the ground, relative to 10 m (a log profile, at least 0.35). */
export const heightFactor = (agl: number): number => Math.max(0.35, Math.log(Math.max(0.3, agl) / 0.05) / Math.log(10 / 0.05));

/** How strongly thermals run (+ up the slopes, − down them) at an hour of the day. */
export function thermal(hour: number): number {
  if (hour >= 7 && hour <= 12) return Math.sin(((hour - 7) / 5) * Math.PI) * 0.8;
  if (hour >= 17 && hour <= 21) return -Math.sin(((hour - 17) / 4) * Math.PI) * 0.6;
  return 0;
}

/** A random but plausible day's wind for a seed. */
export function randomWind(seed: number, hour = 9): WindOptions {
  const r = Rng.stream(seed, 'wind');
  return { speed: r.range(1.5, 6), toward: r.range(0, Math.PI * 2), gustiness: r.range(0.2, 0.8), hour };
}

export function makeWind(seed: number, terrain: Terrain | null, options: WindOptions): WindField {
  const s = (Rng.stream(seed, 'wind').next() * 2 ** 31) | 0;
  const dirX = Math.sin(options.toward);
  const dirZ = -Math.cos(options.toward);
  const front = Math.max(1.5, options.speed * 1.1); // gust fronts travel downwind a little faster than the mean
  return {
    options,
    at(p: Vec3, t: number): Vec3 {
      // Place: speed ×0.75–1.25 and direction ±12°, over a few hundred metres.
      const n1 = noise(p.x / 320, p.z / 320, s);
      const n2 = noise(p.x / 260 + 17, p.z / 260 - 5, s + 7);
      const turn = (n2 - 0.5) * 0.42;
      let speed = options.speed * (0.75 + 0.5 * n1);
      // Gust fronts: bands across the wind that travel downwind.
      const along = p.x * dirX + p.z * dirZ;
      const g1 = Math.max(0, Math.sin(((along - front * t) / 260) * Math.PI * 2 + n1 * 3));
      const g2 = Math.max(0, Math.sin(((along - front * 0.8 * t) / 410) * Math.PI * 2 + 1.7));
      speed *= 1 + options.gustiness * (0.9 * g1 ** 4 + 0.5 * g2 ** 6);
      const ground = terrain ? terrain.heightAt(p.x, p.z) : 0;
      speed *= heightFactor(p.y - ground);
      const c = Math.cos(turn);
      const sn = Math.sin(turn);
      let vx = (dirX * c - dirZ * sn) * speed;
      let vz = (dirX * sn + dirZ * c) * speed;
      let vy = 0;
      // Thermals: along the slope, up in the morning, down in the evening, strongest near the ground.
      const th = thermal(options.hour);
      if (terrain && th !== 0) {
        const gx = (terrain.heightAt(p.x + 4, p.z) - terrain.heightAt(p.x - 4, p.z)) / 8;
        const gz = (terrain.heightAt(p.x, p.z + 4) - terrain.heightAt(p.x, p.z - 4)) / 8;
        const k = th * 2.5 * Math.max(0, 1 - (p.y - ground) / 40);
        vx += gx * k;
        vz += gz * k;
        vy += Math.hypot(gx, gz) * k * 0.5;
      }
      return { x: vx, y: vy, z: vz };
    },
  };
}

export interface Zones {
  /** Crosswind (m/s, + toward the shooter's right) averaged over the near, middle and far third. */
  near: number;
  mid: number;
  far: number;
  /** The call a shooter should make: weighted toward the far half, where the bullet is slowest. */
  weighted: number;
}

/** Crosswind along a line of sight from `eye` to `target` at time `t`, split in thirds. */
export function zones(w: WindField, eye: Vec3, target: Vec3, t: number): Zones {
  const dx = target.x - eye.x;
  const dz = target.z - eye.z;
  const len = Math.hypot(dx, dz) || 1;
  const rx = -dz / len; // right of the line of sight
  const rz = dx / len;
  const third = (a: number, b: number): number => {
    let sum = 0;
    const n = 8;
    for (let i = 0; i < n; i++) {
      const f = a + ((b - a) * (i + 0.5)) / n;
      const v = w.at({ x: eye.x + dx * f, y: eye.y + (target.y - eye.y) * f + 1, z: eye.z + dz * f }, t);
      sum += v.x * rx + v.z * rz;
    }
    return sum / n;
  };
  const near = third(0, 1 / 3);
  const mid = third(1 / 3, 2 / 3);
  const far = third(2 / 3, 1);
  return { near, mid, far, weighted: 0.2 * near + 0.35 * mid + 0.45 * far };
}

// ---- What the visuals read (and the test checks): a small texture of the field, and flag poses. ----

/** Wind texture range: ±MAX m/s maps to 0…255 per channel. */
export const MAX_ENCODED = 14;

export function encodeWind(vx: number, vz: number): [number, number] {
  const q = (v: number) => Math.max(0, Math.min(255, Math.round(127.5 + (v / MAX_ENCODED) * 127.5)));
  return [q(vx), q(vz)];
}

export function decodeWind(r: number, g: number): { x: number; z: number } {
  return { x: ((r - 127.5) / 127.5) * MAX_ENCODED, z: ((g - 127.5) / 127.5) * MAX_ENCODED };
}

/** Samples the field on an n×n grid over a square (centre, side) at `agl` metres above the ground. */
export function windGrid(w: WindField, terrain: Terrain | null, centre: { x: number; z: number }, side: number, n: number, t: number, agl = 0.5): Uint8Array {
  const out = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = centre.x - side / 2 + (side * (i + 0.5)) / n;
      const z = centre.z - side / 2 + (side * (j + 0.5)) / n;
      const y = (terrain ? terrain.heightAt(x, z) : 0) + agl;
      const v = w.at({ x, y, z }, t);
      const [r, g] = encodeWind(v.x, v.z);
      const k = (j * n + i) * 4;
      out[k] = r;
      out[k + 1] = g;
      out[k + 3] = 255;
    }
  }
  return out;
}

/** Bilinear read of a wind grid at a world point (what the grass shader does on the GPU). */
export function readGrid(grid: Uint8Array, centre: { x: number; z: number }, side: number, n: number, x: number, z: number): { x: number; z: number } {
  const u = ((x - (centre.x - side / 2)) / side) * n - 0.5;
  const v = ((z - (centre.z - side / 2)) / side) * n - 0.5;
  const i0 = Math.max(0, Math.min(n - 1, Math.floor(u)));
  const j0 = Math.max(0, Math.min(n - 1, Math.floor(v)));
  const i1 = Math.min(n - 1, i0 + 1);
  const j1 = Math.min(n - 1, j0 + 1);
  const fu = Math.max(0, Math.min(1, u - i0));
  const fv = Math.max(0, Math.min(1, v - j0));
  const px = (i: number, j: number) => decodeWind(grid[(j * n + i) * 4] ?? 128, grid[(j * n + i) * 4 + 1] ?? 128);
  const a = px(i0, j0);
  const b = px(i1, j0);
  const c = px(i0, j1);
  const d = px(i1, j1);
  const lerp = (p: number, q: number, f: number) => p + (q - p) * f;
  return { x: lerp(lerp(a.x, b.x, fu), lerp(c.x, d.x, fu), fv), z: lerp(lerp(a.z, b.z, fu), lerp(c.z, d.z, fu), fv) };
}

/** A flag's pose for a wind vector: heading it streams toward (radians, three.js Y rotation) and lift (0 hanging … 1 straight out). */
export function flagPose(v: { x: number; z: number }): { heading: number; lift: number } {
  const speed = Math.hypot(v.x, v.z);
  return { heading: Math.atan2(-v.z, v.x), lift: Math.min(1, speed / 7) };
}

/** Angle between two horizontal vectors, degrees. */
export function angleDeg(a: { x: number; z: number }, b: { x: number; z: number }): number {
  const d = Math.atan2(a.z, a.x) - Math.atan2(b.z, b.x);
  return Math.abs((((d * 180) / Math.PI + 540) % 360) - 180);
}
