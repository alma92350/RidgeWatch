import { CaseRun, debrief, openCases, SNARE_LINE, type CaseCtx, type CaseDef } from '../src/sim/cases';
import { cameraCapture, photograph, type View } from '../src/sim/evidence';
import { actAt, shootProp, signal } from '../src/sim/interventions';
import { makeRangeTerrain } from '../src/sim/range';
import { stepPeople, type Prop } from '../src/sim/scene';

const terrain = makeRangeTerrain();
const ground = terrain.heightAt;
const O = { x: 0, z: -300 };
const okLock = { allowed: true, reasons: [] };

/** A scripted player: drives a case through the pure modules the field uses. */
class Script {
  run: CaseRun;
  c: CaseCtx;
  constructor(def: CaseDef) {
    const s = def.setup(O, 0);
    this.run = new CaseRun(def);
    this.c = { scene: s.scene, evidence: [], done: [], seen: 0, exposure: 0, rangersHere: false };
  }
  get scene() {
    return this.c.scene;
  }
  prop(id: string): Prop {
    return this.scene.props.find((p) => p.id === id) as Prop;
  }
  /** Photograph a point from `dist` m in direction `from` (radians), through the scope at full zoom. */
  photo(x: number, z: number, dist = 60, from = Math.PI / 2) {
    const eye = { x: x + Math.cos(from) * dist, y: ground(x, z) + 1.6, z: z + Math.sin(from) * dist };
    const t = { x, y: ground(x, z) + 0.8, z };
    const l = Math.hypot(t.x - eye.x, t.y - eye.y, t.z - eye.z);
    const v: View = { eye, dir: { x: (t.x - eye.x) / l, y: (t.y - eye.y) / l, z: (t.z - eye.z) / l }, fovDeg: 3, px: 800, source: 'scope' };
    this.c.evidence.push(...photograph(this.scene, v, ground, this.c.evidence.length));
    this.tick();
  }
  act(id: string, a: Parameters<typeof actAt>[2]) {
    const r = actAt(this.scene, this.prop(id), a);
    if (r.ok) this.c.done.push(a);
    this.tick();
    return r;
  }
  shoot(id: string, purpose: 'tag' | 'disable', part: 'body' | 'tyre' = 'body') {
    const p = this.prop(id);
    const r = shootProp(this.scene, p, part, okLock, purpose);
    if (r.ok) this.c.done.push(purpose === 'tag' ? 'tag' : `disable:${p.kind}`);
    this.tick();
    return r;
  }
  signal() {
    if (signal(this.scene).ok) this.c.done.push('signal');
    this.tick();
  }
  /** Lets time pass; camera traps catch anyone who comes to a watched prop. Stops when `until` holds. */
  wait(seconds: number, until?: () => boolean) {
    for (let t = 0; t < seconds && !(until?.() ?? false); t += 0.5) {
      for (const a of stepPeople(this.scene, 0.5)) {
        const p = a.prop ? this.prop(a.prop) : null;
        const who = this.scene.people.find((x) => x.id === a.person);
        if (p && who && p.camera && !p.disturbed) {
          const item = cameraCapture(this.scene, who, p, this.c.evidence.length);
          if (item) this.c.evidence.push(item);
        }
      }
      this.tick();
    }
  }
  tick() {
    this.c.rangersHere = this.scene.rangersAt !== null && this.scene.t >= this.scene.rangersAt;
    this.run.update(this.c);
  }
  doing(id: string, what: string) {
    return () => this.scene.people.find((p) => p.id === id)?.doing === what;
  }
}

const [c1, c2, c3, c4] = SNARE_LINE as [CaseDef, CaseDef, CaseDef, CaseDef];

