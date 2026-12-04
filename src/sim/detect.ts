/**
 * The shared detection model (PRD "Animal awareness"; plan part 4.2): how fast anything with senses notices
 * the player, by sight (movement, outline, glint, line of sight, distance) and by scent (a cone downwind).
 * Animals (`animal.ts`) and watchers (`watchers.ts`: spotters, dogs, patrols, drones) all call this one
 * function, so a watcher detects the player by exactly the same rules as an animal with the same senses.
 * Pure.
 */
import { lineOfSight } from './readability';
import type { Terrain, Vec3 } from './terrain';
import type { WindField } from './wind';

export interface Sense {
  sight: number;
  sightRange: number;
  hearing: number;
  smell: number;
  smellRange: number;
}

export interface Observer {
  x: number;
  z: number;
  /** Eye height above the ground (or above the terrain for a drone). */
  eyeH: number;
  sense: Sense;
  /** Attention multiplier: grazing heads-down 0.5, a sentinel or an alert watcher 1.4. */
  look: number;
  /** Where it is looking: outside the cone it sees only 15% as well (people and drones; animals look all round). */
  facing?: { heading: number; halfAngle: number };
}

export interface Seen {
  eye: Vec3;
  speed: number;
  posture: number;
  glint: boolean;
  /** Weather and night (plan part 5.7): fog and darkness hide the outline, rain knocks scent down. */
  sightMul?: number;
  scentMul?: number;
}

export function detectRate(o: Observer, s: Seen, terrain: Terrain, wind: WindField, t: number): { sight: number; scent: number } {
  const sense = o.sense;
  const dx = o.x - s.eye.x;
  const dz = o.z - s.eye.z;
  const d = Math.hypot(dx, dz);
  let sight = 0;
  if (d < sense.sightRange * 1.6) {
    const head = { x: o.x, y: terrain.heightAt(o.x, o.z) + o.eyeH, z: o.z };
    if (lineOfSight(terrain, s.eye, head)) {
      const move = s.speed < 0.05 ? 0.08 : Math.min(3, 0.15 + s.speed * 0.9);
      const outline = 0.25 + 0.75 * s.posture;
      const fall = Math.max(0, 1 - d / sense.sightRange) ** 3;
      let cone = 1;
      if (o.facing) {
        // Angle between where it looks and the direction to the player.
        const toP = Math.atan2(-dz, -dx);
        let diff = Math.abs(toP - o.facing.heading) % (Math.PI * 2);
        if (diff > Math.PI) diff = Math.PI * 2 - diff;
        cone = diff <= o.facing.halfAngle ? 1 : 0.15;
      }
      sight = sense.sight * move * outline * fall * o.look * 1.1 * cone;
      if (s.glint && d < sense.sightRange * 1.6) sight += sense.sight * 0.35 * Math.max(0, 1 - d / (sense.sightRange * 1.6)) * cone;
    }
  }
  let scent = 0;
  const w = wind.at({ x: s.eye.x, y: s.eye.y, z: s.eye.z }, t);
  const ws = Math.hypot(w.x, w.z);
  if (sense.smell > 0 && ws > 0.3 && d < sense.smellRange && d > 1) {
    const cos = (w.x * dx + w.z * dz) / (ws * d);
    const c = Math.max(0, (cos - Math.cos(0.45)) / (1 - Math.cos(0.45)));
    scent = sense.smell * c * (1 - d / sense.smellRange) * Math.min(1.4, 0.5 + ws * 0.2) * 1.4;
  }
  return { sight: sight * (s.sightMul ?? 1), scent: scent * (s.scentMul ?? 1) };
}

/** How loud a noise is where it is heard (0 out of reach): footsteps carry tens of metres, a shot over a kilometre. */
export function hearRate(hearing: number, at: { x: number; z: number }, n: { x: number; z: number; loudness: number }): number {
  const d = Math.hypot(at.x - n.x, at.z - n.z);
  const reach = 30 + n.loudness * 1500;
  return d < reach ? hearing * n.loudness * (1 - d / reach) * (n.loudness >= 0.5 ? 1.6 : 2.5) : 0;
}
