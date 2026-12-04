/**
 * Quiet Bench cases (plan parts 4.5–4.6; PRD "Mission structure", "Handoff and consequences"; RW-11, RW-13).
 * A case runs like an Academy lesson (`lessons.ts`): ordered objectives that complete from what the player
 * actually did (photographs, interventions, signals), plus failure conditions. Briefing → approach → observe
 * → act → exfil → debrief. The debrief scores the evidence, not any shot; a weak case lets the offenders
 * escape and the case reopens later, harder. Pure: the field builds the context.
 */
import { evidenceScore, type EvidenceItem, type SubjectKind } from './evidence';
import { boatStopped, truckStopped } from './interventions';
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
  /** The valley it plays in (Pine Ridge when absent). */
  district?: string;
  /** A night case: the scope is the thermal optic (plan part 5.7). */
  night?: boolean;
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

const gone = (c: CaseCtx, id: string) => !!c.scene.people.find((p) => p.id === id)?.gone;
const propOf = (c: CaseCtx, id: string) => c.scene.props.find((p) => p.id === id);

/** Arc 2: The Buyer (Marsh Flats, Canyon Rim). A trafficker network: poisoned baits, boats, convoys, drones, night work. */
export const THE_BUYER: CaseDef[] = [
  {
    id: 'buyer-1',
    arc: 'The Buyer',
    n: 1,
    title: 'Dead kites',
    district: 'marsh-flats',
    briefing: 'Dead birds of prey around a bait on the dyke in Marsh Flats. Someone is clearing the marsh of anything that eats carrion, so nobody notices what they leave behind. Record the birds and the bait as found, watch the bait, and see who comes to refill it. Then shatter it.',
    teaches: 'Record first, act second. A poisoned bait is shattered only once it is on the record: after that the scene is changed for good.',
    setup(o, harder) {
      const truck = prop('truck', 'van', o.x + 240, o.z + 140, { plate: 'MRS 311', heading: Math.PI });
      const bait = prop('bait', 'bait', o.x, o.z);
      const r1 = prop('raptor', 'kite-a', o.x + 6, o.z + 4);
      const r2 = prop('raptor', 'kite-b', o.x - 9, o.z + 2);
      const t = person('trafficker', 'trafficker', truck.x, truck.z, [
        { t: 280 - harder * 50, to: 'bait', action: 'lay-bait' },
        { t: 300 - harder * 50, to: 'van' },
        { t: 310 - harder * 50, to: at(truck, 700, 0), action: 'drive-off' },
      ]);
      t.watcher = makeWatcher(1, 'patrol', t);
      return { scene: newScene([truck, bait, r1, r2], [t]), watchers: [t.watcher], start: at(o, -40, 330), hour: 7, minutes: 14 };
    },
    objectives: [
      { text: 'Record a dead bird as found', how: 'Glass the dyke. Walk up, place a scale card (E), photograph it (P).', done: (c) => best(c, 'kite') >= 0.45 },
      { text: 'Record the bait and set a camera on it', how: 'Scale card, photograph, then a camera trap (E) on the bait. Leave it as found.', done: (c) => best(c, 'bait') >= 0.4 && did(c, 'camera') },
      { text: 'Catch whoever comes to refill the bait', how: 'Watch from cover (T speeds up time). The camera, or your own photograph, is the evidence.', done: (c) => best(c, 'trafficker', 'action') >= 0.5 },
      { text: 'Shatter the bait', how: 'Once it is on the record and nobody is near: one round, with the lock clear.', done: (c) => did(c, 'disable:bait') || !!propOf(c, 'bait')?.disabled },
      { text: 'Signal the rangers', how: 'K or Signal.', done: (c) => did(c, 'signal') },
    ],
    needs: [
      { subject: 'kite', weight: 1, label: 'The dead birds, with scale' },
      { subject: 'bait', kind: 'prop', weight: 1, label: 'The bait as found' },
      { subject: 'trafficker', kind: 'action', weight: 2, label: 'Laying the bait' },
      { subject: 'van', kind: 'plate', weight: 1, label: 'The van’s plate' },
    ],
    fails: [
      { why: 'He saw you on the dyke and never came back to the bait.', when: (c) => c.seen >= 2 },
      { why: 'The bait was shattered before it was on the record: there is nothing left to show.', when: (c) => !!propOf(c, 'bait')?.disabled && best(c, 'bait') < 0.3 },
    ],
    arrestAt: 50,
  },
  {
    id: 'buyer-2',
    arc: 'The Buyer',
    n: 2,
    title: 'Lights on the water',
    district: 'marsh-flats',
    night: true,
    briefing: 'At night a boat comes in to the reed edge and crates go aboard. A lookout watches the shore. Through the thermal optic, record the loading, then put the outboard out while the boat stands empty, so it cannot leave before the rangers come.',
    teaches: 'Night work: the thermal optic shows warm bodies, and the safety lock still refuses any shot with a person near the target or the bullet’s path.',
    setup(o, harder) {
      const boat = prop('boat', 'boat', o.x, o.z, { heading: Math.PI / 3 });
      const c1 = prop('crate', 'crate-a', o.x + 14, o.z + 6);
      const c2 = prop('crate', 'crate-b', o.x + 15, o.z + 8);
      const a = person('trafficker', 'trafficker', o.x + 16, o.z + 10, [
        { t: 100, to: 'crate-a', action: 'load' },
        { t: 160, to: 'boat', action: 'load' },
        { t: 200, to: at(o, 60, 40), action: 'camp' },
        { t: 330 - harder * 40, to: 'boat' },
        { t: 340 - harder * 40, to: at(o, -700, -200), action: 'drive-off' },
      ]);
      a.watcher = makeWatcher(1, 'patrol', a);
      const look = person('lookout', 'lookout', o.x + 50, o.z - 40, []);
      look.doing = 'watching the shore';
      look.watcher = makeWatcher(2, 'spotter', look, { sweep: { from: Math.PI * 0.4, to: Math.PI * 1.1, period: 45 } });
      return { scene: newScene([boat, c1, c2], [a, look]), watchers: [a.watcher, look.watcher], start: at(o, -70, 300), hour: 23, minutes: 14 };
    },
    objectives: [
      { text: 'Record the boat and the crates', how: 'Through the thermal scope, photograph the boat and the crates (P).', done: (c) => best(c, 'boat') >= 0.4 && best(c, 'crate') >= 0.3 },
      { text: 'Photograph the loading', how: 'He carries the crates aboard: his action is the evidence, never his face.', done: (c) => best(c, 'trafficker', 'action') >= 0.45 },
      { text: 'Put the outboard out while the boat is empty', how: 'When he walks up the bank, with the lock clear: one round into the outboard.', done: (c) => boatStopped(propOf(c, 'boat') ?? prop('boat', 'x', 0, 0)) },
      { text: 'Signal the rangers', how: 'K or Signal: they come along the dyke.', done: (c) => did(c, 'signal') },
      { text: 'Hand over to the rangers', how: 'Stay out of sight until they arrive.', done: (c) => c.rangersHere },
    ],
    needs: [
      { subject: 'boat', kind: 'prop', weight: 1, label: 'The boat at the reeds' },
      { subject: 'crate', kind: 'prop', weight: 1, label: 'The crates' },
      { subject: 'trafficker', kind: 'action', weight: 3, label: 'The loading' },
    ],
    fails: [
      { why: 'The lookout saw you: the boat left before the crates were aboard.', when: (c) => c.seen >= 2 },
      { why: 'The boat slipped away into the dark.', when: (c) => gone(c, 'trafficker') && !boatStopped(propOf(c, 'boat') ?? prop('boat', 'x', 0, 0)) },
    ],
    arrestAt: 55,
  },
  {
    id: 'buyer-3',
    arc: 'The Buyer',
    n: 3,
    title: 'The convoy',
    district: 'canyon-rim',
    briefing: 'Two trucks cross Canyon Rim on the closed track and stop at a cache to load. A drone flies the rim on a loop while they work. Read both plates, tag the lead truck while it stands empty, and keep out of the drone’s eye.',
    teaches: 'Drones see in a cone along their loop: move while they look away. A tag round lets the rangers follow without a shot that anyone hears.',
    setup(o, harder) {
      const t1 = prop('truck', 'lead-truck', o.x - 10, o.z, { plate: 'CNR 552', heading: 0 });
      const t2 = prop('truck', 'tail-truck', o.x + 10, o.z, { plate: 'CNR 908', heading: 0 });
      const cache = prop('crate', 'crate', o.x, o.z + 22);
      const d1 = person('driver', 'driver', t1.x, t1.z + 2, [
        { t: 80, to: 'crate', action: 'load' },
        { t: 230 - harder * 30, to: 'lead-truck' },
        { t: 240 - harder * 30, to: at(o, -10, -900), action: 'drive-off' },
      ]);
      const d2 = person('trafficker', 'trafficker', t2.x, t2.z + 2, [
        { t: 90, to: 'crate', action: 'load' },
        { t: 235 - harder * 30, to: 'tail-truck' },
        { t: 245 - harder * 30, to: at(o, 10, -900), action: 'drive-off' },
      ]);
      d1.watcher = makeWatcher(1, 'patrol', d1);
      d2.watcher = makeWatcher(2, 'patrol', d2);
      const drone = makeWatcher(3, 'drone', at(o, 0, 120), { path: [at(o, -160, 120), at(o, 160, 120), at(o, 160, -100), at(o, -160, -100)] });
      return { scene: newScene([t1, t2, cache], [d1, d2]), watchers: [d1.watcher, d2.watcher, drone], start: at(o, 80, 340), hour: 7.5, minutes: 12 };
    },
    objectives: [
      { text: 'Read the lead truck’s plate', how: 'Through the scope at full zoom, from behind it.', done: (c) => best(c, 'lead-truck', 'plate') >= 0.5 },
      { text: 'Photograph the loading at the cache', how: 'Their action is the evidence.', done: (c) => best(c, 'driver', 'action') >= 0.4 || best(c, 'trafficker', 'action') >= 0.4 },
      { text: 'Tag the lead truck while it stands empty', how: 'U loads a tag round. The lock must be clear.', done: (c) => did(c, 'tag') },
      { text: 'Read the tail truck’s plate', how: 'Before they leave.', done: (c) => best(c, 'tail-truck', 'plate') >= 0.5 },
      { text: 'Signal the rangers', how: 'K or Signal: they follow the tag.', done: (c) => did(c, 'signal') },
    ],
    needs: [
      { subject: 'lead-truck', kind: 'plate', weight: 2, label: 'The lead truck’s plate' },
      { subject: 'tail-truck', kind: 'plate', weight: 1, label: 'The tail truck’s plate' },
      { subject: '*', kind: 'action', weight: 2, label: 'The loading' },
    ],
    fails: [
      { why: 'The drone found you: the convoy turned back empty.', when: (c) => c.seen >= 2 },
      { why: 'The convoy left untagged.', when: (c) => gone(c, 'driver') && !did(c, 'tag') },
    ],
    arrestAt: 50,
  },
  {
    id: 'buyer-4',
    arc: 'The Buyer',
    n: 4,
    title: 'The buyer’s yard',
    district: 'canyon-rim',
    night: true,
    briefing: 'The tag led to a yard below the rim. Tonight the buyer pays for the crates. A radio mast warns the network, a dog guards the yard. Record the handover through the thermal optic, put the radio out while nobody is near it, close the gate on the track, and signal.',
    teaches: 'Cut their warning before the rangers move: equipment only, nobody near, a backstop behind it.',
    setup(o, harder) {
      const gate = prop('gate', 'gate', o.x, o.z + 50);
      const mast = prop('mast', 'mast', o.x + 18, o.z - 10);
      const lamp = prop('floodlight', 'floodlight', o.x - 12, o.z - 6);
      const truck = prop('truck', 'buyer-truck', o.x - 14, o.z + 10, { plate: 'YRD 140', heading: Math.PI / 2 });
      const crate = prop('crate', 'crate', o.x + 2, o.z);
      const buyer = person('buyer', 'buyer', truck.x, truck.z - 3, [{ t: 140, to: at(o, 1, 1), action: 'handover' }, { t: 300 - harder * 30, to: 'buyer-truck' }, { t: 310 - harder * 30, to: at(o, -14, 900), action: 'drive-off' }]);
      const seller = person('trafficker', 'trafficker', o.x + 6, o.z - 2, [{ t: 140, to: at(o, -1, 1), action: 'handover' }, { t: 200, to: at(o, 6, -20), action: 'camp' }]);
      buyer.watcher = makeWatcher(1, 'spotter', buyer, { sweep: { from: 0, to: Math.PI, period: 50 } });
      seller.watcher = makeWatcher(2, 'patrol', seller);
      const dog = makeWatcher(3, 'dog', at(o, 4, -6));
      return { scene: newScene([gate, mast, lamp, truck, crate], [buyer, seller]), watchers: [buyer.watcher, seller.watcher, dog], start: at(o, -90, -330), hour: 23.5, minutes: 14 };
    },
    objectives: [
      { text: 'Photograph the handover', how: 'At the crates, about two minutes in.', done: (c) => best(c, 'buyer', 'action') >= 0.45 || best(c, 'trafficker', 'action') >= 0.45 },
      { text: 'Read the buyer’s plate', how: 'From behind his truck.', done: (c) => best(c, 'buyer-truck', 'plate') >= 0.5 },
      { text: 'Put the radio mast out', how: 'Nobody within 8 m, the lock clear: one round.', done: (c) => did(c, 'disable:mast') || !!propOf(c, 'mast')?.disabled },
      { text: 'Close the gate', how: 'Walk down unseen and close it (E).', done: (c) => did(c, 'close-gate') },
      { text: 'Signal the rangers', how: 'K or Signal.', done: (c) => did(c, 'signal') },
      { text: 'Hand over to the rangers', how: 'Stay out of sight until they arrive.', done: (c) => c.rangersHere },
    ],
    needs: [
      { subject: '*', kind: 'action', weight: 3, label: 'The handover' },
      { subject: 'buyer-truck', kind: 'plate', weight: 2, label: 'The buyer’s plate' },
      { subject: 'crate', kind: 'prop', weight: 1, label: 'The crates' },
    ],
    fails: [
      { why: 'The dog found your scent and the yard went dark.', when: (c) => c.seen >= 2 },
      { why: 'The buyer drove off before the gate was closed.', when: (c) => gone(c, 'buyer') && !did(c, 'close-gate') },
    ],
    arrestAt: 60,
  },
];