describe('Arc 1, The Snare Line: scripted completion and failure (part 4.6)', () => {
  it('1. Wire on the trail: record, free the live deer, camera, catch him checking, signal, hand over', () => {
    const s = new Script(c1);
    const b = s.prop('snare-b');
    s.act('snare-b', 'scale');
    s.photo(b.x, b.z, 25);
    s.act('snare-a', 'free');
    s.act('snare-b', 'camera');
    s.wait(900, () => s.run.step > 3);
    s.photo(s.prop('truck').x, s.prop('truck').z, 80, -Math.PI / 2);
    s.signal();
    s.wait(200, () => s.run.finished);
    expect(s.run.failed).toBeNull();
    expect(s.run.finished).toBe(true);
    const d = debrief(s.run, s.c, 20);
    expect(d.outcome).toBe('closed');
    expect(d.arrests).toBeGreaterThan(0);
    expect(d.exposureAfter).toBe(10); // a clean case lowers Exposure
  });

  it('1. fails when seen twice; and touching the snare first spoils the camera trap', () => {
    const s = new Script(c1);
    s.c.seen = 2;
    s.tick();
    expect(s.run.failed).toMatch(/saw you/);
    expect(debrief(s.run, s.c, 0).outcome).toBe('escaped');
    const t = new Script(c1);
    t.act('snare-b', 'camera');
    t.prop('snare-b').disturbed = true; // moved it before he came
    t.wait(900);
    expect(t.c.evidence.filter((i) => i.source === 'camera trap')).toEqual([]);
  });

  it('2. The night truck: the plate, a tag round once it is empty, the driver at work, signal', () => {
    const s = new Script(c2);
    const truck = s.prop('truck');
    expect(s.shoot('truck', 'tag').ok).toBe(false); // the driver is beside it
    s.photo(truck.x, truck.z, 70, -Math.PI / 2);
    s.wait(300, s.doing('driver', 'setting a snare'));
    const d = s.scene.people.find((p) => p.id === 'driver')!;
    s.photo(d.x, d.z, 90);
    expect(s.shoot('truck', 'tag').ok).toBe(true);
    s.signal();
    expect(s.run.finished).toBe(true);
    expect(debrief(s.run, s.c, 0).outcome).toBe('closed');
  });

  it('2. fails when the truck leaves untagged', () => {
    const s = new Script(c2);
    s.wait(600);
    expect(s.run.failed).toMatch(/untagged/);
  });

  it('3. The camp: record it, a snare being set, gear out only while nobody is near, signal', () => {
    const s = new Script(c3);
    s.photo(s.prop('tent').x, s.prop('tent').z, 80);
    expect(s.shoot('generator', 'disable').ok).toBe(false); // they are at the camp
    s.wait(400, s.doing('poacher', 'setting a snare'));
    const p = s.scene.people.find((x) => x.id === 'poacher')!;
    s.photo(p.x, p.z, 90);
    expect(s.shoot('generator', 'disable').ok).toBe(true);
    expect(s.shoot('floodlight', 'disable').ok).toBe(true);
    s.signal();
    expect(s.run.finished).toBe(true);
    expect(debrief(s.run, s.c, 0).outcome).toBe('closed');
  });

  it('3. fails when the dog finds you', () => {
    const s = new Script(c3);
    s.c.seen = 2;
    s.tick();
    expect(s.run.failed).toMatch(/dog/);
  });

  it('4. The handover: photograph it, the buyer’s plate, close the gate, signal, hand over', () => {
    const s = new Script(c4);
    const bt = s.prop('buyer-truck');
    s.photo(bt.x, bt.z, 70, -Math.PI / 2);
    s.wait(300, s.doing('buyer', 'handing over a sack'));
    s.photo(O.x, O.z, 90, Math.PI);
    s.act('gate', 'close-gate');
    s.signal();
    s.wait(200, () => s.run.finished);
    expect(s.run.failed).toBeNull();
    expect(s.run.finished).toBe(true);
    const d = debrief(s.run, s.c, 0);
    expect(d.outcome).toBe('closed');
    expect(d.arrests).toBe(2);
  });

  it('4. fails when both trucks leave through an open gate; thin evidence lets them walk', () => {
    const s = new Script(c4);
    s.wait(1200);
    expect(s.run.failed).toMatch(/gone/);
    const t = new Script(c4);
    t.act('gate', 'close-gate');
    t.signal();
    t.wait(200);
    expect(debrief(t.run, t.c, 0).outcome).toBe('escaped');
  });
});

describe('cases open from the field and the valley (part 4.5)', () => {
  it('only when the Bench invites; the first from a clue or missing collared animals; then in order', () => {
    expect(openCases({ invited: false, clueFound: true, missingAnimals: 0, closed: [] })).toEqual([]);
    expect(openCases({ invited: true, clueFound: false, missingAnimals: 0, closed: [] })).toEqual([]);
    expect(openCases({ invited: true, clueFound: true, missingAnimals: 0, closed: [] })).toEqual(['snare-1']);
    expect(openCases({ invited: true, clueFound: false, missingAnimals: 3, closed: [] })).toEqual(['snare-1']);
    expect(openCases({ invited: true, clueFound: true, missingAnimals: 0, closed: ['snare-1', 'snare-2'] })).toEqual(['snare-3']);
    expect(openCases({ invited: true, clueFound: true, missingAnimals: 0, closed: SNARE_LINE.map((c) => c.id) })).toEqual([]);
  });

  it('a reopened case is harder: they come back sooner', () => {
    const easy = c1.setup(O, 0).scene.people[0]!.plan[0]!.t;
    const hard = c1.setup(O, 2).scene.people[0]!.plan[0]!.t;
    expect(hard).toBeLessThan(easy);
  });
});
