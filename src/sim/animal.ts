/**
 * Animals (plan part 2.3; PRD "Animal awareness", RW-05): groups of deer and boar with routines, and an
 * awareness score per animal built from sight, sound and scent, weighted per species. Five states: unaware,
 * curious (head up), alert (stamps, stares), spooked (flees), panic (the alarm spreads). Pure and seeded: the
 * scene steps at 10 Hz from the player's stimulus; rendering reads the state.
 */
import { lineOfSight } from './readability';
import { detectRate, hearRate } from './detect';
import { Rng } from './rng';
import type { Terrain, Vec3 } from './terrain';
import type { WindField } from './wind';
import type { Age } from './ecology';

export type Species = 'deer' | 'boar';
export type Sex = 'f' | 'm';
export type Awareness = 'unaware' | 'curious' | 'alert' | 'spooked' | 'panic';
export type Activity = 'graze' | 'walk' | 'bed' | 'flee' | 'watch';

export interface Animal {
  id: number;
  species: Species;
  sex: Sex;
  age: Age;
  group: number;
  role: 'lead' | 'sentinel' | 'follower';
  x: number;
  z: number;
  heading: number;
  speed: number;
  activity: Activity;
  state: Awareness;
  awareness: number;
  goal: { x: number; z: number };
  /** Where the last alarming stimulus came from (to look at, or flee from). */
  threat: { x: number; z: number } | null;
  stateTime: number;
  alive: boolean;
}

export interface Group {
  id: number;
  species: Species;
  home: { x: number; z: number };
  members: number[];
  /** Seconds left of the group alarm. */
  alarm: number;
}

export interface Herd {
  t: number;
  hour: number;
  animals: Animal[];
  groups: Group[];
  rng: number;
  /** Hunting pressure in this district (part 3.1): 1 = undisturbed; higher notices faster. */
  wariness?: number;
}

/** What the animals can sense of the player this step. */
export interface Stimulus {
  eye: Vec3;
  /** Ground speed, m/s. */
  speed: number;
  /** 0 prone … 1 standing: how much of a silhouette the player shows. */
  posture: number;
  /** Scope glint toward the animals (scoped with the sun behind the player). */
  glint: boolean;
  /** Sounds this step: a shot is loudness 1, a footstep ~0.02 walking, ~0.08 running. */
  noises: Array<{ x: number; z: number; loudness: number }>;
  /** Wolves nearby (plan part 5.4): the landscape of fear. */
  predators?: Array<{ x: number; z: number }>;
  /** Weather (plan part 5.7): rain and snow mask footsteps; fog and night hide the player. */
  sightMul?: number;
  hearMul?: number;
  scentMul?: number;
}

/** An ordinary walking pace (m/s): above 1 m/s the footsteps carry. A teleport counts as a walk there. */
export const WALK_MS = 1.2;

export const SENSES: Record<Species, { sight: number; sightRange: number; hearing: number; smell: number; smellRange: number }> = {
  deer: { sight: 1, sightRange: 330, hearing: 1, smell: 1.2, smellRange: 280 },
  boar: { sight: 0.35, sightRange: 140, hearing: 0.9, smell: 1.7, smellRange: 380 },
};

const THRESH = { curious: 0.22, alert: 0.48, spooked: 0.8 };

/** Activity a species prefers at an hour of the day (PRD species table). */
export function routine(species: Species, hour: number): Activity {
  const h = ((hour % 24) + 24) % 24;
  if (species === 'deer') return (h >= 4.5 && h < 9.5) || (h >= 16.5 && h < 21.5) ? 'graze' : h >= 21.5 || h < 4.5 ? 'graze' : 'bed';
  return h >= 19 || h < 6.5 ? 'graze' : 'bed';
}

