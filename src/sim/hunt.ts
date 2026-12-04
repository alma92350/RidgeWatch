/**
 * The hunt's rules (plan parts 2.4–2.5; PRD "The shot", RW-08, RW-27). Pure:
 * - the clean-shot check (range for the position, posture, overlap, backstop/skyline, legal light, moving);
 * - hit zones on an animal's body (vitals, gut, leg, graze) and what each does;
 * - the follow-up after a hit: mark, wait, inspect the strike site, follow sign (or a dog), find, finish.
 * No gore anywhere: outcomes are reactions and sign, described plainly.
 */
import type { Animal } from './animal';
import type { Stance, Support } from '../body/shooter';
import type { Terrain, Vec3 } from './terrain';

// ---- Body shape (matches the greybox models' proportions) ----

export interface Body {
  /** Centre of the body ellipsoid, and its half-length, half-height, half-width (m). */
  c: Vec3;
  l: number;
  h: number;
  w: number;
  /** Unit vector the animal faces (horizontal). */
  f: { x: number; z: number };
}

const SCALE = { young: 0.58, yearling: 0.84, adult: 1, old: 1.04 } as const;

/** A bedded animal lies low: the view squashes it to this share of its height, 5 cm into the grass. */
export const BED_SQUASH = 0.55;

export function bodyOf(a: Animal, ground: number): Body {
  const male = a.sex === 'm' && a.age !== 'young';
  // Bedded (resting, or a wounded animal found lying up): the body the bullet meets is where the view draws it.
  const sy = a.activity === 'bed' ? BED_SQUASH : 1;
  const base = a.activity === 'bed' ? ground - 0.05 : ground;
  if (a.species === 'deer') {
    const k = SCALE[a.age] * (male ? 1.1 : 1);
    const leg = 0.78 * k;
    const ry = 0.3 * k;
    return { c: { x: a.x, y: base + (leg + ry * 0.8) * sy, z: a.z }, l: 0.78 * k, h: ry * sy, w: 0.24 * k, f: { x: Math.cos(a.heading), z: Math.sin(a.heading) } };
  }
  const k = (a.age === 'young' ? 0.45 : SCALE[a.age]) * (male ? 1.15 : 1);
  const ry = 0.34 * k;
  return { c: { x: a.x, y: base + (0.36 * k + ry * 0.75) * sy, z: a.z }, l: 0.66 * k, h: ry * sy, w: 0.27 * k, f: { x: Math.cos(a.heading), z: Math.sin(a.heading) } };
}

/** A point in the body's own frame: along (+ forward), up, side (m). */
function local(b: Body, p: Vec3): { along: number; up: number; side: number } {
  const dx = p.x - b.c.x;
  const dz = p.z - b.c.z;
  return { along: dx * b.f.x + dz * b.f.z, up: p.y - b.c.y, side: -dx * b.f.z + dz * b.f.x };
}

/** First hit of the segment a→b on the body ellipsoid (fraction along it), or null. */
export function hitBody(b: Body, a: Vec3, c: Vec3): number | null {
  const pa = local(b, a);
  const pc = local(b, c);
  // Scale to a unit sphere and intersect.
  const o = { x: pa.along / b.l, y: pa.up / b.h, z: pa.side / b.w };
  const d = { x: (pc.along - pa.along) / b.l, y: (pc.up - pa.up) / b.h, z: (pc.side - pa.side) / b.w };
  const A = d.x * d.x + d.y * d.y + d.z * d.z;
  const B = 2 * (o.x * d.x + o.y * d.y + o.z * d.z);
  const C = o.x * o.x + o.y * o.y + o.z * o.z - 1;
  const disc = B * B - 4 * A * C;
  if (disc < 0 || A === 0) return null;
  const t = (-B - Math.sqrt(disc)) / (2 * A);
  return t >= 0 && t <= 1 ? t : null;
}

export type Zone = 'vitals' | 'gut' | 'leg' | 'graze';

