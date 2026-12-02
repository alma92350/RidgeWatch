/**
 * Quiet Bench cases (plan parts 4.5–4.6; PRD "Mission structure", "Handoff and consequences"; RW-11, RW-13).
 * A case runs like an Academy lesson (`lessons.ts`): ordered objectives that complete from what the player
 * actually did (photographs, interventions, signals), plus failure conditions. Briefing → approach → observe
 * → act → exfil → debrief. The debrief scores the evidence, not any shot; a weak case lets the offenders
 * escape and the case reopens later, harder. Pure: the field builds the context.
 */
import { evidenceScore, type EvidenceItem, type SubjectKind } from './evidence';
import { truckStopped } from './interventions';
import { newScene, person, prop, type CaseScene } from './scene';
import { makeWatcher, type Watcher } from './watchers';

export interface CaseCtx {
  scene: CaseScene;
  evidence: EvidenceItem[];
  /** Interventions that succeeded, by kind ("tag", "disable:generator", "free", "camera", "scale", "close-gate", "signal"). */
  done: string[];
  /** Times a watcher became sure of the player. */
  seen: number;
  /** Exposure gained during the case. */
  exposure: number;
  /** Rangers have arrived (scene.t ≥ rangersAt). */
  rangersHere: boolean;
}

export interface Objective {
  text: string;
  how: string;
  done(c: CaseCtx): boolean;
}

export interface CaseSetup {
  scene: CaseScene;
  watchers: Watcher[];
  /** Where the player starts, relative to the scene's origin. */
  start: { x: number; z: number };
  hour: number;
  minutes: number;
}

export interface CaseDef {
  id: string;
  arc: string;
  n: number;
  title: string;
  briefing: string;
  /** The Bench's lesson for this case, shown at the briefing. */
  teaches: string;
  setup(origin: { x: number; z: number }, harder: number): CaseSetup;
  objectives: Objective[];
  /** What the evidence must show, for the score. */
  needs: Array<{ subject: string; kind?: SubjectKind; weight: number; label: string }>;
  fails: Array<{ why: string; when(c: CaseCtx): boolean }>;
  /** Arrests need this much evidence (0–100). */
  arrestAt: number;
}

const best = (c: CaseCtx, subject: string, kind?: SubjectKind): number => c.evidence.filter((i) => (i.subject === subject || i.subject.startsWith(`${subject}-`)) && (!kind || i.kind === kind)).reduce((m, i) => Math.max(m, i.quality), 0);
const did = (c: CaseCtx, what: string) => c.done.some((d) => d === what || d.startsWith(`${what}:`));
const at = (o: { x: number; z: number }, dx: number, dz: number) => ({ x: o.x + dx, z: o.z + dz });

