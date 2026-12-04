/**
 * Case scenes (Phase 4): the things and people a case puts in the valley. Pure data and small helpers;
 * evidence (`evidence.ts`) and interventions (`interventions.ts`) read and change it, the field draws it.
 * People are never targets: they appear here only as positions the safety lock keeps shots away from,
 * and as watchers.
 */
import type { Watcher } from './watchers';

export type PropKind = 'snare' | 'truck' | 'tent' | 'generator' | 'floodlight' | 'mast' | 'bait' | 'gate' | 'carcass' | 'raptor' | 'boat' | 'crate' | 'census-cam' | 'plot';

export interface Prop {
  id: string;
  kind: PropKind;
  x: number;
  z: number;
  heading: number;
  /** Moved, opened, freed or shot before it was recorded: the scene is no longer as found. */
  disturbed: boolean;
  /** Snares: what is caught. */
  caught?: 'alive' | 'dead' | null;
  freed?: boolean;
  /** Trucks: plate (invented), tagged, a tyre out. Equipment: disabled. Bait: shattered. Gates: closed. */
  plate?: string;
  tagged?: boolean;
  disabled?: boolean;
  closed?: boolean;
  /** A camera trap the player placed watching this prop, and a scale card placed beside it. */
  camera?: boolean;
  scale?: boolean;
}

export interface Person {
  id: string;
  /** What they are, in plain words for the evidence log (never a target). */
  role: 'poacher' | 'driver' | 'buyer' | 'lookout' | 'trafficker' | 'census officer';
  x: number;
  z: number;
  /** Timed moves: at `t` seconds, walk to `to` (a prop id or a point) and do `action` there. */
  plan: Array<{ t: number; to: string | { x: number; z: number }; action?: Act }>;
  /** Index of the plan step in progress. */
  step: number;
  /** What they are doing now (for photographs). */
  doing: string;
  watcher?: Watcher;
  gone?: boolean;
}

/** What people do at the end of a move: their actions are the evidence (arcs 1–3). */
export type Act = 'check-snare' | 'set-snare' | 'handover' | 'drive-off' | 'camp' | 'lay-bait' | 'load' | 'move-camera' | 'alter-plot' | 'sell-tags';

const DOING: Record<Act | 'arrive', string> = {
  'check-snare': 'checking a snare',
  'set-snare': 'setting a snare',
  handover: 'handing over a sack',
  camp: 'at the camp',
  'drive-off': 'gone',
  'lay-bait': 'laying poisoned bait',
  load: 'loading crates',
  'move-camera': 'turning the census camera away from the trail',
  'alter-plot': 'pulling up a browse-plot marker',
  'sell-tags': 'selling hunting tags',
  arrive: 'standing about',
};

export interface CaseScene {
  t: number;
  props: Prop[];
  people: Person[];
  /** Rangers called (`signal`): they arrive this many seconds later. */
  rangersAt: number | null;
  log: string[];
}

export const newScene = (props: Prop[], people: Person[]): CaseScene => ({ t: 0, props, people, rangersAt: null, log: [] });
export const prop = (kind: PropKind, id: string, x: number, z: number, extra: Partial<Prop> = {}): Prop => ({ id, kind, x, z, heading: 0, disturbed: false, ...extra });
export const person = (id: string, role: Person['role'], x: number, z: number, plan: Person['plan'] = []): Person => ({ id, role, x, z, plan, step: 0, doing: 'standing about' });

/** Sizes for photographs and hit tests: width, height, depth (m), and the height of its centre. */
export const PROP_SIZE: Record<PropKind, { w: number; h: number; d: number; y: number }> = {
  snare: { w: 0.4, h: 0.4, d: 0.4, y: 0.3 },
  truck: { w: 5, h: 2, d: 2, y: 1.1 },
  tent: { w: 3, h: 2, d: 3, y: 1 },
  generator: { w: 1, h: 0.8, d: 0.7, y: 0.4 },
  floodlight: { w: 0.6, h: 0.5, d: 0.4, y: 3.2 },
  mast: { w: 0.35, h: 8, d: 0.35, y: 4 },
  bait: { w: 0.5, h: 0.4, d: 0.5, y: 0.2 },
  gate: { w: 4, h: 1.3, d: 0.2, y: 0.65 },
  carcass: { w: 1.5, h: 0.6, d: 0.6, y: 0.3 },
  raptor: { w: 1.2, h: 0.3, d: 0.6, y: 0.15 },
  boat: { w: 4.5, h: 1, d: 1.6, y: 0.5 },
  crate: { w: 1, h: 0.7, d: 0.7, y: 0.35 },
  'census-cam': { w: 0.3, h: 1.2, d: 0.3, y: 0.9 },
  plot: { w: 3, h: 1.2, d: 3, y: 0.6 },
};

/** People within `r` metres of a point (for "is the truck empty?"). */
export const peopleNear = (s: CaseScene, x: number, z: number, r: number): Person[] => s.people.filter((p) => !p.gone && Math.hypot(p.x - x, p.z - z) < r);

/** Moves people along their plans (walking 1.3 m/s, driving 8 m/s). Returns what they did this step. */
export function stepPeople(s: CaseScene, dt: number): Array<{ person: string; action: string; prop?: string }> {
  s.t += dt;
  const done: Array<{ person: string; action: string; prop?: string }> = [];
  for (const p of s.people) {
    if (p.gone) continue;
    const st = p.plan[p.step];
    if (!st || s.t < st.t) continue;
    const target = typeof st.to === 'string' ? s.props.find((q) => q.id === st.to) : st.to;
    if (!target) {
      p.step++;
      continue;
    }
    const speed = st.action === 'drive-off' ? 8 : 1.3;
    const dx = target.x - p.x;
    const dz = target.z - p.z;
    const d = Math.hypot(dx, dz);
    const arrive = typeof st.to === 'string' ? 2 : 0.5;
    if (d > arrive) {
      const k = Math.min(1, (speed * dt) / d);
      p.x += dx * k;
      p.z += dz * k;
      p.doing = st.action === 'drive-off' ? 'driving off' : 'walking';
      if (p.watcher) {
        p.watcher.x = p.x;
        p.watcher.z = p.z;
        p.watcher.heading = Math.atan2(dz, dx);
      }
      continue;
    }
    p.step++;
    const action = st.action ?? 'arrive';
    p.doing = DOING[action];
    if (action === 'drive-off') p.gone = true;
    done.push({ person: p.id, action, prop: typeof st.to === 'string' ? st.to : undefined });
  }
  return done;
}
