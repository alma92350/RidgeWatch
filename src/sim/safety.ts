/**
 * The person-safety lock (plan part 4.1; PRD "Humans are never targetable"; RW-22, RW-41).
 * Before any shot in a scene with people, the scope predicts the bullet's flight from where it is aimed and
 * refuses the shot when:
 * - the aim point is on or near a person (people are never targets);
 * - a person is within the safety radius of the aim point;
 * - the predicted path, all the way to where the bullet would come to rest, passes within the safety radius
 *   of a person;
 * - there is no backstop: the path does not meet the ground within 80 m behind the aim point.
 * It always says why. Pure: the field passes the predicted path (ballistics.ts) and the people's positions.
 */
import type { Terrain, Vec3 } from './terrain';

export const SAFETY_RADIUS = 30;
export const BACKSTOP_M = 80;

export interface SafetyInput {
  /** Where the shot is aimed (the line of sight meets the target or the ground). */
  aim: Vec3;
  /** The predicted bullet path, muzzle first, ending where it strikes the ground (or flies out of range). */
  path: Vec3[];
  /** Where the path strikes the ground, or null if it flies on (no backstop at all). */
  impact: Vec3 | null;
  persons: Vec3[];
  terrain: Terrain;
}

export interface Lock {
  allowed: boolean;
  reasons: string[];
}

/** Shortest distance from point p to segment ab (3D). */
export function segDist(p: Vec3, a: Vec3, b: Vec3): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abz = b.z - a.z;
  const len2 = abx * abx + aby * aby + abz * abz;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / len2)) : 0;
  return Math.hypot(p.x - (a.x + abx * t), p.y - (a.y + aby * t), p.z - (a.z + abz * t));
}

/** A person's centre for the checks: the middle of a standing body. */
export const bodyCentre = (p: Vec3, terrain: Terrain): Vec3 => ({ x: p.x, y: terrain.heightAt(p.x, p.z) + 0.9, z: p.z });

export function safetyLock(i: SafetyInput): Lock {
  const reasons: string[] = [];
  const people = i.persons.map((p) => bodyCentre(p, i.terrain));
  let nearestAim = Infinity;
  let nearestPath = Infinity;
  for (const p of people) {
    nearestAim = Math.min(nearestAim, Math.hypot(p.x - i.aim.x, p.y - i.aim.y, p.z - i.aim.z));
    for (let k = 1; k < i.path.length; k++) nearestPath = Math.min(nearestPath, segDist(p, i.path[k - 1] as Vec3, i.path[k] as Vec3));
    if (i.impact && i.path.length) nearestPath = Math.min(nearestPath, segDist(p, i.path[i.path.length - 1] as Vec3, i.impact));
  }
  if (nearestAim < 2) reasons.push('People are never targets.');
  else if (nearestAim < SAFETY_RADIUS) reasons.push(`A person is ${Math.round(nearestAim)} m from the aim point (safety radius ${SAFETY_RADIUS} m).`);
  if (nearestPath < SAFETY_RADIUS && nearestAim >= 2) reasons.push(`The bullet's path would pass ${Math.round(nearestPath)} m from a person (safety radius ${SAFETY_RADIUS} m).`);
  const beyond = i.impact ? Math.hypot(i.impact.x - i.aim.x, i.impact.z - i.aim.z) : Infinity;
  if (!i.impact || beyond > BACKSTOP_M) reasons.push(`No backstop: the bullet would carry on ${i.impact ? `${Math.round(beyond)} m` : 'out of sight'} past the target (limit ${BACKSTOP_M} m).`);
  return { allowed: reasons.length === 0, reasons };
}