/** Arc 1: The Snare Line (Pine Ridge). Local poachers; teaches watching a snare, chain of custody, tagging and safe disabling. */
export const SNARE_LINE: CaseDef[] = [
  {
    id: 'snare-1',
    arc: 'The Snare Line',
    n: 1,
    title: 'Wire on the trail',
    briefing: 'Wire snares on the game trails below the north woods. One has caught a deer that is still alive. Record the snares as you find them, free the live animal, set a camera, and watch for whoever comes back to check the line.',
    teaches: 'Live animals first. Record a scene before you touch it, with a scale card. Then the strongest evidence: catch whoever comes back.',
    setup(o, harder) {
      const truck = prop('truck', 'truck', o.x + 260, o.z - 120, { plate: 'PRX 704', heading: 0 });
      const s1 = prop('snare', 'snare-a', o.x - 40, o.z, { caught: 'alive' });
      const s2 = prop('snare', 'snare-b', o.x + 30, o.z + 20, { caught: null });
      const s3 = prop('snare', 'snare-c', o.x + 70, o.z - 30, { caught: 'dead' });
      const p = person('poacher', 'poacher', truck.x, truck.z, [
        { t: 300 - harder * 60, to: 'snare-b', action: 'check-snare' },
        { t: 300 - harder * 60, to: 'snare-c', action: 'check-snare' },
        { t: 300 - harder * 60, to: 'truck' },
        { t: 300 - harder * 60, to: at(truck, 600, 0), action: 'drive-off' },
      ]);
      p.watcher = makeWatcher(1, 'patrol', p);
      return { scene: newScene([truck, s1, s2, s3], [p]), watchers: [p.watcher], start: at(o, 0, 320), hour: 7, minutes: 14 };
    },
    objectives: [
      { text: 'Record a snare before you touch anything', how: 'Glass the trail. Walk up quietly, place a scale card (E), and photograph it (P) through the scope.', done: (c) => ['snare-a', 'snare-b', 'snare-c'].some((s) => best(c, s) >= 0.45) },
      { text: 'Free the live deer', how: 'Live animals first: at the snare with the caught deer, free it (E). It takes time, and the scene is disturbed after.', done: (c) => did(c, 'free') },
      { text: 'Set a camera trap on a snare', how: 'At a snare you have not touched, set a camera (E). Then leave it as you found it.', done: (c) => did(c, 'camera') },
      { text: 'Catch whoever comes back to check the line', how: 'Watch from cover (T speeds up time). The camera, or your own photograph of him checking a snare, is the evidence.', done: (c) => best(c, 'poacher', 'action') >= 0.5 },
      { text: 'Signal the rangers', how: 'Press K (or Signal) once the evidence is in. They arrive about 90 seconds later.', done: (c) => did(c, 'signal') },
      { text: 'Hand over to the rangers', how: 'Stay out of sight until the rangers arrive.', done: (c) => c.rangersHere },
    ],
    needs: [
      { subject: 'snare-b', weight: 1, label: 'A snare as found, with scale' },
      { subject: 'poacher', kind: 'action', weight: 2, label: 'The poacher checking the line' },
      { subject: 'truck', weight: 1, label: 'His truck, and its plate' },
    ],
    fails: [{ why: 'The poacher saw you twice and pulled his wire. The line moved on.', when: (c) => c.seen >= 2 }],
    arrestAt: 55,
  },
  {
    id: 'snare-2',
    arc: 'The Snare Line',
    n: 2,
    title: 'The night truck',
    briefing: 'The same truck has been seen on the closed track before dawn. A lookout watches the road with binoculars. Read the plate and tag the truck while it stands empty, so the rangers can follow it to whoever buys.',
    teaches: 'A tag round marks an empty vehicle: always the safer option. The safety lock refuses any shot near a person.',
    setup(o, harder) {
      const truck = prop('truck', 'truck', o.x, o.z, { plate: 'PRX 704', heading: Math.PI / 2 });
      const driver = person('driver', 'driver', o.x + 3, o.z, [
        { t: 60, to: at(o, -160, -120), action: 'set-snare' },
        { t: 220 - harder * 30, to: 'truck' },
        { t: 240 - harder * 30, to: at(o, 0, -900), action: 'drive-off' },
      ]);
      driver.watcher = makeWatcher(1, 'patrol', driver);
      const look = person('lookout', 'lookout', o.x + 120, o.z - 60, []);
      look.doing = 'watching the road';
      look.watcher = makeWatcher(2, 'spotter', look, { sweep: { from: Math.PI * 0.3, to: Math.PI * 0.9, period: 40 } });
      return { scene: newScene([truck], [driver, look]), watchers: [driver.watcher, look.watcher], start: at(o, -60, 300), hour: 5.8, minutes: 12 };
    },
    objectives: [
      { text: 'Read the plate', how: 'From behind the truck, through the scope at full zoom: photograph the plate (P).', done: (c) => best(c, 'truck', 'plate') >= 0.5 },
      { text: 'Tag the truck while it stands empty', how: 'When the driver has walked off, U loads a tag round. The safety lock must be clear.', done: (c) => did(c, 'tag') },
      { text: 'Photograph the driver setting a snare', how: 'Follow him with the scope; his action is the evidence, never his face.', done: (c) => best(c, 'driver', 'action') >= 0.4 },
      { text: 'Signal the rangers', how: 'K or Signal: they follow the tag to the buyer.', done: (c) => did(c, 'signal') },
    ],
    needs: [
      { subject: 'truck', kind: 'plate', weight: 2, label: 'The plate' },
      { subject: 'driver', kind: 'action', weight: 2, label: 'The driver setting a snare' },
      { subject: 'truck', kind: 'prop', weight: 1, label: 'The truck on the closed track' },
    ],
    fails: [
      { why: 'The lookout saw you: the truck left early and empty.', when: (c) => c.seen >= 2 },
      { why: 'The truck left untagged.', when: (c) => !!c.scene.people.find((p) => p.id === 'driver')?.gone && !did(c, 'tag') && !c.scene.props.some((p) => p.kind === 'truck' && truckStopped(c.scene, p)) },
    ],
    arrestAt: 50,
  },
  {
    id: 'snare-3',
    arc: 'The Snare Line',
    n: 3,
    title: 'The camp',
    briefing: 'A hidden camp above the meadows: a generator, a floodlight for lamping, a radio mast. Two men and a dog. They leave it to walk the line for a few minutes each morning. Record the camp, and put the lights and the radio out while nobody is near, without being found.',
    teaches: 'Safe disabling: only equipment nobody is near, with a backstop. Timing windows. Dogs smell you downwind: keep the wind in your face.',
    setup(o, harder) {
      const tent = prop('tent', 'tent', o.x, o.z);
      const gen = prop('generator', 'generator', o.x + 6, o.z + 3);
      const lamp = prop('floodlight', 'floodlight', o.x - 7, o.z + 4);
      const mast = prop('mast', 'mast', o.x + 3, o.z - 8);
      const walk = (id: string, dx: number) => person(id, 'poacher', o.x + dx, o.z + 2, [
        { t: 90, to: at(o, -150 + dx, -170), action: 'set-snare' },
        { t: 240 - harder * 30, to: at(o, dx, 2), action: 'camp' },
      ]);
      const a = walk('poacher', 2);
      const b = walk('helper', -2);
      a.watcher = makeWatcher(1, 'patrol', a);
      b.watcher = makeWatcher(2, 'patrol', b);
      const dog = makeWatcher(3, 'dog', at(o, 1, 6));
      return { scene: newScene([tent, gen, lamp, mast], [a, b]), watchers: [a.watcher, b.watcher, dog], start: at(o, 40, 330), hour: 6.2, minutes: 12 };
    },
    objectives: [
      { text: 'Record the camp', how: 'Photograph the tent and the equipment through the scope before anything changes.', done: (c) => best(c, 'tent') >= 0.4 },
      { text: 'Photograph a snare being set', how: 'They walk the line when they leave camp.', done: (c) => best(c, 'poacher', 'action') >= 0.4 || best(c, 'helper', 'action') >= 0.4 },
      { text: 'Put out the generator and the floodlight', how: 'While nobody is within 8 m, with the lock clear: one round each.', done: (c) => did(c, 'disable:generator') && did(c, 'disable:floodlight') },
      { text: 'Signal the rangers', how: 'K or Signal.', done: (c) => did(c, 'signal') },
    ],
    needs: [
      { subject: 'tent', weight: 1, label: 'The camp as found' },
      { subject: 'generator', weight: 1, label: 'The lamping gear' },
      { subject: '*', kind: 'action', weight: 2, label: 'A snare being set' },
    ],
    fails: [{ why: 'The dog found your scent and they broke camp.', when: (c) => c.seen >= 2 }],
    arrestAt: 50,
  },
  {
    id: 'snare-4',
    arc: 'The Snare Line',
    n: 4,
    title: 'The handover',
    briefing: 'The tag led the rangers to a buyer. He meets the poacher at the gate on the forest track this morning. Photograph the handover, read the buyer’s plate, and close the gate behind them before either truck can leave. Then signal: the rangers do the rest.',
    teaches: 'Evidence decides how a case ends. Block, signal, and let the rangers make the arrests.',
    setup(o, harder) {
      const gate = prop('gate', 'gate', o.x, o.z + 40);
      const t1 = prop('truck', 'truck', o.x - 12, o.z, { plate: 'PRX 704', heading: Math.PI / 2 });
      const t2 = prop('truck', 'buyer-truck', o.x + 12, o.z, { plate: 'KLV 218', heading: Math.PI / 2 });
      const seller = person('poacher', 'poacher', t1.x, t1.z - 3, [{ t: 120, to: at(o, -1, 0), action: 'handover' }, { t: 260 - harder * 30, to: 'truck' }, { t: 270 - harder * 30, to: at(o, -12, 900), action: 'drive-off' }]);
      const buyer = person('buyer', 'buyer', t2.x, t2.z - 3, [{ t: 120, to: at(o, 1, 0), action: 'handover' }, { t: 260 - harder * 30, to: 'buyer-truck' }, { t: 270 - harder * 30, to: at(o, 12, 900), action: 'drive-off' }]);
      seller.watcher = makeWatcher(1, 'patrol', seller);
      buyer.watcher = makeWatcher(2, 'spotter', buyer, { sweep: { from: 0, to: Math.PI, period: 50 } });
      return { scene: newScene([gate, t1, t2], [seller, buyer]), watchers: [seller.watcher, buyer.watcher], start: at(o, -80, -320), hour: 7.5, minutes: 12 };
    },
    objectives: [
      { text: 'Photograph the handover', how: 'At the gate, about two minutes in. Their action is the evidence.', done: (c) => best(c, 'buyer', 'action') >= 0.5 || best(c, 'poacher', 'action') >= 0.5 },
      { text: 'Read the buyer’s plate', how: 'From behind his truck.', done: (c) => best(c, 'buyer-truck', 'plate') >= 0.5 },
      { text: 'Close the gate', how: 'Walk down unseen and close it (E) before they leave.', done: (c) => did(c, 'close-gate') },
      { text: 'Signal the rangers', how: 'K or Signal: they arrive about 90 seconds later and make the arrests.', done: (c) => did(c, 'signal') },
      { text: 'Hand over to the rangers', how: 'Stay out of sight until they arrive.', done: (c) => c.rangersHere },
    ],
    needs: [
      { subject: '*', kind: 'action', weight: 3, label: 'The handover' },
      { subject: 'buyer-truck', kind: 'plate', weight: 2, label: 'The buyer’s plate' },
      { subject: 'truck', kind: 'plate', weight: 1, label: 'The poacher’s plate' },
    ],
    fails: [
      { why: 'They saw you at the gate and drove off.', when: (c) => c.seen >= 2 },
      { why: 'Both trucks were gone before the gate was closed.', when: (c) => c.scene.people.every((p) => p.gone) && !did(c, 'close-gate') },
    ],
    arrestAt: 60,
  },
];

