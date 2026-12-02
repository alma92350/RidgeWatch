/**
 * Watchers (plan part 4.2; PRD "Exposure and cover"; RW-12): spotters with binoculars, dogs, patrols and
 * drones. They notice the player through the shared detection model (`detect.ts`), exactly as animals do,
 * with their own senses and a field of view. Their awareness is leaky like an animal's: faint hints fade,
 * a strong or growing signal makes them suspicious, then sure. What they notice raises **Exposure**, which
 * persists between cases: being seen, being suspected, a shot heard near them. Pure and seeded.
 */
import type { Stimulus } from './animal';
import { detectRate, hearRate, type Sense } from './detect';
import type { Terrain } from './terrain';
import type { WindField } from './wind';

export type WatcherKind = 'spotter' | 'dog' | 'patrol' | 'drone';

export const WATCHER_SENSES: Record<WatcherKind, Sense & { eyeH: number; halfAngle: number; label: string }> = {
  spotter: { label: 'a spotter with binoculars', sight: 1.6, sightRange: 700, hearing: 0.8, smell: 0, smellRange: 0, eyeH: 1.6, halfAngle: 0.45 },
  dog: { label: 'a dog', sight: 0.4, sightRange: 120, hearing: 1.4, smell: 2.4, smellRange: 450, eyeH: 0.5, halfAngle: Math.PI },
  patrol: { label: 'a patrol', sight: 1, sightRange: 330, hearing: 1, smell: 0, smellRange: 0, eyeH: 1.7, halfAngle: 1.0 },
  drone: { label: 'a drone', sight: 1.2, sightRange: 260, hearing: 0, smell: 0, smellRange: 0, eyeH: 45, halfAngle: 0.7 },
};

export type WatcherState = 'calm' | 'suspicious' | 'onto you';

export interface Watcher {
  id: number;
  kind: WatcherKind;
  x: number;
  z: number;
  heading: number;
  /** A loop the watcher walks or flies (patrols, dogs with a handler, drones); empty: stays put. */
  path: Array<{ x: number; z: number }>;
  speed: number;
  /** Spotters sweep their binoculars between two headings over `period` seconds. */
  sweep?: { from: number; to: number; period: number };
  awareness: number;
  state: WatcherState;
  /** Path progress, m. */
  along: number;
}

export const WATCH_THRESH = { suspicious: 0.4, sure: 0.8 };

export function makeWatcher(id: number, kind: WatcherKind, at: { x: number; z: number }, o: Partial<Pick<Watcher, 'heading' | 'path' | 'speed' | 'sweep'>> = {}): Watcher {
  return { id, kind, x: at.x, z: at.z, heading: o.heading ?? 0, path: o.path ?? [], speed: o.speed ?? (kind === 'drone' ? 8 : kind === 'patrol' ? 1.3 : kind === 'dog' ? 1.5 : 0), sweep: o.sweep, awareness: 0, state: 'calm', along: 0 };
}

/** The detection rate a watcher has on the player right now (the shared model). */
export function watcherRate(w: Watcher, s: Stimulus, terrain: Terrain, wind: WindField, t: number): { sight: number; scent: number; hearing: number } {
  const ws = WATCHER_SENSES[w.kind];
  const r = detectRate({ x: w.x, z: w.z, eyeH: ws.eyeH, sense: ws, look: w.state === 'calm' ? 1 : 1.4, facing: ws.halfAngle >= Math.PI ? undefined : { heading: w.heading, halfAngle: ws.halfAngle } }, s, terrain, wind, t);
  let hearing = 0;
  for (const n of s.noises) hearing += hearRate(ws.hearing, w, n);
  return { ...r, hearing };
}

export interface WatchEvent {
  kind: 'suspicious' | 'seen' | 'heard-shot';
  watcher: number;
  label: string;
}

function move(w: Watcher, dt: number, t: number): void {
  if (w.sweep) {
    const f = 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / w.sweep.period);
    w.heading = w.sweep.from + (w.sweep.to - w.sweep.from) * f;
  }
  if (w.path.length < 2 || w.speed <= 0) return;
  // Walk the loop at constant speed.
  let left = w.speed * dt;
  let guard = 0;
  while (left > 0 && guard++ < 50) {
    const n = w.path.length;
    const i = Math.floor(w.along) % n;
    const a = w.path[i] as { x: number; z: number };
    const b = w.path[(i + 1) % n] as { x: number; z: number };
    const seg = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const frac = w.along - Math.floor(w.along);
    const remain = seg * (1 - frac);
    const step = Math.min(left, remain);
    w.along = Math.floor(w.along) + frac + step / seg;
    left -= step;
    const f = w.along - Math.floor(w.along);
    const j = Math.floor(w.along) % n;
    const p = w.path[j] as { x: number; z: number };
    const q = w.path[(j + 1) % n] as { x: number; z: number };
    w.x = p.x + (q.x - p.x) * f;
    w.z = p.z + (q.z - p.z) * f;
    if (!w.sweep) w.heading = Math.atan2(q.z - p.z, q.x - p.x);
  }
}

/** Steps the watchers (call at ~10 Hz). Returns what they noticed this step. */
export function stepWatchers(ws: Watcher[], dt: number, s: Stimulus, terrain: Terrain, wind: WindField, t: number): WatchEvent[] {
  const events: WatchEvent[] = [];
  for (const w of ws) {
    move(w, dt, t);
    const r = watcherRate(w, s, terrain, wind, t);
    const gain = (r.sight + r.scent) * dt + r.hearing;
    if (s.noises.some((n) => n.loudness >= 0.5 && Math.hypot(n.x - w.x, n.z - w.z) < 600)) events.push({ kind: 'heard-shot', watcher: w.id, label: WATCHER_SENSES[w.kind].label });
    w.awareness = Math.max(0, Math.min(1, w.awareness + gain - dt * 0.1));
    const before = w.state;
    w.state = w.awareness >= WATCH_THRESH.sure ? 'onto you' : w.awareness >= WATCH_THRESH.suspicious ? 'suspicious' : 'calm';
    if (before === 'calm' && w.state !== 'calm') events.push({ kind: 'suspicious', watcher: w.id, label: WATCHER_SENSES[w.kind].label });
    if (before !== 'onto you' && w.state === 'onto you') {
      events.push({ kind: 'seen', watcher: w.id, label: WATCHER_SENSES[w.kind].label });
      w.awareness = 0.55; // they report it, then watch on
    }
  }
  return events;
}

// ---- Exposure (persistent) ----

export const EXPOSURE_FOR = { seen: 25, suspicious: 5, 'heard-shot': 10 } as const;
/** At or above this the Bench pauses: no new cases until Exposure falls. */
export const EXPOSURE_PAUSE = 70;

export function addExposure(e: number, events: WatchEvent[]): number {
  // A shot heard counts once per step, however many heard it.
  let add = 0;
  if (events.some((x) => x.kind === 'heard-shot')) add += EXPOSURE_FOR['heard-shot'];
  for (const x of events) if (x.kind !== 'heard-shot') add += EXPOSURE_FOR[x.kind];
  return Math.min(100, e + add);
}

/** Clean work lowers Exposure: a case closed unseen, and time (each season). */
export const coolExposure = (e: number, by: 'clean-case' | 'season'): number => Math.max(0, e - (by === 'clean-case' ? 10 : 8));
export const benchPaused = (e: number): boolean => e >= EXPOSURE_PAUSE;
