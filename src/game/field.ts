import { HerdView } from '../render/herd';
import type { Valley } from '../render/valley';
import { spawnHerd, stepHerd, WALK_MS, type Herd, type SpawnPlan, type Stimulus } from '../sim/animal';
import { spawnWild, stepWild, wolvesAt, type WildPlan, type Wildlife } from '../sim/wildlife';
import { WildView } from '../render/wildlife';
import type { Weather } from '../sim/weather';

/**
 * The field (plan parts 2.2–2.3): Pine Ridge with a living herd. The herd steps at 10 Hz from what the player
 * does (position, speed, posture, footsteps, scope glint, shots); the view draws it every frame.
 * Contract mode (part 2.7) builds on this.
 */
export interface FieldApi {
  frame(dt: number): void;
  herd: Herd;
  /** Other wildlife (plan parts 5.4–5.5): never rifle targets. */
  wild: Wildlife;
  /** Water level here (waterfowl sit on it). */
  lake: number | null;
  /** Queue a sound the animals can hear this step (a shot: loudness 1). */
  noise(x: number, z: number, loudness: number): void;
  focus(i: number): void;
  /** What the animals sensed of the player at the last step (the field instructor reads it). */
  stim(): Stimulus | null;
  dispose(): void;
}

export function runField(valley: Valley, o: { seed: number; plan: SpawnPlan; hour: number; lake: number | null; posture?: () => number; wariness?: number; wild?: WildPlan; weather?: Weather; cover?: (eye: { x: number; z: number }, speed: number) => { sight: number; scent: number }; puppet?: boolean }): FieldApi {
  const start = valley.eye;
  const herd = spawnHerd(o.seed, valley.terrainModel, start, o.plan, o.hour, o.lake);
  herd.wariness = o.wariness ?? 1;
  // Grazers live in clearings: each group's home becomes a meadow (trees hidden around it).
  const restoreTrees = herd.groups.map((g) => valley.treeField.clearNear(g.home.x, g.home.z, g.members.length > 1 ? 55 : 30));
  const view = new HerdView(herd, valley.animalDetail);
  valley.add(view.group);
  valley.lensOnly.push(view.group);
  valley.warm.push(view.group);
  const wild = spawnWild(o.seed + 17, valley.terrainModel, start, o.wild ?? { wolves: 0, bears: 0, foxes: 0, hares: 0, ducks: 0 }, o.lake);
  const wildView = new WildView(wild);
  valley.add(wildView.group);
  valley.lensOnly.push(wildView.group);
  valley.warm.push(wildView.group);
  let acc = 0;
  let last = valley.eye;
  let jumps = valley.jumps;
  const noises: Stimulus['noises'] = [];
  let lastStim: Stimulus | null = null;
  const api: FieldApi = {
    herd,
    wild,
    lake: o.lake,
    noise(x, z, loudness) {
      noises.push({ x, z, loudness });
    },
    frame(dt) {
      acc += dt;
      // A co-op spotter's copy (plan part 6.1): the host steps the animals; snapshots move them here.
      if (o.puppet) acc = 0;
      if (acc >= 0.1) {
        const eye = valley.eye;
        // A teleport (VR) or a debug move is a walk there, not a 300 m/s sprint that every animal hears.
        const jumped = valley.jumps !== jumps;
        jumps = valley.jumps;
        const speed = jumped ? WALK_MS : Math.hypot(eye.x - last.x, eye.z - last.z) / acc;
        if (speed > 1) noises.push({ x: eye.x, z: eye.z, loudness: speed > 5 ? 0.08 : 0.025 });
        // A hide breaks up the outline and a high seat lifts the scent (RW-31), on top of the weather.
        const c = o.cover?.(eye, speed) ?? { sight: 0, scent: 0 };
        const stim = { eye, speed, posture: o.posture ? o.posture() : 1, glint: valley.glint, noises: noises.splice(0), predators: wolvesAt(wild), sightMul: (o.weather?.sightMul ?? 1) * (1 - c.sight), hearMul: o.weather?.hearMul, scentMul: (o.weather?.scentMul ?? 1) * (1 - c.scent) };
        lastStim = stim;
        stepHerd(herd, acc, stim, valley.terrainModel, valley.wind);
        stepWild(wild, acc, stim, valley.terrainModel, valley.wind);
        last = eye;
        acc = 0;
        const n = (s: string) => herd.animals.filter((a) => a.state === s).length;
        valley.extraStats = `animals ${herd.animals.length} (${view.drawCalls} calls) · unaware ${n('unaware')} · curious ${n('curious')} · alert ${n('alert')} · fleeing ${n('spooked') + n('panic')}`;
      }
      view.update(herd, valley.terrainModel.heightAt, valley.windTime);
      wildView.update(wild, valley.terrainModel.heightAt, o.lake, valley.windTime);
    },
    /** Debug: points the view at a group's lead animal. */
    focus(i: number) {
      const g = herd.groups[i];
      const a = g ? herd.animals[g.members[0] as number] : undefined;
      if (a) valley.aimAt(a.x, valley.terrainModel.heightAt(a.x, a.z) + 0.8, a.z);
    },
    stim: () => lastStim,
    dispose() {
      restoreTrees.forEach((f) => f());
      valley.remove(view.group);
      valley.remove(wildView.group);
      wildView.dispose();
    },
  };
  (window as Window & { __ridgewatchField?: unknown }).__ridgewatchField = Object.assign(api, { ground: (x: number, z: number) => valley.terrainModel.heightAt(x, z) });
  return api;
}