/** Which part of the body a hit point is in. The vitals sit behind the shoulder, in the lower-middle of the chest. */
export function zoneOf(b: Body, p: Vec3): Zone {
  const q = local(b, p);
  const u = q.along / b.l;
  const v = q.up / b.h;
  if (Math.abs(q.side) > b.w * 0.98 && Math.abs(v) > 0.85) return 'graze';
  if (v < -0.75) return 'leg';
  if (u > 0.15 && u < 0.62 && v > -0.6 && v < 0.35) return 'vitals';
  if (u > 0.62) return 'leg'; // front edge: shoulder and leg
  return 'gut';
}

export interface Outcome {
  zone: Zone | 'miss';
  /** Metres the animal runs before it goes down (clean) or beds (wounded). */
  run: number;
  /** Seconds until it goes down (clean) or beds (wounded). */
  down: number;
  wounded: boolean;
  /** What the shooter sees at the shot (no gore). */
  reaction: string;
}

export function outcomeOf(zone: Zone | 'miss', r: () => number): Outcome {
  switch (zone) {
    case 'vitals':
      return { zone, run: 15 + r() * 50, down: 4 + r() * 8, wounded: false, reaction: 'hunched and dashed off' };
    case 'gut':
      return { zone, run: 150 + r() * 150, down: 90 + r() * 60, wounded: true, reaction: 'kicked out and walked off hunched' };
    case 'leg':
      return { zone, run: 200 + r() * 150, down: 120 + r() * 60, wounded: true, reaction: 'stumbled and ran off limping' };
    case 'graze':
      return { zone, run: 400, down: 0, wounded: false, reaction: 'jumped and ran off with the group' };
    default:
      return { zone: 'miss', run: 400, down: 0, wounded: false, reaction: 'ran off with the group' };
  }
}

/** What the strike site shows when inspected (no gore). */
export function strikeSign(zone: Zone | 'miss'): string {
  switch (zone) {
    case 'vitals':
      return 'Hair and plenty of sign: hit through the chest. It will not have gone far.';
    case 'gut':
      return 'Darker hair and little sign: hit far back. Give it time before you follow.';
    case 'leg':
      return 'A little hair and uneven tracks: a leg. It can go a long way.';
    case 'graze':
      return 'Cut hair only: a graze. The animal is unhurt.';
    default:
      return 'Nothing but tracks: a clean miss. Every shot is checked.';
  }
}

// ---- The clean-shot check ----

export interface CheckInput {
  eye: Vec3;
  target: Animal;
  others: readonly Animal[];
  terrain: Terrain;
  stance: Stance;
  support: Support;
  hour: number;
  /** A shorter limit than the position allows (the Wren dart rifle: 40 m). */
  maxRange?: number;
  /** A night boar order with the thermal optic (plan part 5.7): boar may be shot after dark; deer never. */
  nightOrder?: boolean;
}

export interface Check {
  ok: boolean;
  /** Plain reasons (empty when ok). Skyline and no backstop are violations, the rest doubtful shots. */
  issues: string[];
  violation: boolean;
}

/** Ethical range (m) for a position: the steadier, the further. */
export function ethicalRange(stance: Stance, support: Support): number {
  if (support === 'bipod' || support === 'bipod-loaded') return 330;
  if (stance === 'prone') return 280;
  if (stance === 'sitting' || support !== 'none') return 200;
  return 110;
}

export const legalLight = (hour: number): boolean => hour >= 5.5 && hour <= 21;