export const CASES: CaseDef[] = [...SNARE_LINE];

/** A case in progress: the step engine of `LessonRun`, plus failure. */
export class CaseRun {
  step = 0;
  failed: string | null = null;
  constructor(readonly def: CaseDef) {}
  get finished(): boolean {
    return this.step >= this.def.objectives.length;
  }
  get current(): Objective | null {
    return this.def.objectives[this.step] ?? null;
  }
  /** Advances through every objective the context completes, or fails. Returns true when something changed. */
  update(c: CaseCtx): boolean {
    if (this.failed || this.finished) return false;
    const f = this.def.fails.find((x) => x.when(c));
    if (f) {
      this.failed = f.why;
      return true;
    }
    let moved = false;
    while (!this.finished && (this.current as Objective).done(c)) {
      this.step++;
      moved = true;
    }
    return moved;
  }
}

export interface Debrief {
  outcome: 'closed' | 'escaped';
  score: number;
  lines: Array<{ label: string; quality: number; weight: number }>;
  arrests: number;
  text: string;
  /** Exposure change at the end: a clean case lowers it. */
  exposureAfter: number;
}

export function debrief(run: CaseRun, c: CaseCtx, exposureBefore: number): Debrief {
  const ev = evidenceScore(c.evidence, run.def.needs);
  const handed = c.done.some((d) => d === 'signal');
  const closed = !run.failed && handed && ev.score >= run.def.arrestAt;
  const arrests = closed ? c.scene.people.filter((p) => p.role !== 'lookout' || ev.score >= 80).length : 0;
  const clean = closed && c.seen === 0;
  const exposureAfter = Math.max(0, Math.min(100, exposureBefore + c.exposure - (clean ? 10 : 0)));
  const text = closed
    ? `The rangers arrived and made ${arrests} arrest${arrests === 1 ? '' : 's'}, seen from a distance. The evidence held.`
    : run.failed
      ? `${run.failed} The case will reopen later, and it will be harder.`
      : !handed
        ? 'You never called the rangers: nobody was there to act on what you found. The case will reopen later.'
        : `The evidence was too thin (${ev.score} of the ${run.def.arrestAt} needed): they walked free. The case will reopen later, and it will be harder.`;
  return { outcome: closed ? 'closed' : 'escaped', score: ev.score, lines: ev.lines, arrests, text, exposureAfter };
}

/** Which cases are open to the player: Arc 1 in order; the first opens from a field clue or an ecology anomaly. */
export function openCases(o: { invited: boolean; clueFound: boolean; missingAnimals: number; closed: string[] }): string[] {
  if (!o.invited) return [];
  const out: string[] = [];
  for (const c of SNARE_LINE) {
    if (o.closed.includes(c.id)) continue;
    const prevDone = c.n === 1 ? o.clueFound || o.missingAnimals > 0 : o.closed.includes(`snare-${c.n - 1}`);
    if (prevDone) out.push(c.id);
    break;
  }
  return out;
}

export const caseById = (id: string): CaseDef | undefined => CASES.find((c) => c.id === id);
