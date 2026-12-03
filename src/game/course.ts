import { courseSummary, crossBoard, layCourse, offVitals, zoneOn, type CardTarget } from '../sim/course';
import type { Vec3 } from '../sim/terrain';
import { CardboardView } from '../render/cardboard';
import type { Valley } from '../render/valley';
import type { CourseHooks } from './hunt';

/** The field course in Pine Ridge: cardboard targets, hit scoring and the hooks the hunt fires through. */
export function runCourse(valley: Valley, seed: number, lake: number | null, say: () => ((text: string) => void) | null) {
  const terrain = valley.terrainModel;
  const start = valley.eye;
  const targets: CardTarget[] = layCourse(seed, terrain, start, lake);
  const view = new CardboardView(targets, terrain.heightAt);
  valley.add(view.group);
  const restores = targets.map((t) => valley.treeField.clearNear(t.x, t.z, 14));
  const DIRS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
  const dir = (dx: number, dz: number) => DIRS[Math.round(((Math.atan2(dz, dx) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8];

  /** The target nearest the line of sight within a small angle. */
  function aimed(eye: Vec3, aim: Vec3): CardTarget | null {
    let best: { t: CardTarget; ang: number } | null = null;
    for (const t of targets) {
      const c = { x: t.x, y: terrain.heightAt(t.x, t.z) + 1, z: t.z };
      const d = Math.hypot(c.x - eye.x, c.y - eye.y, c.z - eye.z);
      const ang = Math.acos(Math.max(-1, Math.min(1, ((c.x - eye.x) * aim.x + (c.y - eye.y) * aim.y + (c.z - eye.z) * aim.z) / d)));
      if (ang < 0.03 && (!best || ang < best.ang)) best = { t, ang };
    }
    return best?.t ?? null;
  }

  const hooks: CourseHooks = {
    collide(p: Vec3, q: Vec3) {
      let best: { f: number; id: string } | null = null;
      for (const t of targets) {
        const c = crossBoard(t, terrain.heightAt(t.x, t.z), p, q);
        if (c && (!best || c.f < best.f)) best = { f: c.f, id: `card:${t.id}` };
      }
      return best;
    },
    onHit(id, impact, eye) {
      const t = targets[Number(id)];
      if (!t) return;
      const ax = Math.cos(t.heading);
      const az = Math.sin(t.heading);
      const u = (impact.x - t.x) * ax + (impact.z - t.z) * az;
      const v = impact.y - terrain.heightAt(t.x, t.z);
      const zone = zoneOn(t.kind, u, v) ?? 'body';
      t.hits.push({ u, v, zone });
      view.addHole(t.id, u, v);
      const side = (eye.x - t.x) * -az + (eye.z - t.z) * ax;
      const from = Math.round(Math.hypot(t.x - eye.x, t.z - eye.z));
      say()?.(`Target ${t.id + 1} (${t.kind}, shot from ${from} m): ${zone === 'vitals' ? 'in the vitals ring, a clean shot' : 'on the body, outside the vitals: a wounding shot'} · ${offVitals(t, u, v, side)} of the ring's centre.`);
    },
    onMiss(impact, eye, aim) {
      // Say why: short (a rise in the way, or drop at this range) or past the target.
      const t = aimed(eye, aim);
      if (!t) {
        say()?.('Miss: no target in the reticle. Glass with B to find one; the scope names the target you are on.');
        return;
      }
      const toT = Math.hypot(t.x - eye.x, t.z - eye.z);
      const toHit = impact ? Math.hypot(impact.x - eye.x, impact.z - eye.z) : Infinity;
      const label = `Target ${t.id + 1} (${Math.round(toT)} m)`;
      if (toHit < toT - 3) {
        const steep = toT - toHit > 15;
        say()?.(`Miss on ${label}: the round hit the ground ${Math.round(toT - toHit)} m short. ${steep ? 'A rise is in the way: move to see the whole board, or lie down where the ground is clear.' : `It dropped at this range: dial up (arrow keys) or hold a little over.`} R shows the replay.`);
      } else say()?.(`Miss on ${label}: the round went past the board${toHit < Infinity ? ' into the ground behind' : ''}. R shows the replay to see where.`);
    },
    aimInfo(eye, aim) {
      const t = aimed(eye, aim);
      if (!t) return null;
      const d = Math.round(Math.hypot(t.x - eye.x, t.z - eye.z));
      return `Target ${t.id + 1} · cardboard ${t.kind} · ${d} m · vitals ring ${Math.round(t.kind === 'deer' ? 34 : 26)} cm${t.hits.length ? ` · ${t.hits.length} hit${t.hits.length === 1 ? '' : 's'}` : ''}`;
    },
    summary: () => courseSummary(targets),
  };

  // Where the targets are, from the start.
  const intro = `Field course: ${targets.length} cardboard targets from ${Math.round(targets[0]?.dist ?? 0)} to ${Math.round(targets.at(-1)?.dist ?? 0)} m. The nearest is to the ${dir((targets[0]?.x ?? 0) - start.x, (targets[0]?.z ?? 0) - start.z)}. Glass with B; no animals here.`;

  const api = {
    hooks,
    targets,
    intro,
    dispose(): void {
      valley.remove(view.group);
      view.dispose();
      restores.forEach((f) => f());
      (window as Window & { __ridgewatchCourse?: unknown }).__ridgewatchCourse = undefined;
    },
  };
  (window as Window & { __ridgewatchCourse?: unknown }).__ridgewatchCourse = Object.assign(api, { ground: (x: number, z: number) => terrain.heightAt(x, z) });
  return api;
}
