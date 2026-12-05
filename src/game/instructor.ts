/**
 * The field instructor in the hunt: a voice that teaches the stalk (how to get close without alarming the
 * animals) and how to read sign. Its calls come from `sim/instructor.ts`; this file measures what they need
 * with the same detection functions the animals use (sight, scent and hearing in `sim/detect.ts`), so what it
 * warns about is exactly what the animals notice. It speaks in the spotter's subtitles: no new buttons.
 */
import type { FieldApi } from './field';
import type { Valley } from '../render/valley';
import { senseRate, SENSES, WALK_MS, type Animal } from '../sim/animal';
import { hearRate } from '../sim/detect';
import { instructorStep, newInstructor, type InstructorCall, type InstructorGroup, type InstructorInput, type Sense } from '../sim/instructor';

export interface InstructorHunt {
  readonly posture: number;
  readonly range: number;
  nearSign(): { id: number; d: number } | null;
  takeRead(): { species: Animal['species']; dir: string } | null;
}

export interface InstructorView {
  frame(dt: number): void;
  fired(): void;
  calls(): InstructorCall[];
  dispose(): void;
}

const STEP = 0.5;

export function runInstructor(valley: Valley, field: FieldApi, hunt: InstructorHunt, o: { purist: boolean; keys: InstructorInput['keys'] }): InstructorView {
  const state = newInstructor();
  const log = document.getElementById('coop-log') as HTMLElement;
  const ui = document.getElementById('coop-ui') as HTMLElement;
  ui.hidden = false;
  (document.getElementById('coop-wheel') as HTMLElement).innerHTML = '';
  const said: InstructorCall[] = [];
  let clock = 0;
  let acc = 0;
  let shot = false;
  let last = valley.eye;
  let jumps = valley.jumps;
  const say = (c: InstructorCall) => {
    said.unshift(c);
    const li = document.createElement('li');
    li.className = 'instructor';
    const b = document.createElement('b');
    b.textContent = 'Instructor';
    li.append(b, ' ', c.text);
    log.prepend(li);
    while (log.children.length > 6) log.lastElementChild?.remove();
  };
  const step = () => {
    const herd = field.herd;
    const eye = valley.eye;
    const jumped = valley.jumps !== jumps;
    jumps = valley.jumps;
    const speed = jumped ? WALK_MS : Math.hypot(eye.x - last.x, eye.z - last.z) / acc;
    last = eye;
    const stim = field.stim();
    const wary = herd.wariness ?? 1;
    const groups: InstructorGroup[] = [];
    // A footstep at the player's pace now: what the animals would hear of it, per second.
    const step = speed > 1 ? { x: eye.x, z: eye.z, loudness: speed > 5 ? 0.08 : 0.025 } : null;
    for (const g of herd.groups) {
      const alive = g.members.map((i) => herd.animals[i] as Animal).filter((a) => a?.alive);
      const lead = alive[0];
      if (!lead) continue;
      const d = Math.hypot(lead.x - eye.x, lead.z - eye.z);
      if (d > 600) continue;
      const risk: Record<Sense, number> = { sight: 0, scent: 0, sound: 0 };
      let top = 0;
      let state: Animal['state'] = 'unaware';
      let heads = 0;
      let fleeing = false;
      for (const a of alive) {
        if (stim) {
          const r = senseRate(a, stim, valley.terrainModel, valley.wind, herd.t);
          risk.sight = Math.max(risk.sight, r.sight * wary);
          risk.scent = Math.max(risk.scent, r.scent * wary);
        }
        if (step) risk.sound = Math.max(risk.sound, hearRate(SENSES[a.species].hearing, a, step) * (stim?.hearMul ?? 1) * wary * 10);
        if (a.awareness > top) {
          top = a.awareness;
          state = a.state;
        }
        if (a.state === 'curious' || a.state === 'alert') heads++;
        if (a.state === 'spooked' || a.state === 'panic' || a.activity === 'flee') fleeing = true;
      }
      groups.push({ id: g.id, species: g.species, n: alive.length, x: lead.x, z: lead.z, d, state, heads, fleeing, risk });
    }
    const w = valley.wind.at(eye, valley.windTime);
    const input: InstructorInput = {
      t: clock,
      player: { x: eye.x, z: eye.z, speed, posture: hunt.posture, glint: valley.glint },
      wind: { x: w.x, z: w.z },
      groups,
      sign: hunt.nearSign(),
      signRead: hunt.takeRead(),
      shot,
      range: hunt.range,
      hour: herd.hour,
      keys: o.keys,
      numbers: !o.purist,
    };
    shot = false;
    for (const c of instructorStep(state, input)) say(c);
  };
  return {
    frame(dt) {
      clock += dt;
      acc += dt;
      if (acc < STEP) return;
      step();
      acc = 0;
    },
    fired() {
      shot = true;
    },
    calls: () => [...said],
    dispose() {
      ui.hidden = true;
      log.innerHTML = '';
    },
  };
}
