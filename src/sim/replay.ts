/**
 * The shot replay (PRD RW-45, plan part 2.8): after a recovery, a teaching trace of the shot. It shows the
 * flight in two views (from the side against the line of sight, and from above against the aim line), the
 * crosswind in the near, middle and far thirds, the drop, the hold used against the ideal hold, and grades
 * for the trigger and the timing. It never shows the animal or any wound. Pure.
 */
import type { RifleSpec } from '../content/gear';
import { boreFrom, boreOrigin, fireShot, type WindAt } from './ballistics';
import type { Vec3 } from './terrain';
import type { Zones } from './wind';

export interface TeachInput {
  eye: Vec3;
  /** Aim direction at the break (line of sight). */
  aim: Vec3;
  rifle: RifleSpec;
  /** Bore angle for the zero, mrad. */
  zero: number;
  /** Dial (or hold) used, mrad. */
  hold: { elev: number; wind: number };
  /** The trigger's error at the break, mrad. */
  error: { x: number; y: number };
  jerk: number;
  wind?: WindAt;
  /** Distance to the aim point along the line of sight, m. */
  range: number;
  zones: Zones;
  /** Breaking in the natural pause, or on a held breath and for how long. */
  pause: boolean;
  breathHeld: number;
}

export interface Trace {
  range: number;
  /** Side view: [distance, height above the line of sight (m)]. */
  side: Array<[number, number]>;
  /** Top view: [distance, drift right of the aim line (m)]. */
  top: Array<[number, number]>;
  zones: Zones;
  /** Where a clean break would have struck, relative to the aim point, mrad (+ up, + right). */
  offset: { up: number; right: number };
  /** Where this shot struck, relative to the aim point, mrad. */
  actual: { up: number; right: number };
  hold: { elev: number; wind: number };
  ideal: { elev: number; wind: number };
  /** Bullet drop below the bore line at the aim point, mrad (what the zero and dial had to lift). */
  drop: number;
  trigger: { grade: 'clean' | 'slight jerk' | 'jerked'; jerk: number };
  timing: { grade: 'in the natural pause' | 'held breath' | 'held too long' | 'mid-breath' };
}

const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(a.x, a.y, a.z) || 1;
  return { x: a.x / l, y: a.y / l, z: a.z / l };
};

/** The shot's frame: forward along the line of sight, right (level) and up (square to both). */
function frame(aim: Vec3) {
  const f = norm(aim);
  const r = norm({ x: -f.z, y: 0, z: f.x });
  const u = { x: r.y * f.z - r.z * f.y, y: r.z * f.x - r.x * f.z, z: r.x * f.y - r.y * f.x };
  return { f, r, u };
}

/** Point on the path where it crosses `range` along the line of sight, in the shot's frame (m). */
function at(path: Vec3[], eye: Vec3, fr: ReturnType<typeof frame>, range: number): { up: number; right: number } | null {
  for (let i = 1; i < path.length; i++) {
    const a = sub(path[i - 1] as Vec3, eye);
    const b = sub(path[i] as Vec3, eye);
    const da = dot(a, fr.f);
    const db = dot(b, fr.f);
    if (db >= range && da < range) {
      const k = (range - da) / (db - da);
      const p = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k };
      return { up: dot(p, fr.u), right: dot(p, fr.r) };
    }
  }
  return null;
}

export function teachShot(i: TeachInput): Trace {
  const fr = frame(i.aim);
  const maxTime = Math.min(3, (i.range / i.rifle.muzzleVelocity) * 2.5 + 0.2);
  const shoot = (up: number, right: number) => fireShot({ origin: boreOrigin(i.eye, i.aim, i.rifle), dir: boreFrom(i.aim, up, right), rifle: i.rifle, wind: i.wind, maxTime }).path;
  const real = shoot(i.zero + i.hold.elev + i.error.y, i.hold.wind + i.error.x);
  const clean = shoot(i.zero + i.hold.elev, i.hold.wind);
  const noGravityLift = at(shoot(i.zero + i.hold.elev, 0), i.eye, fr, i.range);
  const mrad = (m: number) => (m / i.range) * 1000;
  const c = at(clean, i.eye, fr, i.range) ?? { up: 0, right: 0 };
  const r = at(real, i.eye, fr, i.range) ?? c;
  const offset = { up: mrad(c.up), right: mrad(c.right) };
  const actual = { up: mrad(r.up), right: mrad(r.right) };
  const ideal = { elev: i.hold.elev - offset.up, wind: i.hold.wind - offset.right };
  // Drop: how far below the straight bore line the bullet is at the aim point.
  const boreLift = Math.tan((i.zero + i.hold.elev) / 1000) * i.range;
  const drop = noGravityLift ? mrad(boreLift - noGravityLift.up - i.rifle.sightHeight) : 0;
  const side: Array<[number, number]> = [];
  const top: Array<[number, number]> = [];
  const step = Math.max(1, Math.floor(real.length / 60));
  for (let k = 0; k < real.length; k += step) {
    const p = sub(real[k] as Vec3, i.eye);
    const d = dot(p, fr.f);
    if (d > i.range * 1.05) break;
    side.push([d, dot(p, fr.u)]);
    top.push([d, dot(p, fr.r)]);
  }
  side.push([i.range, r.up]);
  top.push([i.range, r.right]);
  const trigger = { grade: i.jerk < 0.1 ? 'clean' : i.jerk < 0.4 ? 'slight jerk' : 'jerked', jerk: i.jerk } as const;
  const timing = { grade: i.pause ? 'in the natural pause' : i.breathHeld > 6 ? 'held too long' : i.breathHeld > 0 ? 'held breath' : 'mid-breath' } as const;
  return { range: i.range, side, top, zones: i.zones, offset, actual, hold: i.hold, ideal, drop, trigger, timing };
}
