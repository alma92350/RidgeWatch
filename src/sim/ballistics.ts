/**
 * Ballistics (PRD RW-02, plan part 1.1): a fixed-step bullet with gravity, quadratic drag against the air
 * (so wind drifts it), and a small spin drift that grows with flight time. Angle (uphill, downhill) needs no
 * rule of its own: gravity acts straight down whatever the slope, so steep shots drop less than their line
 * of sight suggests. Pure and deterministic: the same inputs give bit-identical shots, so a shot replays
 * from its seed. All numbers are gameplay values (src/content/gear.ts), never real ballistics advice.
 */
import type { RifleSpec } from '../content/gear';
import type { Vec3 } from './terrain';

export const G = 9.81;
/** Integration step, s (a bullet moves about a metre per step). */
export const DT = 1 / 800;

export type WindAt = (p: Vec3, t: number) => Vec3;
export interface Hit {
  /** Fraction along the segment where the hit happened. */
  f: number;
  id: string;
}

export interface ShotInput {
  origin: Vec3;
  /** Bore direction (any length). */
  dir: Vec3;
  rifle: RifleSpec;
  wind?: WindAt;
  /** Targets: returns the first hit on the segment a→b, or null. */
  collide?: (a: Vec3, b: Vec3) => Hit | null;
  ground?: (x: number, z: number) => number;
  maxTime?: number;
}

export interface ShotResult {
  impact: Vec3 | null;
  /** Id of what was hit: a target id, 'ground', or null (flew out of range). */
  hit: string | null;
  time: number;
  speed: number;
  /** Positions every 10 ms, for the trace and the replay. */
  path: Vec3[];
}

const add = (a: Vec3, b: Vec3, k = 1): Vec3 => ({ x: a.x + b.x * k, y: a.y + b.y * k, z: a.z + b.z * k });
const len = (a: Vec3): number => Math.hypot(a.x, a.y, a.z);
const norm = (a: Vec3): Vec3 => {
  const l = len(a) || 1;
  return { x: a.x / l, y: a.y / l, z: a.z / l };
};
const cross = (a: Vec3, b: Vec3): Vec3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const UP: Vec3 = { x: 0, y: 1, z: 0 };

export function fireShot(s: ShotInput): ShotResult {
  const d = norm(s.dir);
  let p = { ...s.origin };
  let v = { x: d.x * s.rifle.muzzleVelocity, y: d.y * s.rifle.muzzleVelocity, z: d.z * s.rifle.muzzleVelocity };
  const right = norm(cross(d, UP));
  const path: Vec3[] = [{ ...p }];
  const maxT = s.maxTime ?? 3;
  let t = 0;
  let step = 0;
  while (t < maxT) {
    const w = s.wind ? s.wind(p, t) : { x: 0, y: 0, z: 0 };
    const wk = s.rifle.windK;
    const rel = { x: v.x - w.x * wk, y: v.y - w.y * wk, z: v.z - w.z * wk };
    const k = s.rifle.dragK * len(rel);
    const spin = s.rifle.spinK * t;
    const a = { x: -k * rel.x + right.x * spin, y: -k * rel.y - G, z: -k * rel.z + right.z * spin };
    v = add(v, a, DT);
    const next = add(p, v, DT);
    t += DT;
    const hit = s.collide?.(p, next);
    if (hit) {
      const at = add(p, { x: next.x - p.x, y: next.y - p.y, z: next.z - p.z }, hit.f);
      path.push(at);
      return { impact: at, hit: hit.id, time: t - DT * (1 - hit.f), speed: len(v), path };
    }
    if (s.ground) {
      const g = s.ground(next.x, next.z);
      if (next.y <= g) {
        const g0 = s.ground(p.x, p.z);
        const f = (p.y - g0) / Math.max(1e-9, p.y - g0 - (next.y - g));
        const at = add(p, { x: next.x - p.x, y: next.y - p.y, z: next.z - p.z }, Math.min(1, Math.max(0, f)));
        path.push(at);
        return { impact: at, hit: 'ground', time: t, speed: len(v), path };
      }
    }
    p = next;
    if (++step % 8 === 0) path.push({ ...p });
  }
  return { impact: null, hit: null, time: t, speed: len(v), path };
}

