/**
 * Spike B, readability (docs/DEVELOPMENT-PLAN.md, part 0.3; PRD RW-09 and the readability gate): can players
 * tell species, sex and age class through the scope at 400 m? This module is the pure part: the balanced,
 * seeded set of trials, where to place each animal so it can be seen, and scoring. No DOM, no Math.random.
 */
import { AGES, type Age } from './ecology';
import { Rng } from './rng';
import type { Terrain, Vec3 } from './terrain';

export type Species = 'deer' | 'boar';
export type Sex = 'f' | 'm';
export type Pose = 'standing' | 'grazing';
export type Facing = 'broadside' | 'quartering';

export interface AnimalSpec {
  species: Species;
  sex: Sex;
  age: Age;
  pose: Pose;
  facing: Facing;
}

export interface Answer {
  species: Species;
  /** 'unknown' is the right answer for young of the year, whose sex cannot be told at range. */
  sex: Sex | 'unknown';
  age: Age;
  ms: number;
}

/** Six deer and six boar covering every class a cull plan names. */
const SET: ReadonlyArray<Pick<AnimalSpec, 'species' | 'sex' | 'age'>> = [
  { species: 'deer', sex: 'f', age: 'adult' },
  { species: 'deer', sex: 'm', age: 'adult' },
  { species: 'deer', sex: 'f', age: 'yearling' },
  { species: 'deer', sex: 'm', age: 'yearling' },
  { species: 'deer', sex: 'f', age: 'young' },
  { species: 'deer', sex: 'm', age: 'old' },
  { species: 'boar', sex: 'f', age: 'adult' },
  { species: 'boar', sex: 'm', age: 'adult' },
  { species: 'boar', sex: 'f', age: 'yearling' },
  { species: 'boar', sex: 'm', age: 'yearling' },
  { species: 'boar', sex: 'm', age: 'young' },
  { species: 'boar', sex: 'm', age: 'old' },
];

/** The 12 trials of one test, shuffled, with random pose and facing. Same seed, same test. */
export function makeTrials(seed: number): AnimalSpec[] {
  const rng = Rng.stream(seed, 'animals');
  const list: AnimalSpec[] = SET.map((s) => ({ ...s, pose: rng.next() < 0.4 ? 'grazing' : 'standing', facing: rng.next() < 0.7 ? 'broadside' : 'quartering' }));
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [list[i], list[j]] = [list[j] as AnimalSpec, list[i] as AnimalSpec];
  }
  return list;
}

export const sexCorrect = (t: AnimalSpec, a: Answer): boolean => (t.age === 'young' ? a.sex === 'unknown' : a.sex === t.sex);

export interface Scores {
  trials: number;
  species: number;
  sex: number;
  /** Species and sex both right: the PRD gate measure (spike target 85%, Phase 2 target 90%). */
  speciesAndSex: number;
  age: number;
  medianMs: number;
}

export function score(trials: readonly AnimalSpec[], answers: readonly Answer[]): Scores {
  const n = Math.min(trials.length, answers.length);
  let sp = 0;
  let sx = 0;
  let both = 0;
  let age = 0;
  for (let i = 0; i < n; i++) {
    const t = trials[i] as AnimalSpec;
    const a = answers[i] as Answer;
    const s1 = a.species === t.species;
    const s2 = sexCorrect(t, a);
    if (s1) sp++;
    if (s2) sx++;
    if (s1 && s2) both++;
    if (a.age === t.age) age++;
  }
  const ms = answers.slice(0, n).map((a) => a.ms).sort((x, y) => x - y);
  const pct = (k: number) => (n ? Math.round((1000 * k) / n) / 10 : 0);
  return { trials: n, species: pct(sp), sex: pct(sx), speciesAndSex: pct(both), age: pct(age), medianMs: ms[Math.floor(ms.length / 2)] ?? 0 };
}

export const AGE_LABELS: Record<Age, string> = { young: 'Young', yearling: 'Yearling', adult: 'Adult', old: 'Old' };
export { AGES };

/**
 * A spot `distance` metres from `eye`, roughly along `yaw` (camera convention: forward is −sin, −cos), on
 * ground gentle enough to stand on, inside the district, with a clear line of sight to the animal's body.
 * `blocked(a, b)` lets the caller add obstacles (trees). Widens the search to all bearings if needed.
 */
export function findSpot(t: Terrain, eye: Vec3, yaw: number, distance: number, rng: Rng, blocked: (a: Vec3, b: Vec3) => boolean = () => false): (Vec3 & { bearing: number }) | null {
  const lim = t.size / 2 - 40;
  for (let tries = 0; tries < 400; tries++) {
    const spread = tries < 150 ? 0.7 : Math.PI;
    const b = yaw + rng.range(-spread, spread);
    const x = eye.x - Math.sin(b) * distance;
    const z = eye.z - Math.cos(b) * distance;
    if (Math.abs(x) > lim || Math.abs(z) > lim) continue;
    const y = t.heightAt(x, z);
    const dx = (t.heightAt(x + 2, z) - t.heightAt(x - 2, z)) / 4;
    const dz = (t.heightAt(x, z + 2) - t.heightAt(x, z - 2)) / 4;
    if (Math.hypot(dx, dz) > 0.45) continue;
    const target = { x, y: y + 0.7, z };
    if (!lineOfSight(t, eye, target)) continue;
    if (blocked(eye, target)) continue;
    return { x, y, z, bearing: b };
  }
  return null;
}

/** True when the ground never rises above the straight line from `a` to `b` (ignoring the last 2 m). */
export function lineOfSight(t: Terrain, a: Vec3, b: Vec3): boolean {
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  const steps = Math.max(8, Math.ceil(len / 4));
  for (let i = 1; i < steps; i++) {
    const f = i / steps;
    if (len * (1 - f) < 2) break;
    const x = a.x + (b.x - a.x) * f;
    const z = a.z + (b.z - a.z) * f;
    if (t.heightAt(x, z) > a.y + (b.y - a.y) * f - 0.2) return false;
  }
  return true;
}
