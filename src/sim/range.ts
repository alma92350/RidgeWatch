/**
 * The shooting range (plan part 1.1): a lane down the −z axis from the firing point at the origin, with a
 * paper board at 100 m for zeroing and steel plates out to 600 m. Pure layout and hit tests, shared by the
 * range scene and the tests. Targets face the firing point.
 */
import type { Hit } from './ballistics';
import type { Terrain, Vec3 } from './terrain';
import { makeTerrain } from './terrain';

export type TargetKind = 'paper' | 'steel' | 'silhouette';

export interface Target {
  id: string;
  kind: TargetKind;
  /** Distance down the lane, m. */
  range: number;
  /** Centre of the face. */
  centre: Vec3;
  /** Paper: half width and height of the board. Steel: radius of the plate. Silhouette: body ellipse radii. */
  size: { w: number; h: number };
  /** Lateral offset from the lane centre (m). */
  label: string;
}

export const LANE_HALF = 70;
export const FIRING_POINT = { x: 0, z: 0 };
const FLAT = 100;

/** A district whose lane is levelled out to 650 m, with a rising backstop behind the targets. */
export function makeRangeTerrain(seed = 2): Terrain {
  const base = makeTerrain(seed);
  return {
    seed,
    size: base.size,
    heightAt(x: number, z: number): number {
      const along = -z;
      const across = Math.abs(x);
      const inLane = along > -40 && along < 700 ? 1 : 0;
      const w = inLane * smooth(1 - (across - LANE_HALF * 0.6) / (LANE_HALF * 0.8));
      const berm = along > 640 ? Math.min(30, (along - 640) * 0.6) : 0;
      return base.heightAt(x, z) * (1 - w) + (FLAT + berm) * w;
    },
  };
}

const smooth = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

export function makeTargets(t: Terrain): Target[] {
  const at = (range: number, x: number, lift: number) => ({ x, y: t.heightAt(x, -range) + lift, z: -range });
  return [
    { id: 'paper-100', kind: 'paper', range: 100, centre: at(100, 0, 1.0), size: { w: 0.5, h: 0.5 }, label: '100 m · paper' },
    { id: 'steel-200', kind: 'steel', range: 200, centre: at(200, 4, 1.0), size: { w: 0.2, h: 0.2 }, label: '200 m' },
    { id: 'deer-250', kind: 'silhouette', range: 250, centre: at(250, -24, 0.95), size: { w: 0.75, h: 0.32 }, label: '250 m · silhouette' },
    { id: 'steel-300', kind: 'steel', range: 300, centre: at(300, 12, 1.0), size: { w: 0.25, h: 0.25 }, label: '300 m' },
    { id: 'steel-400', kind: 'steel', range: 400, centre: at(400, -12, 1.0), size: { w: 0.3, h: 0.3 }, label: '400 m' },
    { id: 'steel-500', kind: 'steel', range: 500, centre: at(500, 18, 1.0), size: { w: 0.35, h: 0.35 }, label: '500 m' },
    { id: 'steel-600', kind: 'steel', range: 600, centre: at(600, -4, 1.2), size: { w: 0.4, h: 0.4 }, label: '600 m' },
  ];
}

/** Where on a target's face a hit landed, relative to its centre (x right, y up, metres). */
export function faceOffset(tg: Target, p: Vec3): { x: number; y: number } {
  return { x: p.x - tg.centre.x, y: p.y - tg.centre.y };
}

/** True when a point on the face plane is inside the target's shape. */
export function insideFace(tg: Target, o: { x: number; y: number }): boolean {
  if (tg.kind === 'paper') return Math.abs(o.x) <= tg.size.w && Math.abs(o.y) <= tg.size.h;
  if (tg.kind === 'steel') return Math.hypot(o.x, o.y) <= tg.size.w;
  return (o.x / tg.size.w) ** 2 + (o.y / tg.size.h) ** 2 <= 1;
}

/** The vital zone of the silhouette: a circle behind the shoulder. */
export const VITALS = { x: 0.32, y: -0.04, r: 0.14 };

/** Hit test for `fireShot`: the faces are planes of constant z, facing the firing point. */
export function collideTargets(targets: readonly Target[]): (a: Vec3, b: Vec3) => Hit | null {
  return (a, b) => {
    for (const tg of targets) {
      const z = tg.centre.z;
      if ((a.z - z) * (b.z - z) > 0 || a.z === b.z) continue;
      const f = (a.z - z) / (a.z - b.z);
      const p = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
      if (insideFace(tg, faceOffset(tg, { ...p, z }))) return { f, id: tg.id };
    }
    return null;
  };
}

/** Score words for a hit, for the shot log. */
export function describeHit(tg: Target, o: { x: number; y: number }): string {
  if (tg.kind === 'paper') {
    const r = Math.hypot(o.x, o.y);
    const ring = Math.max(1, 10 - Math.floor(r / 0.05));
    return `ring ${ring}`;
  }
  if (tg.kind === 'silhouette') return Math.hypot(o.x - VITALS.x, o.y - VITALS.y) <= VITALS.r ? 'vitals' : 'not the vitals';
  return 'ding';
}
