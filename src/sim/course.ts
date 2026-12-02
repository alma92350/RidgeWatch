/**
 * The field course (owner request): cardboard deer and boar silhouettes on stakes, set out across the real
 * valley at different distances, slopes and angles, for practice in the field with no live animals.
 * Everything else is the hunt: walking, positions, wind, binoculars, the scope, the replay. Pure: layout,
 * hit testing on the board and scoring.
 */
import { lineOfSight } from './readability';
import { Rng } from './rng';
import type { Terrain, Vec3 } from './terrain';

export type CardKind = 'deer' | 'boar';

/** A silhouette in its own board coordinates: u along the body (+ toward the head), v up from the ground (m). */
export interface CardShape {
  body: { u0: number; u1: number; v0: number; v1: number };
  head: { u0: number; u1: number; v0: number; v1: number };
  vitals: { u: number; v: number; r: number };
}

export const CARD: Record<CardKind, CardShape> = {
  deer: { body: { u0: -0.75, u1: 0.75, v0: 0.75, v1: 1.45 }, head: { u0: 0.55, u1: 0.95, v0: 1.3, v1: 1.95 }, vitals: { u: 0.38, v: 1.05, r: 0.17 } },
  boar: { body: { u0: -0.65, u1: 0.65, v0: 0.3, v1: 0.95 }, head: { u0: 0.6, u1: 0.95, v0: 0.35, v1: 0.8 }, vitals: { u: 0.3, v: 0.58, r: 0.13 } },
};

export interface CardTarget {
  id: number;
  kind: CardKind;
  x: number;
  z: number;
  /** Direction the body points (radians, as animals: along (cos, sin)). Set broadside to the start. */
  heading: number;
  /** Distance from the start, m. */
  dist: number;
  hits: Array<{ u: number; v: number; zone: CardZone }>;
}

export type CardZone = 'vitals' | 'body';

/**
 * Lays out `n` targets in view of the start, spread around it at 70–420 m (a few near, most mid, one or two
 * far), on gentle dry ground, broadside to the start. Seeded.
 */
export function layCourse(seed: number, terrain: Terrain, start: { x: number; z: number }, lake: number | null, n = 6): CardTarget[] {
  const r = Rng.stream(seed, 'placement');
  const eye = { x: start.x, y: terrain.heightAt(start.x, start.z) + 1.7, z: start.z };
  const lim = terrain.size / 2 - 80;
  const out: CardTarget[] = [];
  const bands = [80, 130, 190, 250, 320, 400];
  for (let i = 0; i < n; i++) {
    const want = bands[i % bands.length] as number;
    for (let k = 0; k < 400; k++) {
      const d = want + r.range(-25, 25) + (k > 200 ? r.range(-40, 40) : 0);
      const a = r.range(0, Math.PI * 2);
      const x = start.x + Math.cos(a) * d;
      const z = start.z + Math.sin(a) * d;
      if (Math.abs(x) > lim || Math.abs(z) > lim) continue;
      const h = terrain.heightAt(x, z);
      if (lake !== null && h < lake + 1.5) continue;
      const slope = Math.hypot(terrain.heightAt(x + 2, z) - terrain.heightAt(x - 2, z), terrain.heightAt(x, z + 2) - terrain.heightAt(x, z - 2)) / 4;
      if (slope > 0.4 || out.some((t) => Math.hypot(t.x - x, t.z - z) < 40)) continue;
      if (!lineOfSight(terrain, eye, { x, y: h + 1, z })) continue;
      const kind: CardKind = i % 3 === 2 ? 'boar' : 'deer';
      out.push({ id: out.length, kind, x, z, heading: Math.atan2(z - start.z, x - start.x) + (r.next() < 0.5 ? 1 : -1) * Math.PI / 2, dist: Math.hypot(x - start.x, z - start.z), hits: [] });
      break;
    }
  }
  return out.sort((p, q) => p.dist - q.dist).map((t, i) => ({ ...t, id: i }));
}

/** Where a segment p→q crosses a target's board, in board coordinates, or null. `ground` is the height at its stake. */
export function crossBoard(t: CardTarget, ground: number, p: Vec3, q: Vec3): { f: number; u: number; v: number } | null {
  const ax = Math.cos(t.heading);
  const az = Math.sin(t.heading);
  const nx = -az; // the board's normal (horizontal, square to the body)
  const nz = ax;
  const dp = (p.x - t.x) * nx + (p.z - t.z) * nz;
  const dq = (q.x - t.x) * nx + (q.z - t.z) * nz;
  if (dp === dq || Math.sign(dp) === Math.sign(dq)) return null;
  const f = dp / (dp - dq);
  const x = p.x + (q.x - p.x) * f;
  const y = p.y + (q.y - p.y) * f;
  const z = p.z + (q.z - p.z) * f;
  const u = (x - t.x) * ax + (z - t.z) * az;
  const v = y - ground;
  return zoneOn(t.kind, u, v) ? { f, u, v } : null;
}

/** What part of the silhouette a point is on, or null (off the board). */
export function zoneOn(kind: CardKind, u: number, v: number): CardZone | null {
  const s = CARD[kind];
  if (Math.hypot(u - s.vitals.u, v - s.vitals.v) <= s.vitals.r) return 'vitals';
  const inside = (b: CardShape['body']) => u >= b.u0 && u <= b.u1 && v >= b.v0 && v <= b.v1;
  return inside(s.body) || inside(s.head) ? 'body' : null;
}

/** Where a shot landed against the vitals ring, in words ("9 cm high and 4 cm left"), as the shooter sees it. */
export function offVitals(t: CardTarget, u: number, v: number, eyeSide: number): string {
  const s = CARD[t.kind].vitals;
  // Seen from the shooter's side, +u is to the right when eyeSide > 0.
  const right = (u - s.u) * Math.sign(eyeSide || 1);
  const up = v - s.v;
  const cm = (m: number) => Math.round(Math.abs(m) * 100);
  const parts = [Math.abs(up) >= 0.02 ? `${cm(up)} cm ${up > 0 ? 'high' : 'low'}` : '', Math.abs(right) >= 0.02 ? `${cm(right)} cm ${right > 0 ? 'right' : 'left'}` : ''].filter(Boolean);
  return parts.length ? parts.join(' and ') : 'dead centre';
}

/** The course so far, in one line. */
export function courseSummary(ts: CardTarget[]): string {
  const vit = ts.filter((t) => t.hits.some((h) => h.zone === 'vitals')).length;
  const shots = ts.reduce((n, t) => n + t.hits.length, 0);
  return `Course: ${vit} of ${ts.length} targets hit in the vitals · ${shots} hit${shots === 1 ? '' : 's'} on cardboard`;
}
