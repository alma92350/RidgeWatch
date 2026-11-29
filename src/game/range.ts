import { RIFLES, type RifleSpec } from '../content/gear';
import type { AssistTier } from '../core/save';
import { TargetField } from '../render/targets';
import type { Valley } from '../render/valley';
import { boreFrom, boreOrigin, fireShot, rangeCard, zeroAngle, type CardRow, type ShotResult } from '../sim/ballistics';
import { collideTargets, describeHit, faceOffset, LANE_HALF, makeRangeTerrain, makeTargets, type Target } from '../sim/range';
import type { Terrain, Vec3 } from '../sim/terrain';
import { makeWind, randomWind, type WindField } from '../sim/wind';
import { Flags } from '../render/flags';

/**
 * The range (plan part 1.1): shoot from the firing point at paper and steel from 100 to 600 m. Each shot is
 * simulated at once (src/sim/ballistics.ts) and shown when the bullet arrives. The shot log says where it
 * went against the target you aimed at, in mrad, so every miss can be understood and corrected.
 */
export const RANGE_HINT = 'Click to aim · hold right mouse or Z: scope · wheel: zoom · click: fire · arrows: dial (0.1 mrad) · Backspace: dial to zero · C: range card';

export interface RangeOptions {
  rifle: RifleSpec['id'];
  assist: AssistTier;
}

export interface ShotRecord {
  n: number;
  target: Target;
  result: ShotResult;
  /** Where the shot crossed the aimed target's distance, relative to its centre, in mrad (+ right, + up). */
  miss: { x: number; y: number } | null;
  words: string;
  cold: boolean;
}

/** Range scene options for `new Valley(...)`: the levelled lane, prone at the firing point, looking downrange. */
export function rangeScene(windSeed: number, calm = false): { terrain: Terrain; wind: WindField; start: { x: number; z: number; eye: number; yaw: number; pitch: number }; keepOut: (x: number, z: number) => boolean } {
  const terrain = makeRangeTerrain();
  return {
    terrain,
    // A new day's wind for each visit: speed, direction and gustiness from the seed, a morning hour.
    wind: makeWind(windSeed, terrain, calm ? { speed: 0, toward: 0, gustiness: 0, hour: 14 } : randomWind(windSeed, 9.5)),
    start: { x: 0, z: 0, eye: 0.42, yaw: 0, pitch: -0.002 },
    keepOut: (x, z) => (Math.abs(x) < LANE_HALF && z < 30 && z > -720) || (Math.abs(x) < 6 && Math.abs(z) < 8),
  };
}

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const fmt = (v: number) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1);

/** The target whose centre is closest to the line of aim. */
export function aimedTarget(targets: readonly Target[], eye: Vec3, aim: Vec3): Target {
  let best = targets[0] as Target;
  let bestCos = -2;
  for (const t of targets) {
    const d = { x: t.centre.x - eye.x, y: t.centre.y - eye.y, z: t.centre.z - eye.z };
    const c = (d.x * aim.x + d.y * aim.y + d.z * aim.z) / (Math.hypot(d.x, d.y, d.z) * Math.hypot(aim.x, aim.y, aim.z));
    if (c > bestCos) {
      bestCos = c;
      best = t;
    }
  }
  return best;
}

/** Where a path crossed a target's plane, relative to its centre, as mrad seen from the eye. */
export function missAt(path: readonly Vec3[], t: Target, eye: Vec3): { x: number; y: number } | null {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1] as Vec3;
    const b = path[i] as Vec3;
    if ((a.z - t.centre.z) * (b.z - t.centre.z) <= 0 && a.z !== b.z) {
      const f = (a.z - t.centre.z) / (a.z - b.z);
      const range = Math.hypot(t.centre.x - eye.x, t.centre.z - eye.z);
      return { x: ((a.x + (b.x - a.x) * f - t.centre.x) / range) * 1000, y: ((a.y + (b.y - a.y) * f - t.centre.y) / range) * 1000 };
    }
  }
  return null;
}