export function cleanShotCheck(i: CheckInput): Check {
  const issues: string[] = [];
  const a = i.target;
  const dx = a.x - i.eye.x;
  const dz = a.z - i.eye.z;
  const d = Math.hypot(dx, dz);
  const max = Math.min(ethicalRange(i.stance, i.support), i.maxRange ?? Infinity);
  if (d > max) issues.push(i.maxRange !== undefined && i.maxRange <= max ? `too far for a dart (${Math.round(d)} m, limit ${max} m)` : `too far for this position (${Math.round(d)} m, limit ${max} m)`);
  // Posture: broadside, or quartering slightly. |sin| of the angle between heading and line of sight.
  const side = Math.abs((Math.cos(a.heading) * dz - Math.sin(a.heading) * dx) / (d || 1));
  if (side < 0.6) issues.push('not broadside: wait for it to turn');
  if (a.activity === 'bed') issues.push('lying down: wait for it to stand');
  if (a.speed > 1.2) issues.push('moving too fast');
  else if (a.speed > 0.3 && d > 120) issues.push('walking: only a close shot at a walking animal');
  // Overlap: another animal near the line within 25 m before or behind the target.
  for (const o of i.others) {
    if (o.id === a.id || !o.alive) continue;
    const t = ((o.x - i.eye.x) * dx + (o.z - i.eye.z) * dz) / (d * d);
    if (t < (d - 25) / d || t > (d + 25) / d) continue;
    const lateral = Math.abs((o.x - i.eye.x) * dz - (o.z - i.eye.z) * dx) / d;
    if (lateral < 1.6) {
      issues.push('another animal in front of or behind it');
      break;
    }
  }
  // Backstop: the line through the animal must meet the ground within 80 m behind it (never a skyline).
  const ground = i.terrain.heightAt(a.x, a.z);
  const tgt = { x: a.x, y: ground + 0.8, z: a.z };
  let backstop = false;
  for (let m = 2; m <= 80; m += 2) {
    const f = (d + m) / d;
    const x = i.eye.x + dx * f;
    const z = i.eye.z + dz * f;
    const y = i.eye.y + (tgt.y - i.eye.y) * f;
    if (i.terrain.heightAt(x, z) >= y) {
      backstop = true;
      break;
    }
  }
  if (!backstop) issues.push('no backstop: the bullet would fly on over the skyline');
  const lightOk = legalLight(i.hour) || (!!i.nightOrder && i.target.species === 'boar');
  if (!lightOk) issues.push(i.nightOrder ? 'deer are never shot at night' : 'outside legal light');
  return { ok: issues.length === 0, issues, violation: !backstop || !lightOk };
}

// ---- The follow-up ----

export type FollowPhase = 'none' | 'running' | 'down' | 'bedded' | 'recovered' | 'lost';

export interface Follow {
  phase: FollowPhase;
  animalId: number;
  zone: Zone | 'miss';
  /** Where it stood at the shot (the strike site) and where it is now. */
  site: { x: number; z: number };
  pos: { x: number; z: number };
  /** Sign every ~10 m along its way, for the player to follow. */
  trail: Array<{ x: number; z: number }>;
  /** Seconds since the shot. */
  t: number;
  inspected: boolean;
  dog: boolean;
  /** Times it was pushed on by following too early. */
  pushed: number;
}

/** The recommended wait before following a wounded animal (s). */
export const WAIT_S = 60;

export function startFollow(a: Animal, zone: Zone | 'miss'): Follow {
  return { phase: zone === 'vitals' || zone === 'gut' || zone === 'leg' ? 'running' : 'none', animalId: a.id, zone, site: { x: a.x, z: a.z }, pos: { x: a.x, z: a.z }, trail: [{ x: a.x, z: a.z }], t: 0, inspected: false, dog: false, pushed: 0 };
}

/** Adds sign to the trail as the animal moves; returns the follow. */
export function trackMove(f: Follow, x: number, z: number): Follow {
  const last = f.trail[f.trail.length - 1] as { x: number; z: number };
  if (Math.hypot(x - last.x, z - last.z) >= 10) f.trail.push({ x, z });
  f.pos = { x, z };
  return f;
}

/** Following within this distance of a bedded wounded animal, before the wait is over, pushes it on. */
export function tooEarly(f: Follow, player: { x: number; z: number }): boolean {
  return f.phase === 'bedded' && f.t < WAIT_S + 30 && Math.hypot(player.x - f.pos.x, player.z - f.pos.z) < 80;
}