/** The bore's direction from a line of sight, turned up by `up` and right by `right` (mrad). */
export function boreFrom(aim: Vec3, upMrad: number, rightMrad: number): Vec3 {
  const f = norm(aim);
  const r = norm(cross(f, UP));
  const u = cross(r, f);
  return norm(add(add(f, u, Math.tan(upMrad / 1000)), r, Math.tan(rightMrad / 1000)));
}

/** Where the bore starts: `sightHeight` below the eye, in the scope's own frame. */
export function boreOrigin(eye: Vec3, aim: Vec3, rifle: RifleSpec): Vec3 {
  const f = norm(aim);
  const u = cross(norm(cross(f, UP)), f);
  return add(eye, u, -rifle.sightHeight);
}

/** Height of the path above (+) or below (−) the level line of sight at distance `d` down the −z axis. */
function heightAt(path: Vec3[], d: number): number | null {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1] as Vec3;
    const b = path[i] as Vec3;
    if (-b.z >= d) {
      const f = (d + a.z) / (a.z - b.z);
      return a.y + (b.y - a.y) * f;
    }
  }
  return null;
}

/** Bore elevation (mrad above the line of sight) that puts the bullet back on the line of sight at `zeroM`. */
export function zeroAngle(rifle: RifleSpec, zeroM: number): number {
  let lo = 0;
  let hi = 20;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    const r = fireShot({ origin: { x: 0, y: -rifle.sightHeight, z: 0 }, dir: boreFrom({ x: 0, y: 0, z: -1 }, mid, 0), rifle, maxTime: 2 * (zeroM / rifle.muzzleVelocity) + 0.5 });
    const h = heightAt(r.path, zeroM) ?? -1;
    if (h < 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export interface CardRow {
  range: number;
  /** Hold or dial up this much (mrad) to hit at this range. */
  elevation: number;
  /** Drift for a 1 m/s full-value crosswind from the left (mrad, to the right), spin drift excluded. */
  windPerMs: number;
  /** Spin drift alone (mrad, to the right). */
  spin: number;
  time: number;
  speed: number;
}

/** The range card for a rifle zeroed at `zeroM`, level ground, still air. */
export function rangeCard(rifle: RifleSpec, zeroM = 100, ranges = [100, 150, 200, 250, 300, 350, 400, 450, 500, 550, 600]): CardRow[] {
  const z = zeroAngle(rifle, zeroM);
  const origin = { x: 0, y: -rifle.sightHeight, z: 0 };
  const dir = boreFrom({ x: 0, y: 0, z: -1 }, z, 0);
  const calm = fireShot({ origin, dir, rifle, maxTime: 2.5 });
  const still = fireShot({ origin, dir, rifle: { ...rifle, spinK: 0 }, maxTime: 2.5 });
  const windy = fireShot({ origin, dir, rifle: { ...rifle, spinK: 0 }, wind: () => ({ x: 1, y: 0, z: 0 }), maxTime: 2.5 });
  const lateral = (path: Vec3[], d: number): number => {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1] as Vec3;
      const b = path[i] as Vec3;
      if (-b.z >= d) return a.x + (b.x - a.x) * ((d + a.z) / (a.z - b.z));
    }
    return 0;
  };
  const timeAt = (d: number): { time: number; speed: number } => {
    // Path points are 10 ms apart: interpolate the flight time from the index.
    for (let i = 1; i < calm.path.length; i++) {
      const a = calm.path[i - 1] as Vec3;
      const b = calm.path[i] as Vec3;
      if (-b.z >= d) {
        const f = (d + a.z) / (a.z - b.z);
        const t = (i - 1 + f) * 8 * DT;
        const segLen = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
        return { time: t, speed: segLen / (8 * DT) };
      }
    }
    return { time: 0, speed: 0 };
  };
  return ranges.map((range) => {
    const drop = heightAt(calm.path, range) ?? 0;
    return {
      range,
      elevation: Math.round((-drop / range) * 1000 * 100) / 100,
      windPerMs: Math.round(((lateral(windy.path, range) - lateral(still.path, range)) / range) * 1000 * 100) / 100,
      spin: Math.round(((lateral(calm.path, range) - lateral(still.path, range)) / range) * 1000 * 100) / 100,
      ...timeAt(range),
    };
  });
}