export interface RangeApi {
  fire(): void;
  frame(dt: number): void;
  dispose(): void;
}

export function runRange(valley: Valley, o: RangeOptions): RangeApi {
  const rifle = RIFLES[o.rifle];
  const terrain = valley.terrainModel;
  const targets = makeTargets(terrain);
  const collide = collideTargets(targets);
  const field = new TargetField(targets);
  valley.add(field.group);
  const wind = valley.wind;
  const flags = new Flags(terrain, wind, [50, 100, 200, 300, 400, 500, 600]);
  valley.add(flags.group);
  const zero = zeroAngle(rifle, 100);
  const card: CardRow[] = rangeCard(rifle);
  const dial = { elev: 0, wind: 0 };
  const shots: ShotRecord[] = [];
  const pending: Array<{ at: number; rec: ShotRecord }> = [];
  let cold = o.assist === 'purist'; // PRD: the cold-bore offset is part of the purist tier
  let clock = 0;
  const listeners: Array<() => void> = [];
  const on = (el: EventTarget, type: string, fn: (e: Event) => void) => {
    el.addEventListener(type, fn);
    listeners.push(() => el.removeEventListener(type, fn));
  };

  $('valley').classList.add('range');
  $('range-hud').hidden = false;
  $('range-rifle').textContent = `${rifle.name} · zeroed at 100 m`;
  renderCard();
  renderDial();
  renderLog();

  function fire(): void {
    const eye = valley.eye;
    const aim = valley.aimDir();
    const target = aimedTarget(targets, eye, aim);
    let up = zero + dial.elev;
    let right = dial.wind;
    const wasCold = cold;
    if (cold) {
      up += rifle.coldBore.y;
      right += rifle.coldBore.x;
      cold = false;
    }
    const t0 = valley.windTime;
    const result = fireShot({ origin: boreOrigin(eye, aim, rifle), dir: boreFrom(aim, up, right), rifle, wind: (p, t) => wind.at(p, t0 + t), collide, ground: terrain.heightAt, maxTime: 2.5 });
    const hitTarget = result.hit && result.hit !== 'ground' ? targets.find((t) => t.id === result.hit) : undefined;
    let words: string;
    if (hitTarget && result.impact) words = `${hitTarget.label}: ${describeHit(hitTarget, faceOffset(hitTarget, result.impact))}`;
    else words = `miss at ${target.range} m`;
    const rec: ShotRecord = { n: shots.length + pending.length + 1, target: hitTarget ?? target, result, miss: missAt(result.path, hitTarget ?? target, eye), words, cold: wasCold };
    pending.push({ at: clock + result.time, rec });
    $('range-flash').classList.remove('on');
    void $('range-flash').offsetWidth;
    $('range-flash').classList.add('on');
  }

  function arrive(rec: ShotRecord): void {
    const r = rec.result;
    if (r.impact && r.hit && r.hit !== 'ground') field.hit(r.hit, faceOffset(rec.target, r.impact));
    else if (r.impact) field.dust(r.impact);
    shots.unshift(rec);
    renderLog();
  }

  let meterAt = -1;
  /** A wind meter at your own position (Standard and Guided; gear in the PRD): crosswind and headwind. */
  function windMeter(): void {
    if (o.assist === 'purist' || valley.windTime - meterAt < 0.5) return;
    meterAt = valley.windTime;
    const e = valley.eye;
    const v = wind.at({ x: e.x, y: e.y + 0.6, z: e.z }, valley.windTime);
    const a = valley.aimDir();
    const len = Math.hypot(a.x, a.z) || 1;
    const cross = (v.x * -a.z + v.z * a.x) / len; // + toward the right of the line of fire
    const head = -(v.x * a.x + v.z * a.z) / len; // + into your face
    $('range-wind').textContent = `Wind here: ${Math.abs(cross).toFixed(1)} m/s ${cross >= 0 ? 'left → right' : 'right → left'} · ${head >= 0 ? 'head' : 'tail'} ${Math.abs(head).toFixed(1)}`;
  }

  function renderDial(): void {
    $('range-dial').textContent = `Dial ${dial.elev.toFixed(1)} up · ${dial.wind >= 0 ? dial.wind.toFixed(1) + ' right' : (-dial.wind).toFixed(1) + ' left'} (mrad)`;
  }

  function renderLog(): void {
    $('range-log').innerHTML = shots
      .slice(0, 6)
      .map((s) => {
        const showOffset = s.miss && (s.result.hit === 'ground' || s.result.hit === null || s.target.kind === 'paper');
        const m = showOffset && s.miss ? ` · ${fmt(s.miss.y)} up, ${fmt(s.miss.x)} right` : '';
        return `<li>#${s.n} ${s.words}${o.assist === 'purist' ? '' : m}${s.cold ? ' · cold bore' : ''} · ${(s.result.time * 1000).toFixed(0)} ms</li>`;
      })
      .join('');
  }

  function renderCard(): void {
    $('range-card').innerHTML =
      `<tr><th>Range</th><th>Up</th><th>Wind 1 m/s</th><th>Flight</th></tr>` +
      card.map((c) => `<tr><td>${c.range} m</td><td>${c.elevation.toFixed(1)}</td><td>${c.windPerMs.toFixed(2)}</td><td>${c.time.toFixed(2)} s</td></tr>`).join('');
    $('range-card-wrap').hidden = o.assist === 'purist' || !$('range-card-wrap').classList.contains('open');
  }

  on(window, 'keydown', (e) => {
    const k = (e as KeyboardEvent).code;
    const step = 0.1;
    if (k === 'ArrowUp') dial.elev = Math.round((dial.elev + step) * 10) / 10;
    else if (k === 'ArrowDown') dial.elev = Math.round((dial.elev - step) * 10) / 10;
    else if (k === 'ArrowRight') dial.wind = Math.round((dial.wind + step) * 10) / 10;
    else if (k === 'ArrowLeft') dial.wind = Math.round((dial.wind - step) * 10) / 10;
    else if (k === 'Backspace') dial.elev = dial.wind = 0;
    else if (k === 'KeyC') {
      $('range-card-wrap').classList.toggle('open');
      renderCard();
      return;
    } else if (k === 'KeyX') {
      field.clearHoles();
      return;
    } else return;
    e.preventDefault();
    renderDial();
  });
  for (const [id, de, dw] of [['d-up', 0.1, 0], ['d-down', -0.1, 0], ['d-left', 0, -0.1], ['d-right', 0, 0.1]] as const) {
    on($(id), 'click', () => {
      dial.elev = Math.round((dial.elev + de) * 10) / 10;
      dial.wind = Math.round((dial.wind + dw) * 10) / 10;
      renderDial();
    });
  }

  const api = {
    fire,
    frame(dt: number): void {
      clock += dt;
      for (let i = pending.length - 1; i >= 0; i--) {
        const p = pending[i] as { at: number; rec: ShotRecord };
        if (clock >= p.at) {
          pending.splice(i, 1);
          arrive(p.rec);
        }
      }
      field.update(dt);
      flags.update(valley.windTime);
      windMeter();
    },
    /** Debug: point the scope at a target's centre, optionally held up/right by some mrad. */
    aim(id: string, upMrad = 0, rightMrad = 0): void {
      const t = targets.find((x) => x.id === id);
      if (t) valley.aimAt(t.centre.x, t.centre.y, t.centre.z, -rightMrad / 1000, upMrad / 1000);
    },
    get dialState() {
      return dial;
    },
    setDial(elev: number, wind = 0): void {
      dial.elev = elev;
      dial.wind = wind;
      renderDial();
    },
    dial,
    shots,
    targets,
    card,
    wind,
    dispose(): void {
      listeners.forEach((f) => f());
      valley.remove(field.group);
      valley.remove(flags.group);
      $('valley').classList.remove('range');
      $('range-hud').hidden = true;
    },
  };
  (window as Window & { __ridgewatchRange?: unknown }).__ridgewatchRange = api;
  return api;
}