function makeGroup(id: number, species: Species, home: { x: number; z: number }, size: number, rng: Rng, animals: Animal[]): Group {
  const g: Group = { id, species, home, members: [], alarm: 0 };
  const classes: Array<[Sex, Age]> = species === 'deer' ? [['f', 'adult'], ['f', 'adult'], ['f', 'young'], ['f', 'yearling'], ['m', 'young'], ['f', 'old'], ['m', 'yearling'], ['f', 'adult']] : [['f', 'adult'], ['f', 'adult'], ['f', 'young'], ['m', 'young'], ['f', 'young'], ['f', 'yearling'], ['m', 'yearling'], ['f', 'young']];
  for (let i = 0; i < size; i++) {
    const [sex, age] = classes[i % classes.length] as [Sex, Age];
    const a: Animal = {
      id: animals.length,
      species,
      sex,
      age,
      group: id,
      role: i === 0 ? 'lead' : i === 1 && species === 'deer' ? 'sentinel' : 'follower',
      x: home.x + rng.range(-20, 20),
      z: home.z + rng.range(-20, 20),
      heading: rng.range(0, Math.PI * 2),
      speed: 0,
      activity: 'graze',
      state: 'unaware',
      awareness: 0,
      goal: { ...home },
      threat: null,
      stateTime: rng.range(0, 10),
      alive: true,
    };
    animals.push(a);
    g.members.push(a.id);
  }
  return g;
}

/** A solitary male (an adult boar or a deer stag outside the rut). */
function makeSolitary(id: number, species: Species, home: { x: number; z: number }, rng: Rng, animals: Animal[], age: Age = 'adult'): Group {
  const g = makeGroup(id, species, home, 1, rng, animals);
  const a = animals[animals.length - 1] as Animal;
  a.sex = 'm';
  a.age = age;
  a.role = 'lead';
  return g;
}

export interface SpawnPlan {
  deerGroups: number;
  boarGroups: number;
  solitary: number;
  /**
   * Place groups where the player can glass them from `near` (the start): 180–650 m away with a clear line
   * of sight over the terrain where any such ground exists. Off: anywhere 200–900 m (tests and the range).
   */
  inView?: boolean;
}

/** Places groups on open, gentle ground away from water: in view of `near` (plan.inView) or 200–900 m from it. */
export function spawnHerd(seed: number, terrain: Terrain, near: { x: number; z: number }, plan: SpawnPlan, hour = 6.5, lake: number | null = null): Herd {
  const rng = Rng.stream(seed, 'animals');
  const animals: Animal[] = [];
  const groups: Group[] = [];
  const lim = terrain.size / 2 - 60;
  const open = (x: number, z: number): boolean => {
    if (Math.abs(x) > lim || Math.abs(z) > lim) return false;
    const h = terrain.heightAt(x, z);
    if (lake !== null && h < lake + 2) return false;
    return Math.hypot(terrain.heightAt(x + 3, z) - terrain.heightAt(x - 3, z), terrain.heightAt(x, z + 3) - terrain.heightAt(x, z - 3)) / 6 < 0.35;
  };
  const eye = { x: near.x, y: terrain.heightAt(near.x, near.z) + 1.7, z: near.z };
  const used: Array<{ x: number; z: number }> = [];
  const spot = (): { x: number; z: number } => {
    // In view: glassable from the start, not on top of another group, and with room to flee (not by the edge).
    for (let i = 0; plan.inView && i < 300; i++) {
      const r = rng.range(180, 650);
      const a = rng.range(0, Math.PI * 2);
      const x = near.x + Math.cos(a) * r;
      const z = near.z + Math.sin(a) * r;
      if (Math.max(Math.abs(x), Math.abs(z)) > terrain.size / 2 - 220) continue;
      if (!open(x, z) || used.some((u) => Math.hypot(u.x - x, u.z - z) < 120)) continue;
      if (!lineOfSight(terrain, eye, { x, y: terrain.heightAt(x, z) + 1.2, z })) continue;
      used.push({ x, z });
      return { x, z };
    }
    for (let i = 0; i < 400; i++) {
      const r = rng.range(200, 900);
      const a = rng.range(0, Math.PI * 2);
      const x = near.x + Math.cos(a) * r;
      const z = near.z + Math.sin(a) * r;
      const lim = terrain.size / 2 - 60;
      if (Math.abs(x) > lim || Math.abs(z) > lim) continue;
      const h = terrain.heightAt(x, z);
      if (lake !== null && h < lake + 2) continue;
      const s = Math.hypot(terrain.heightAt(x + 3, z) - terrain.heightAt(x - 3, z), terrain.heightAt(x, z + 3) - terrain.heightAt(x, z - 3)) / 6;
      if (s < 0.35) return { x, z };
    }
    return { x: near.x + 400, z: near.z };
  };
  for (let i = 0; i < plan.deerGroups; i++) groups.push(makeGroup(groups.length, 'deer', spot(), 4 + Math.floor(rng.next() * 4), rng, animals));
  for (let i = 0; i < plan.boarGroups; i++) groups.push(makeGroup(groups.length, 'boar', spot(), 4 + Math.floor(rng.next() * 4), rng, animals));
  // Lone males alternate boar and deer; a district with none of one species gets none of it (part 3.1).
  const loneOf = (i: number): 'deer' | 'boar' => (plan.boarGroups === 0 && plan.deerGroups > 0 ? 'deer' : plan.deerGroups === 0 && plan.boarGroups > 0 ? 'boar' : i % 2 === 0 ? 'boar' : 'deer');
  for (let i = 0; i < plan.solitary; i++) groups.push(makeSolitary(groups.length, loneOf(i), spot(), rng, animals, i % 3 === 2 ? 'old' : 'adult'));
  return { t: 0, hour, animals, groups, rng: rng.state };
}

