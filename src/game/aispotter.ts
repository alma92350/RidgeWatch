/**
 * The AI spotter in the field (plan part 6.3; RW-43): a voice beside a solo shooter. It reads the scope's
 * target, the true firing solution and the gusts at the target, and speaks through the same subtitles as a
 * co-op spotter. The calls come from `sim/aispotter.ts`, seeded from the outing.
 */
import type { RifleSpec } from '../content/gear';
import type { Valley } from '../render/valley';
import { aiStep, newAi, type AiInput, type Reliability } from '../sim/aispotter';
import { zeroAngle } from '../sim/ballistics';
import { firingSolution, offsetMrad } from '../sim/calls';
import { bodyOf } from '../sim/hunt';
import { Rng } from '../sim/rng';
import type { Vec3 } from '../sim/terrain';
import type { Animal } from '../sim/animal';

const COMPASS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
const compass = (dx: number, dz: number) => COMPASS[Math.round(((Math.atan2(dz, dx) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8] ?? 'north';
const words = (a: Animal) => `${a.age === 'young' ? 'young' : a.age === 'yearling' ? `yearling ${a.sex === 'f' ? 'female' : 'male'}` : `adult ${a.sex === 'f' ? 'female' : 'male'}`} ${a.species}`;

export interface AiSpotterView {
  frame(dt: number): void;
  fired(f: { from: Vec3; impact: Vec3 | null; hit: string | null }): void;
  calls(): string[];
  dispose(): void;
}

export function runAiSpotter(valley: Valley, o: { seed: number; reliability: Exclude<Reliability, 'off'>; rifle: RifleSpec; purist: boolean; aimed: () => Animal | null }): AiSpotterView {
  const rng = Rng.stream(o.seed + 61, 'ballistics');
  const state = newAi();
  const zero = zeroAngle(o.rifle, 100);
  const log = document.getElementById('coop-log') as HTMLElement;
  const ui = document.getElementById('coop-ui') as HTMLElement;
  ui.hidden = false;
  log.innerHTML = '';
  (document.getElementById('coop-wheel') as HTMLElement).innerHTML = '';
  (document.getElementById('coop-read') as HTMLElement).textContent = '';
  const said: string[] = [];
  let clock = 0;
  let acc = 0;
  let mean = 0;
  let shot: AiInput['shot'] = null;
  let onAtShot: Animal | null = null;
  const say = (text: string) => {
    said.unshift(text);
    const li = document.createElement('li');
    const b = document.createElement('b');
    b.textContent = 'Spotter';
    li.append(b, ' ', text);
    log.prepend(li);
    while (log.children.length > 6) log.lastElementChild?.remove();
  };
  say(`Beside you. ${o.purist ? 'I call targets, ranges and shots; the wind is yours.' : 'Settle on an animal in the scope and I will call it.'}`);
  const centre = (a: Animal) => bodyOf(a, valley.terrainModel.heightAt(a.x, a.z)).c;
  return {
    frame(dt) {
      clock += dt;
      acc += dt;
      if (acc < 0.2) return;
      acc = 0;
      const a = o.aimed();
      const eye = valley.eye;
      let gust = 1;
      let target: AiInput['target'] = null;
      if (a && a.alive) {
        const c = centre(a);
        const w = valley.wind.at({ x: c.x, y: c.y + 1, z: c.z }, valley.windTime);
        const sp = Math.hypot(w.x, w.z);
        mean = mean === 0 ? sp : mean + (sp - mean) * 0.04; // about a 5 s memory at 5 steps a second
        gust = sp / Math.max(0.3, mean);
        target = { id: a.id, words: words(a), dir: compass(c.x - eye.x, c.z - eye.z), solution: firingSolution(o.rifle, zero, eye, c, (p, t) => valley.wind.at(p, valley.windTime + t)) };
      }
      for (const c of aiStep(state, { t: clock, target, gust, gustiness: valley.wind.options.gustiness, shot, purist: o.purist }, o.reliability, rng)) say(c.text);
      shot = null;
    },
    fired(f) {
      onAtShot = o.aimed() ?? onAtShot;
      const hit = !!f.hit && /^\d+$/.test(f.hit);
      const mark = onAtShot ? centre(onAtShot) : null;
      const off = f.impact && mark ? offsetMrad(f.from, { x: mark.x - f.from.x, y: mark.y - f.from.y, z: mark.z - f.from.z }, f.impact) : null;
      shot = { hit, off };
    },
    calls: () => [...said],
    dispose() {
      ui.hidden = true;
      log.innerHTML = '';
    },
  };
}
