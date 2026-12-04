/**
 * Other wildlife (plan parts 5.4–5.5; PRD species table, RW-36, RW-37): wolves, bear, fox, hare and
 * waterfowl. None is a rifle target: hares and waterfowl never (census and protection roles), wolves and
 * bears only under a named problem-animal permit (predators.ts). They notice the player through the
 * shared detection model (detect.ts) and flee. Wolves patrol as a pack and make the landscape of fear:
 * grazers keep away from where they are (animal.ts). Pure and seeded.
 */
import type { Stimulus } from './animal';
import { detectRate, hearRate, type Sense } from './detect';
import { Rng } from './rng';
import type { Terrain } from './terrain';
import type { WindField } from './wind';

export type WildKind = 'wolf' | 'bear' | 'fox' | 'hare' | 'duck';

export const WILD: Record<WildKind, { sense: Sense; eyeH: number; size: { l: number; h: number }; speed: number; label: string; plural: string }> = {
  wolf: { sense: { sight: 1.2, sightRange: 350, hearing: 1.4, smell: 2.2, smellRange: 500 }, eyeH: 0.75, size: { l: 1.3, h: 0.85 }, speed: 10, label: 'a wolf', plural: 'wolves' },
  bear: { sense: { sight: 0.5, sightRange: 160, hearing: 1, smell: 2.6, smellRange: 600 }, eyeH: 1.1, size: { l: 2, h: 1.3 }, speed: 8, label: 'a bear', plural: 'bears' },
  fox: { sense: { sight: 1, sightRange: 200, hearing: 1.6, smell: 1.8, smellRange: 300 }, eyeH: 0.4, size: { l: 0.8, h: 0.45 }, speed: 9, label: 'a fox', plural: 'foxes' },
  hare: { sense: { sight: 1.1, sightRange: 120, hearing: 1.5, smell: 0.8, smellRange: 120 }, eyeH: 0.3, size: { l: 0.55, h: 0.35 }, speed: 11, label: 'a hare', plural: 'hares' },
  duck: { sense: { sight: 1.5, sightRange: 250, hearing: 1.2, smell: 0, smellRange: 0 }, eyeH: 0.2, size: { l: 0.45, h: 0.3 }, speed: 12, label: 'waterfowl', plural: 'waterfowl' },
};

export interface Wild {
  id: number;
  kind: WildKind;
  x: number;
  z: number;
  heading: number;
  speed: number;
  /** Home range centre (the pack's patrol centre; a flock's water). */
  home: { x: number; z: number };
  awareness: number;
  fleeing: boolean;
  /** Pack or flock it belongs to. */
  group: number;
  alive: boolean;
}

export interface WildPlan {
  wolves: number;
  bears: number;
  foxes: number;
  hares: number;
  ducks: number;
}

export interface Wildlife {
  t: number;
  list: Wild[];
  rng: number;
}

/** Places wildlife 200–850 m from `near`: wolves as one pack, waterfowl as a flock on the water, the rest alone. */
export function spawnWild(seed: number, terrain: Terrain, near: { x: number; z: number }, plan: WildPlan, lake: number | null): Wildlife {
  const r = Rng.stream(seed, 'animals');
  const lim = terrain.size / 2 - 120;
  const list: Wild[] = [];
  const at = (water: boolean): { x: number; z: number } | null => {
    for (let i = 0; i < 300; i++) {
      const d = r.range(200, 850);
      const a = r.range(0, Math.PI * 2);
      const x = near.x + Math.cos(a) * d;
      const z = near.z + Math.sin(a) * d;
      if (Math.abs(x) > lim || Math.abs(z) > lim) continue;
      const h = terrain.heightAt(x, z);
      const wet = lake !== null && h < lake - 0.5;
      if (water ? wet : !wet && (lake === null || h > lake + 2)) return { x, z };
    }
    return null;
  };
  const add = (kind: WildKind, p: { x: number; z: number }, group: number) => list.push({ id: list.length, kind, x: p.x + r.range(-8, 8), z: p.z + r.range(-8, 8), heading: r.range(0, Math.PI * 2), speed: 0, home: { ...p }, awareness: 0, fleeing: false, group, alive: true });
  let group = 0;
  if (plan.wolves > 0) {
    const p = at(false);
    if (p) {
      for (let i = 0; i < plan.wolves; i++) add('wolf', p, group);
      group++;
    }
  }
  if (plan.ducks > 0 && lake !== null) {
    const p = at(true);
    if (p) {
      for (let i = 0; i < plan.ducks; i++) add('duck', p, group);
      group++;
    }
  }
  for (const [kind, n] of [['bear', plan.bears], ['fox', plan.foxes], ['hare', plan.hares]] as const) {
    for (let i = 0; i < n; i++) {
      const p = at(false);
      if (p) add(kind, p, group++);
    }
  }
  return { t: 0, list, rng: r.state };
}