export const stateOf = (v: number): Awareness => (v >= THRESH.spooked ? 'spooked' : v >= THRESH.alert ? 'alert' : v >= THRESH.curious ? 'curious' : 'unaware');

/** How quickly an animal is noticing the player this step (per second), and the parts that made it up. */
export function senseRate(a: Animal, s: Stimulus, terrain: Terrain, wind: WindField, t: number): { sight: number; scent: number } {
  // The shared detection model (detect.ts): watchers use the same function.
  const look = a.activity === 'graze' ? 0.5 : a.role === 'sentinel' || a.state !== 'unaware' ? 1.4 : 1;
  return detectRate({ x: a.x, z: a.z, eyeH: a.species === 'deer' ? 1.3 : 0.7, sense: SENSES[a.species], look }, s, terrain, wind, t);
}

/** Steps the herd by `dt` seconds (call at ~10 Hz). Mutates and returns the herd. */
export function stepHerd(h: Herd, dt: number, s: Stimulus, terrain: Terrain, wind: WindField): Herd {
  const rng = new Rng(0);
  rng.state = h.rng;
  h.t += dt;
  h.hour = (h.hour + dt / 3600) % 24;
  for (const g of h.groups) g.alarm = Math.max(0, g.alarm - dt);
  // The landscape of fear (PRD, plan part 5.4): grazers drift their range away from wolves within 300 m.
  if (s.predators?.length) {
    for (const g of h.groups) {
      let near: { x: number; z: number; d: number } | null = null;
      for (const p of s.predators) {
        const d = Math.hypot(p.x - g.home.x, p.z - g.home.z);
        if (d < 300 && (!near || d < near.d)) near = { ...p, d };
      }
      if (near) {
        const k = (dt * 1.5) / Math.max(1, near.d);
        g.home = { x: g.home.x + (g.home.x - near.x) * k, z: g.home.z + (g.home.z - near.z) * k };
      }
    }
  }
  for (const a of h.animals) {
    if (!a.alive) continue;
    const g = h.groups[a.group] as Group;
    const sense = SENSES[a.species];
    const r = senseRate(a, s, terrain, wind, h.t);
    let gain = (r.sight + r.scent) * dt;
    // Sound: footsteps nearby, and shots (which carry far and alarm at once).
    for (const n of s.noises) gain += hearRate(sense.hearing, a, n) * (n.loudness >= 0.5 ? 1 : (s.hearMul ?? 1));
    gain *= h.wariness ?? 1;
    if (gain > 0.004) a.threat = { x: s.eye.x, z: s.eye.z };
    // A wolf close by alarms them like a hunter would, and they flee from the wolf.
    let wolfGain = 0;
    for (const p of s.predators ?? []) {
      const d = Math.hypot(p.x - a.x, p.z - a.z);
      if (d < 120) {
        const g2 = dt * 0.9 * (1 - d / 120);
        if (g2 > wolfGain) {
          wolfGain = g2;
          if (g2 > gain) a.threat = { x: p.x, z: p.z };
        }
      }
    }
    gain += wolfGain;
    if (g.alarm > 0) gain = Math.max(gain, dt * 0.9);
    // A leaky score: faint, distant hints settle below the thresholds; only a strong or growing signal crosses them.
    a.awareness = Math.max(0, Math.min(1, a.awareness + gain - dt * 0.12));
    const before = a.state;
    a.state = g.alarm > 0 ? (a.awareness >= THRESH.spooked ? 'panic' : stateOf(a.awareness)) : stateOf(a.awareness);
    if (a.state !== before) a.stateTime = 0;
    a.stateTime += dt;
    // A spooked animal raises the group alarm: everyone flees together.
    if ((a.state === 'spooked' || a.state === 'panic') && g.alarm <= 0) g.alarm = 25;

    // Behaviour from the state and the routine.
    const want = routine(a.species, h.hour);
    if (a.state === 'spooked' || a.state === 'panic') {
      a.activity = 'flee';
      const from = a.threat ?? { x: s.eye.x, z: s.eye.z };
      const away = Math.atan2(a.z - from.z, a.x - from.x);
      a.heading = away + (rng.next() - 0.5) * 0.3;
      a.speed = a.species === 'deer' ? 9 : 7;
      // Once well away, the group settles on a new home and calms down slowly.
      if (Math.hypot(a.x - from.x, a.z - from.z) > 650) {
        g.home = { x: a.x, z: a.z };
        a.awareness = Math.min(a.awareness, THRESH.alert + 0.05);
        g.alarm = 0;
      }
    } else if (a.state === 'alert' || a.state === 'curious') {
      a.activity = 'watch';
      a.speed = 0;
      if (a.threat) a.heading = Math.atan2(a.threat.z - a.z, a.threat.x - a.x);
    } else if (want === 'bed') {
      a.activity = 'bed';
      a.speed = 0;
    } else {
      // Graze and drift: followers stay near the lead, the lead wanders around the home.
      const lead = h.animals[g.members[0] as number] as Animal;
      const anchor = a.role === 'lead' ? g.home : { x: lead.x, z: lead.z };
      if (Math.hypot(a.goal.x - a.x, a.goal.z - a.z) < 2 || rng.next() < dt * 0.05) {
        const spread = a.role === 'lead' ? 45 : 14;
        a.goal = { x: anchor.x + (rng.next() - 0.5) * spread * 2, z: anchor.z + (rng.next() - 0.5) * spread * 2 };
      }
      const toGoal = Math.hypot(a.goal.x - a.x, a.goal.z - a.z);
      a.activity = toGoal > 6 ? 'walk' : 'graze';
      a.speed = a.activity === 'walk' ? 0.7 : 0.05;
      a.heading = Math.atan2(a.goal.z - a.z, a.goal.x - a.x);
    }
    const nx = a.x + Math.cos(a.heading) * a.speed * dt;
    const nz = a.z + Math.sin(a.heading) * a.speed * dt;
    const lim = terrain.size / 2 - 40;
    if (Math.abs(nx) < lim && Math.abs(nz) < lim) {
      a.x = nx;
      a.z = nz;
    } else {
      // The valley's edge: slide along it. Before, an animal fleeing toward the edge never moved again while
      // still "fleeing" (bounding on the spot; owner report). Cornered, a fleeing group stops and stands
      // watching instead.
      // Run along the edge at full speed, whichever way takes it farther from the threat (out of a corner too).
      const step = a.speed * dt;
      const from = a.threat ?? { x: s.eye.x, z: s.eye.z };
      const inside = (x: number, z: number) => Math.abs(x) <= lim && Math.abs(z) <= lim;
      const options = [
        { x: a.x + step, z: a.z },
        { x: a.x - step, z: a.z },
        { x: a.x, z: a.z + step },
        { x: a.x, z: a.z - step },
      ].filter((p) => inside(p.x, p.z));
      // Prefer moves that do not head back toward the threat; among them the one that gains most distance.
      const far = (p: { x: number; z: number }) => Math.hypot(p.x - from.x, p.z - from.z);
      const pick = options.sort((p, q) => far(q) - far(p))[0];
      const cx = pick ? pick.x : Math.max(-lim, Math.min(lim, a.x));
      const cz = pick ? pick.z : Math.max(-lim, Math.min(lim, a.z));
      const moved = Math.hypot(cx - a.x, cz - a.z);
      if (moved > 1e-6) a.heading = Math.atan2(cz - a.z, cx - a.x);
      a.x = cx;
      a.z = cz;
      if (moved < a.speed * dt * 0.35) {
        a.speed = 0;
        if (a.activity === 'flee') {
          a.activity = 'watch';
          g.home = { x: a.x, z: a.z };
          a.awareness = Math.min(a.awareness, THRESH.alert + 0.05);
          g.alarm = 0;
        }
      }
    }
  }
  h.rng = rng.state;
  return h;
}