/** Arc 3: Clean Numbers. Someone falsifies the census to sell extra tags and hide a poaching ring. */
export const CLEAN_NUMBERS: CaseDef[] = [
  {
    id: 'clean-1',
    arc: 'Clean Numbers',
    n: 1,
    title: 'The turned camera',
    briefing: 'Your census bands and the official count no longer agree: the official camera traps see far fewer deer than your own counts. Watch the official camera on the game trail. If someone turns it away, record it, and put your own camera on the browse plot nearby.',
    teaches: 'Your own numbers are evidence too. Independent counts expose a falsified one.',
    setup(o, harder) {
      const cam = prop('census-cam', 'census-cam', o.x, o.z);
      const plot = prop('plot', 'plot', o.x + 30, o.z - 20);
      const truck = prop('truck', 'service-truck', o.x - 220, o.z + 160, { plate: 'CNS 017', heading: 0 });
      const counter = person('counter', 'census officer', truck.x, truck.z, [
        { t: 260 - harder * 50, to: 'census-cam', action: 'move-camera' },
        { t: 290 - harder * 50, to: 'service-truck' },
        { t: 300 - harder * 50, to: at(truck, -800, 0), action: 'drive-off' },
      ]);
      counter.watcher = makeWatcher(1, 'patrol', counter);
      return { scene: newScene([cam, plot, truck], [counter]), watchers: [counter.watcher], start: at(o, 60, 320), hour: 7, minutes: 14 };
    },
    objectives: [
      { text: 'Record the official camera as it stands', how: 'A scale card (E) and a photograph (P).', done: (c) => best(c, 'census-cam') >= 0.4 },
      { text: 'Set your own camera on the browse plot', how: 'At the plot: a camera trap (E).', done: (c) => !!propOf(c, 'plot')?.camera },
      { text: 'Record who turns the camera away', how: 'Watch from cover (T). His action is the evidence.', done: (c) => best(c, 'counter', 'action') >= 0.5 },
      { text: 'Read the service truck’s plate', how: 'Before it leaves.', done: (c) => best(c, 'service-truck', 'plate') >= 0.5 },
      { text: 'Signal the rangers', how: 'K or Signal.', done: (c) => did(c, 'signal') },
    ],
    needs: [
      { subject: 'census-cam', kind: 'prop', weight: 1, label: 'The camera as found' },
      { subject: 'counter', kind: 'action', weight: 3, label: 'Turning the camera away' },
      { subject: 'service-truck', kind: 'plate', weight: 1, label: 'The service truck' },
    ],
    fails: [{ why: 'He saw you near the trail and left the camera alone.', when: (c) => c.seen >= 2 }],
    arrestAt: 50,
  },
  {
    id: 'clean-2',
    arc: 'Clean Numbers',
    n: 2,
    title: 'Plots in the dark',
    district: 'marsh-flats',
    night: true,
    briefing: 'The browse plots in Marsh Flats read too clean for what you have seen. At night someone pulls up plot markers so the damage never shows. Through the thermal optic, record the plots, set a camera on one, and catch the work as it happens.',
    teaches: 'A camera on the thing that gets changed beats any photograph after the fact.',
    setup(o, harder) {
      const p1 = prop('plot', 'plot-a', o.x, o.z);
      const p2 = prop('plot', 'plot-b', o.x + 40, o.z + 25);
      const p3 = prop('plot', 'plot-c', o.x - 35, o.z + 30);
      const counter = person('counter', 'census officer', o.x + 200, o.z - 120, [
        { t: 220 - harder * 40, to: 'plot-b', action: 'alter-plot' },
        { t: 260 - harder * 40, to: 'plot-a', action: 'alter-plot' },
        { t: 300 - harder * 40, to: 'plot-c', action: 'alter-plot' },
        { t: 340 - harder * 40, to: at(o, 900, -200), action: 'drive-off' },
      ]);
      counter.watcher = makeWatcher(1, 'patrol', counter);
      return { scene: newScene([p1, p2, p3], [counter]), watchers: [counter.watcher], start: at(o, -60, 310), hour: 22.5, minutes: 14 };
    },
    objectives: [
      { text: 'Record a plot as it stands', how: 'Scale card and photograph.', done: (c) => best(c, 'plot') >= 0.4 },
      { text: 'Set a camera on a plot', how: 'At any plot you have not touched: a camera trap (E).', done: (c) => did(c, 'camera') },
      { text: 'Catch the plots being changed', how: 'Watch from cover. The camera, or your own photograph, is the evidence.', done: (c) => best(c, 'counter', 'action') >= 0.5 },
      { text: 'Signal the rangers', how: 'K or Signal.', done: (c) => did(c, 'signal') },
    ],
    needs: [
      { subject: 'plot', kind: 'prop', weight: 1, label: 'A plot as found' },
      { subject: 'counter', kind: 'action', weight: 3, label: 'A plot being changed' },
    ],
    fails: [{ why: 'He saw you in the reeds and drove off with his markers.', when: (c) => c.seen >= 2 }],
    arrestAt: 50,
  },
  {
    id: 'clean-3',
    arc: 'Clean Numbers',
    n: 3,
    title: 'Tags for sale',
    district: 'canyon-rim',
    briefing: 'A false census means extra hunting tags, and someone is selling them. The counter meets a buyer at a pull-off on the rim this morning. Record the sale, read the buyer’s plate, and tag his truck so the rangers can follow the tags to the ring.',
    teaches: 'Follow the money: the tags lead from the false numbers to the people who profit.',
    setup(o, harder) {
      const t1 = prop('truck', 'service-truck', o.x - 12, o.z, { plate: 'CNS 017', heading: Math.PI / 2 });
      const t2 = prop('truck', 'buyer-truck', o.x + 12, o.z, { plate: 'RNG 663', heading: Math.PI / 2 });
      const counter = person('counter', 'census officer', t1.x, t1.z - 3, [{ t: 120, to: at(o, -1, 0), action: 'sell-tags' }, { t: 250 - harder * 30, to: 'service-truck' }, { t: 260 - harder * 30, to: at(o, -12, 900), action: 'drive-off' }]);
      const buyer = person('buyer', 'buyer', t2.x, t2.z - 3, [{ t: 120, to: at(o, 1, 0), action: 'handover' }, { t: 180, to: at(o, 40, -30), action: 'camp' }, { t: 280 - harder * 30, to: 'buyer-truck' }, { t: 290 - harder * 30, to: at(o, 12, 900), action: 'drive-off' }]);
      counter.watcher = makeWatcher(1, 'patrol', counter);
      buyer.watcher = makeWatcher(2, 'spotter', buyer, { sweep: { from: Math.PI * 0.2, to: Math.PI * 0.9, period: 40 } });
      return { scene: newScene([t1, t2], [counter, buyer]), watchers: [counter.watcher, buyer.watcher], start: at(o, 90, -320), hour: 8, minutes: 12 };
    },
    objectives: [
      { text: 'Photograph the sale', how: 'About two minutes in, between the trucks.', done: (c) => best(c, 'counter', 'action') >= 0.45 || best(c, 'buyer', 'action') >= 0.45 },
      { text: 'Read the buyer’s plate', how: 'From behind his truck.', done: (c) => best(c, 'buyer-truck', 'plate') >= 0.5 },
      { text: 'Tag the buyer’s truck while it stands empty', how: 'He walks off to look over the rim: U, lock clear.', done: (c) => !!propOf(c, 'buyer-truck')?.tagged },
      { text: 'Signal the rangers', how: 'K or Signal.', done: (c) => did(c, 'signal') },
    ],
    needs: [
      { subject: '*', kind: 'action', weight: 3, label: 'The sale' },
      { subject: 'buyer-truck', kind: 'plate', weight: 2, label: 'The buyer’s plate' },
      { subject: 'service-truck', kind: 'plate', weight: 1, label: 'The counter’s truck' },
    ],
    fails: [
      { why: 'They saw you on the rim and called it off.', when: (c) => c.seen >= 2 },
      { why: 'The buyer left untagged.', when: (c) => gone(c, 'buyer') && !propOf(c, 'buyer-truck')?.tagged },
    ],
    arrestAt: 55,
  },
  {
    id: 'clean-4',
    arc: 'Clean Numbers',
    n: 4,
    title: 'The whole ring',
    district: 'winter-valley',
    briefing: 'Winter Valley, at the hunting lodge track. The counter, the poacher from the Snare Line and the buyer of the tags meet to split the season. Three ranger teams wait for your word. Record the meeting, read the plates, tag one truck, close the gate on the other, and signal.',
    teaches: 'A multi-team handoff: each team needs its own evidence. The Bench does not punish; it makes the truth impossible to ignore.',
    setup(o, harder) {
      const gate = prop('gate', 'gate', o.x, o.z + 45);
      const t1 = prop('truck', 'service-truck', o.x - 14, o.z, { plate: 'CNS 017', heading: Math.PI / 2 });
      const t2 = prop('truck', 'truck', o.x + 14, o.z, { plate: 'PRX 704', heading: Math.PI / 2 });
      const crate = prop('crate', 'crate', o.x, o.z - 8);
      const counter = person('counter', 'census officer', t1.x, t1.z - 3, [{ t: 120, to: at(o, -1, -4), action: 'sell-tags' }, { t: 280 - harder * 30, to: 'service-truck' }, { t: 290 - harder * 30, to: at(o, -14, 900), action: 'drive-off' }]);
      const poacher = person('poacher', 'poacher', t2.x, t2.z - 3, [{ t: 120, to: 'crate', action: 'handover' }, { t: 290 - harder * 30, to: 'truck' }, { t: 300 - harder * 30, to: at(o, 14, 900), action: 'drive-off' }]);
      const buyer = person('buyer', 'buyer', o.x + 40, o.z - 40, [{ t: 110, to: at(o, 1, -4), action: 'handover' }, { t: 200, to: at(o, 60, -60), action: 'camp' }]);
      counter.watcher = makeWatcher(1, 'patrol', counter);
      poacher.watcher = makeWatcher(2, 'patrol', poacher);
      buyer.watcher = makeWatcher(3, 'spotter', buyer, { sweep: { from: Math.PI, to: Math.PI * 1.8, period: 45 } });
      const dog = makeWatcher(4, 'dog', at(o, 10, -10));
      return { scene: newScene([gate, t1, t2, crate], [counter, poacher, buyer]), watchers: [counter.watcher, poacher.watcher, buyer.watcher, dog], start: at(o, -100, -330), hour: 9, minutes: 15 };
    },
    objectives: [
      { text: 'Photograph the meeting', how: 'At the crate, about two minutes in.', done: (c) => ['counter', 'poacher', 'buyer'].filter((p) => best(c, p, 'action') >= 0.4).length >= 2 },
      { text: 'Read both plates', how: 'From behind each truck.', done: (c) => best(c, 'service-truck', 'plate') >= 0.5 && best(c, 'truck', 'plate') >= 0.5 },
      { text: 'Tag the counter’s truck', how: 'While it stands empty: U, lock clear.', done: (c) => !!propOf(c, 'service-truck')?.tagged },
      { text: 'Close the gate on the poacher’s track', how: 'Walk down unseen and close it (E).', done: (c) => did(c, 'close-gate') },
      { text: 'Signal the ranger teams', how: 'K or Signal.', done: (c) => did(c, 'signal') },
      { text: 'Hand over to the rangers', how: 'Stay out of sight until they arrive.', done: (c) => c.rangersHere },
    ],
    needs: [
      { subject: 'counter', kind: 'action', weight: 2, label: 'The counter selling tags' },
      { subject: 'poacher', kind: 'action', weight: 2, label: 'The poacher handing over' },
      { subject: 'service-truck', kind: 'plate', weight: 1, label: 'The counter’s plate' },
      { subject: 'truck', kind: 'plate', weight: 1, label: 'The poacher’s plate' },
    ],
    fails: [
      { why: 'They saw you in the snow and scattered.', when: (c) => c.seen >= 2 },
      { why: 'They all drove off before the rangers were called.', when: (c) => gone(c, 'counter') && gone(c, 'poacher') && !did(c, 'signal') },
    ],
    arrestAt: 65,
  },
];

export const CASES: CaseDef[] = [...SNARE_LINE, ...THE_BUYER, ...CLEAN_NUMBERS];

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

/** Which cases are open to the player: all three arcs in order; the first opens from a field clue or an ecology anomaly. */
export function openCases(o: { invited: boolean; clueFound: boolean; missingAnimals: number; closed: string[] }): string[] {
  if (!o.invited) return [];
  const out: string[] = [];
  // One case at a time, in order: arc 1 opens from a field clue or missing animals; each case after the last closed.
  for (let i = 0; i < CASES.length; i++) {
    const c = CASES[i] as CaseDef;
    if (o.closed.includes(c.id)) continue;
    const prevDone = i === 0 ? o.clueFound || o.missingAnimals > 0 : o.closed.includes((CASES[i - 1] as CaseDef).id);
    if (prevDone) out.push(c.id);
    break;
  }
  return out;
}

export const caseById = (id: string): CaseDef | undefined => CASES.find((c) => c.id === id);