/** Steps the wildlife (call at ~10 Hz): wolves patrol, the others graze or rest; anything that notices the player flees. */
export function stepWild(w: Wildlife, dt: number, s: Stimulus, terrain: Terrain, wind: WindField): void {
  const r = new Rng(0);
  r.state = w.rng;
  w.t += dt;
  const lim = terrain.size / 2 - 60;
  for (const a of w.list) {
    if (!a.alive) continue;
    const spec = WILD[a.kind];
    const det = detectRate({ x: a.x, z: a.z, eyeH: spec.eyeH, sense: spec.sense, look: a.fleeing ? 1.4 : 1 }, s, terrain, wind, w.t);
    let gain = (det.sight + det.scent) * dt;
    for (const n of s.noises) gain += hearRate(spec.sense.hearing, a, n) * (n.loudness >= 0.5 ? 1 : (s.hearMul ?? 1));
    a.awareness = Math.max(0, Math.min(1, a.awareness + gain - dt * 0.1));
    if (a.awareness > 0.7) a.fleeing = true;
    else if (a.awareness < 0.3) a.fleeing = false;
    if (a.fleeing) {
      // Away from the player; a flock flies off together low over the water, the rest run.
      a.heading = Math.atan2(a.z - s.eye.z, a.x - s.eye.x) + (r.next() - 0.5) * 0.4;
      a.speed = spec.speed;
    } else if (a.kind === 'wolf') {
      // The pack patrols a loop around its centre, trotting.
      const ang = w.t * 0.004 + a.group;
      const tx = a.home.x + Math.cos(ang) * 260;
      const tz = a.home.z + Math.sin(ang) * 260;
      a.heading = Math.atan2(tz - a.z, tx - a.x) + (r.next() - 0.5) * 0.3;
      a.speed = Math.hypot(tx - a.x, tz - a.z) > 15 ? 2.2 : 0.4;
    } else {
      if (r.next() < dt * 0.1) a.heading += (r.next() - 0.5) * 2;
      const home = Math.hypot(a.home.x - a.x, a.home.z - a.z);
      if (home > 60) a.heading = Math.atan2(a.home.z - a.z, a.home.x - a.x);
      a.speed = a.kind === 'duck' ? 0.3 : r.next() < 0.3 ? 0.6 : 0;
    }
    const nx = a.x + Math.cos(a.heading) * a.speed * dt;
    const nz = a.z + Math.sin(a.heading) * a.speed * dt;
    a.x = Math.max(-lim, Math.min(lim, nx));
    a.z = Math.max(-lim, Math.min(lim, nz));
    // Once well away, calm down where it is.
    if (a.fleeing && Math.hypot(a.x - s.eye.x, a.z - s.eye.z) > 700) {
      a.fleeing = false;
      a.awareness = 0.2;
      a.home = { x: a.x, z: a.z };
    }
  }
  w.rng = r.state;
}

/** Where wolves are now: the landscape of fear for grazers (animal.ts keeps groups away from these). */
export const wolvesAt = (w: Wildlife): Array<{ x: number; z: number }> => w.list.filter((a) => a.alive && a.kind === 'wolf').map((a) => ({ x: a.x, z: a.z }));

/** The first wild animal a segment passes through (a rough body box), or null. */
export function hitWild(w: Wildlife, ground: (x: number, z: number) => number, p: { x: number; y: number; z: number }, q: { x: number; y: number; z: number }, water: number | null = null): { f: number; id: number } | null {
  let best: { f: number; id: number } | null = null;
  for (const a of w.list) {
    if (!a.alive) continue;
    const s = WILD[a.kind].size;
    const g = a.kind === 'duck' && water !== null ? Math.max(water, ground(a.x, a.z)) : ground(a.x, a.z);
    // Closest approach of the segment to the body centre, against a sphere of the body's half-length.
    const c = { x: a.x, y: g + s.h * 0.6, z: a.z };
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const dz = q.z - p.z;
    const l2 = dx * dx + dy * dy + dz * dz;
    if (l2 === 0) continue;
    const f = Math.max(0, Math.min(1, ((c.x - p.x) * dx + (c.y - p.y) * dy + (c.z - p.z) * dz) / l2));
    const d = Math.hypot(p.x + dx * f - c.x, p.y + dy * f - c.y, p.z + dz * f - c.z);
    if (d < s.l * 0.45 && (!best || f < best.f)) best = { f, id: a.id };
  }
  return best;
}
