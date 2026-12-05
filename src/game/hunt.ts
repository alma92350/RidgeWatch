import * as THREE from 'three';
import { RIFLES, WREN, withAmmo, type Ammo, type RifleSpec } from '../content/gear';
import { BUILD_S, canBuildBrush, cover, HIDE_R, SEAT_LIFT, type Hide } from '../sim/hide';
import type { Shot as PhotoShot } from '../sim/observe';
import { HideView } from '../render/hides';
import { hitWild, WILD, type WildKind } from '../sim/wildlife';
import { DART_RANGE, dartOutcome, DOSES, PURPOSE_LABEL, type DartOutcome, type Dose, type Purpose } from '../sim/tools';
import type { AssistTier } from '../core/save';
import { EYE, newBody, setPosition, STANCES, stepBody, SUPPORTS, type Body as ShooterBody, type Comfort, type Stance, type Support } from '../body/shooter';
import { newTrigger, recoilFactor, recoilOffset, squeeze, type Break } from '../body/trigger';
import type { Valley } from '../render/valley';
import type { Animal } from '../sim/animal';
import { boreFrom, boreOrigin, fireShot, zeroAngle } from '../sim/ballistics';
import { bodyOf, cleanShotCheck, ethicalRange, hitBody, outcomeOf, startFollow, strikeSign, tooEarly, trackMove, zoneOf, WAIT_S, type Check, type Follow, type Outcome, type Zone } from '../sim/hunt';
import { lineOfSight } from '../sim/readability';
import { Rng } from '../sim/rng';
import type { Vec3 } from '../sim/terrain';
import type { Lock } from '../sim/safety';
import { actionFor, bindings, type Action } from '../ui/controls';
import { FieldSound, haptic } from '../ui/sound';
import { Captions, heardAt } from '../ui/captions';
import { renderReplay } from '../ui/replay';
import { teachShot, type TeachInput } from '../sim/replay';
import { zones } from '../sim/wind';
import type { Weather } from '../sim/weather';
import type { FieldApi } from './field';

/**
 * The hunt (plan parts 2.4–2.5): the Phase 1 rifle in the living valley. Walk, glass with binoculars (B),
 * read sign, check your scent (Q), set up, and shoot an animal. The clean-shot check reads the animal you aim
 * at; there is no hit marker. After a hit: mark, wait, inspect the strike site (E), follow the sign or call the
 * dog (G), and finish or recover the animal. Contract mode (part 2.7) wraps this with a plan and a report.
 */
/** A template: {action} and {KeyX} become the keys as printed on the player's keyboard (ui/controls.ts `hintText`). */
export const HUNT_HINT = 'Click to look · {KeyW} {KeyA} {KeyS} {KeyD} or arrows: walk · right mouse or {scope}: scope · {KeyB}: binoculars · {KeyQ}: scent · hold left mouse, release to fire · {breath}: breath · {stance}/{support}: stance/support · {KeyE}: inspect · {KeyG}: dog · {KeyR}: replay · {KeyV}: dart dose';

export interface HuntEvent {
  kind: 'shot' | 'recovered' | 'lost' | 'inspected' | 'dog' | 'pushed' | 'passed' | 'darted' | 'refused' | 'photo';
  animal?: Animal;
  zone?: Zone | 'miss';
  check?: Check;
  /** Trigger jerk at the break (shots only). */
  jerk?: number;
  /** A finishing shot on the animal being followed. */
  finish?: boolean;
  /** A shot that struck other wildlife (never a target; wolves only under a permit). */
  wild?: WildKind;
  /** What a dart did, once the sedated animal was reached (Wren outings). */
  dart?: DartOutcome;
  /** A recovered boar was sampled for the vet (disease alert, plan part 5.6). */
  sampled?: boolean;
  t: number;
}

export interface HuntOptions {
  rifle: RifleSpec['id'];
  assist: AssistTier;
  sound?: boolean;
  /** 0-100 (plan part 7.3). */
  volume?: number;
  /** Sway scale and steady hold (plan part 7.4). */
  comfort?: Comfort;
  /** Captions for sounds (plan part 6.6): on unless the player turned them off. */
  captions?: boolean;
  keys?: Record<string, string>;
  onEvent?: (e: HuntEvent) => void;
  /** A Wren outing (part 3.5): darts instead of bullets, for this purpose; `warm` raises the relocation risk. */
  dart?: { purpose: Purpose; warm: boolean };
  /** A Quiet Bench case (Phase 4): the safety lock, props to hit, actions at props. */
  caseHooks?: CaseHooks;
  /** A problem-animal permit for one wolf is in force (season mode, plan part 5.4). */
  wolfPermit?: boolean;
  /** The valley's name for the HUD (Pine Ridge when absent). */
  place?: string;
  /** The field course: cardboard targets instead of animals. */
  course?: CourseHooks;
  /** Something extra to do with E in an ordinary hunt (a field clue that opens a case). */
  extra?: { interact(): boolean; contextLabel(): string | null };
  /** The day's weather and light (plan part 5.7): cold hands sway more, the temperature moves the strike. */
  weather?: Weather;
  /** A disease alert is open (plan part 5.6): every boar recovered is sampled for the vet. */
  sampling?: boolean;
  /** The load (plan part 5.10): lead-free is a sidegrade with a slightly different trajectory. */
  ammo?: Ammo;
  /** Observation mode (RW-19): a camera instead of the rifle. The trigger takes a photograph. */
  observe?: boolean;
  /** High seats standing at the field edges (RW-31). */
  seats?: Hide[];
  /** Every round fired, as it flew (co-op: the spotter watches the trace, plan part 6.2). */
  onFire?: (s: { from: Vec3; impact: Vec3 | null; hit: string | null; path: Vec3[] }) => void;
}

export interface CourseHooks {
  /** The first cardboard board the segment p→q crosses. */
  collide(p: Vec3, q: Vec3): { f: number; id: string } | null;
  onHit(id: string, impact: Vec3, eye: Vec3): void;
  onMiss(impact: Vec3 | null, eye: Vec3, aim: Vec3): void;
  /** What the scope is on (target, distance), or null. */
  aimInfo(eye: Vec3, aim: Vec3): string | null;
  summary(): string;
}

export interface CaseHooks {
  /** The safety lock's verdict on a shot from `origin` along `dir` (the real shot's bore, before trigger error). */
  lock(origin: Vec3, dir: Vec3, rifle: RifleSpec): Lock;
  /** Props the bullet can strike (never people): the first hit on segment p→q. */
  collide(p: Vec3, q: Vec3): { f: number; id: string } | null;
  onHit(id: string, impact: Vec3, lock: Lock): void;
  /** E: an action at a prop; true when handled. */
  interact(): boolean;
  contextLabel(): string | null;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const compass = (dx: number, dz: number) => ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'][Math.round(((Math.atan2(dz, dx) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8];

export function runHunt(valley: Valley, field: FieldApi, o: HuntOptions) {
  const dartMode = o.dart ?? null;
  const rifle = dartMode ? WREN : withAmmo(RIFLES[o.rifle], o.ammo ?? 'standard');
  let dose: Dose = 'M';
  /** Cases: the next round is a tag round (U toggles). */
  let tagRound = false;
  const maxRange = dartMode ? DART_RANGE : undefined;
  const terrain = valley.terrainModel;
  const herd = field.herd;
  const keys = bindings(o.keys);
  const zero = zeroAngle(rifle, dartMode ? 30 : 100);
  const dial = { elev: 0, wind: 0 };
  const rng = Rng.stream(herd.rng + 11, 'cases');
  let body: ShooterBody = setPosition(newBody(herd.rng, 'standing', 'none'), 'standing', 'none');
  // A high seat lifts the eye above the stance's own height (RW-31).
  let lift = 0;
  const eyeHeight = () => EYE[body.stance] + lift;
  valley.setEyeHeight(eyeHeight());
  const trig = newTrigger();
  let triggerDown = false;
  let recoil = { start: -10, kick: 0, settle: 1 };
  let clock = 0;
  const held = { breath: false, shift: false, scent: false };
  let binos = false;
  const sound = new FieldSound(o.sound !== false, o.volume);
  const captions = new Captions(document.getElementById('captions'), o.captions !== false);
  const log: string[] = [];
  let follow: Follow | null = null;
  let outcome: Outcome | null = null;
  const events: HuntEvent[] = [];
  /** The moment after (PRD): two seconds of stillness before the reaction is told. */
  const pending: Array<{ at: number; text: string }> = [];
  let lastPause = false;
  let breathFor = 0;
  /** The teaching trace of the shot being followed, shown after recovery (RW-45). */
  let teach: TeachInput | null = null;
  let replayOpen = false;
  const groupAlarm = herd.groups.map((g) => g.alarm);
  const emit = (e: Omit<HuntEvent, 't'>) => {
    const ev = { ...e, t: clock };
    events.push(ev);
    o.onEvent?.(ev);
  };

  $('valley').classList.add('range', 'hunt');
  $('range-hud').hidden = false;
  const photos: PhotoShot[] = [];
  if (o.observe) $('t-fire').textContent = 'PHOTO';
  const rifleLine = () =>
    ($('range-rifle').textContent = o.observe
      ? `Camera · ${o.place ?? 'Pine Ridge'} · ${photos.length} photo${photos.length === 1 ? '' : 's'}, ${new Set(photos.filter((p) => p.id !== 'none').map((p) => p.id)).size} animals`
      : dartMode
        ? `Wren dart rifle · ${PURPOSE_LABEL[dartMode.purpose]} · dose ${dose}`
        : `${rifle.name}${o.ammo === 'lead-free' ? ' (lead-free)' : ''} · ${o.place ?? 'Pine Ridge'}${o.weather ? ` · ${o.weather.label}` : ''}`);
  rifleLine();
  $('valley').classList.toggle('dart', !!dartMode);
  $('t-dose').textContent = `Dose ${dose}`;

  // ---- Field sign, scent cone, birds (part 2.4) ----
  const signGroup = new THREE.Group();
  const signMat = new THREE.MeshBasicMaterial({ color: 0x3a2c1e, fog: true });
  const signs: Array<{ x: number; z: number; group: number; read: boolean }> = [];
  /** The last patch of sign the player read, for the instructor (taken once). */
  let lastRead: { species: Animal['species']; dir: string } | null = null;
  for (const g of herd.groups) {
    for (let i = 0; i < 6; i++) {
      const x = g.home.x + (rng.next() - 0.5) * 70;
      const z = g.home.z + (rng.next() - 0.5) * 70;
      const m = new THREE.Mesh(new THREE.CircleGeometry(0.35, 6).rotateX(-Math.PI / 2), signMat);
      m.position.set(x, terrain.heightAt(x, z) + 0.03, z);
      signGroup.add(m);
      signs.push({ x, z, group: g.id, read: false });
    }
  }
  valley.add(signGroup);
  const cone = new THREE.Mesh(new THREE.CircleGeometry(280, 16, -0.45, 0.9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xf0e0a0, transparent: true, opacity: 0.12, depthWrite: false }));
  cone.visible = false;
  valley.add(cone);
  // Trail sign: one instanced mesh, reused every frame (no per-frame geometry).
  const trailGroup = new THREE.InstancedMesh(new THREE.CircleGeometry(0.18, 5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6b2a1c }), 400);
  trailGroup.count = 0;
  trailGroup.frustumCulled = false;
  valley.add(trailGroup);
  const tm = new THREE.Matrix4();
  const siteMarker = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 5).translate(0, 0.6, 0), new THREE.MeshBasicMaterial({ color: 0xff7a1a }));
  siteMarker.visible = false;
  valley.add(siteMarker);
  let birdsAt = -100;
  const birds = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.12, 4, 3), new THREE.MeshBasicMaterial({ color: 0x1c1c1c }));
    birds.add(b);
  }
  birds.visible = false;
  valley.add(birds);

  // ---- Aiming at animals, the clean-shot check ----
  /** A wounded animal found bedded can be finished with a second shot. */
  const finishable = (a: Animal): boolean => !!follow && follow.phase === 'bedded' && follow.animalId === a.id;
  function aimedAnimal(): Animal | null {
    const eye = valley.eye;
    const aim = valley.aimDir();
    let best: Animal | null = null;
    let bestAng = 0.02;
    for (const a of herd.animals) {
      if (a.activity === 'bed' && !a.alive && !finishable(a)) continue;
      const g = terrain.heightAt(a.x, a.z);
      const b = bodyOf(a, g);
      const d = { x: b.c.x - eye.x, y: b.c.y - eye.y, z: b.c.z - eye.z };
      const len = Math.hypot(d.x, d.y, d.z);
      if (len > 700) continue;
      const ang = Math.acos(Math.min(1, (d.x * aim.x + d.y * aim.y + d.z * aim.z) / len));
      if (ang < bestAng && lineOfSight(terrain, eye, b.c)) {
        bestAng = ang;
        best = a;
      }
    }
    return best;
  }

  const WILD_NAME: Record<WildKind, string> = { wolf: 'Wolf', bear: 'Bear', fox: 'Fox', hare: 'Hare', duck: 'Waterfowl' };
  /** Other wildlife near the line of sight (within 0.02 rad, in clear sight), or null. */
  function aimedWild() {
    const eye = valley.eye;
    const aim = valley.aimDir();
    let best: (typeof field.wild.list)[number] | null = null;
    let bestAng = 0.02;
    for (const w of field.wild.list) {
      if (!w.alive) continue;
      const c = { x: w.x, y: terrain.heightAt(w.x, w.z) + WILD[w.kind].size.h * 0.6, z: w.z };
      const d = Math.hypot(c.x - eye.x, c.y - eye.y, c.z - eye.z);
      if (d > 700) continue;
      const ang = Math.acos(Math.min(1, ((c.x - eye.x) * aim.x + (c.y - eye.y) * aim.y + (c.z - eye.z) * aim.z) / d));
      if (ang < bestAng && lineOfSight(terrain, eye, c)) {
        bestAng = ang;
        best = w;
      }
    }
    return best;
  }

  let lastCheck: Check | null = null;
  let checkAt = -1;
  /** The animal in the rifle scope and since when: held there 3 s and let go without a shot is a shot passed up. */
  let watched: { a: Animal; since: number; check: Check } | null = null;
  const passedIds = new Set<number>();
  function letGo(): void {
    if (watched && clock - watched.since >= 3 && !passedIds.has(watched.a.id) && watched.a.alive) {
      passedIds.add(watched.a.id);
      emit({ kind: 'passed', animal: watched.a, check: watched.check });
    }
    watched = null;
  }
  // ---- Finding animals: glassing spots them, sounds give a direction (owner report: "I can't find any") ----
  const spotted = new Set<number>();
  let spotAt = -1;
  let cueAt = 25 + rng.next() * 15;
  const groupWords = (g: (typeof herd.groups)[number]): string => {
    const sp = g.species;
    const n = g.members.filter((m) => herd.animals[m]?.alive).length;
    return n <= 1 ? `a lone ${sp}` : sp === 'boar' ? `a sounder of ${n} boar` : `a group of ${n} deer`;
  };
  /** Signed angle (degrees, + right) from the current aim to a point, and the distance. */
  const bearing = (x: number, z: number) => {
    const eye = valley.eye;
    const aim = valley.aimDir();
    const a1 = Math.atan2(aim.x, -aim.z);
    const a2 = Math.atan2(x - eye.x, -(z - eye.z));
    let d = ((a2 - a1 + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    return { deg: Math.round((d * 180) / Math.PI), dist: Math.hypot(x - eye.x, z - eye.z) };
  };
  function spotting(): void {
    if (clock - spotAt < 0.25) return;
    spotAt = clock;
    const eye = valley.eye;
    if (valley.scoped) {
      // Through binoculars or the scope: any animal in the view, in clear sight, within 900 m is spotted.
      const aim = valley.aimDir();
      const half = ((valley.scopeFovDeg * Math.PI) / 180) * 0.5;
      for (const a of herd.animals) {
        if (!a.alive || spotted.has(a.group)) continue;
        const c = { x: a.x, y: terrain.heightAt(a.x, a.z) + 0.9, z: a.z };
        const dx = c.x - eye.x;
        const dy = c.y - eye.y;
        const dz = c.z - eye.z;
        const d = Math.hypot(dx, dy, dz);
        if (d > 900) continue;
        const ang = Math.acos(Math.max(-1, Math.min(1, (dx * aim.x + dy * aim.y + dz * aim.z) / d)));
        if (ang > half || !lineOfSight(terrain, eye, c) || valley.treeField.blocksLine(eye, c)) continue;
        spotted.add(a.group);
        const g = herd.groups[a.group];
        if (g) {
          log.unshift(`Spotted: ${groupWords(g)}, about ${Math.round(d / 10) * 10} m to the ${compass(dx, dz)}.`);
          renderLog();
        }
      }
    }
    // Now and then a sound gives away a group you have not found yet.
    if (clock > cueAt) {
      cueAt = clock + 35 + rng.next() * 30;
      let best: { g: (typeof herd.groups)[number]; d: number; x: number; z: number } | null = null;
      for (const g of herd.groups) {
        const lead = herd.animals[g.members[0] as number];
        if (!lead || !lead.alive || spotted.has(g.id)) continue;
        const d = Math.hypot(lead.x - eye.x, lead.z - eye.z);
        if (d < 900 && (!best || d < best.d)) best = { g, d, x: lead.x, z: lead.z };
      }
      if (best) {
        log.unshift(`You hear ${best.g.species === 'deer' ? 'a deer bark' : 'boar grunting and rooting'} to the ${compass(best.x - eye.x, best.z - eye.z)}${best.d > 500 ? ', far off' : ''}. Glass that way.`);
        renderLog();
        sound.alarm(best.g.species, best.d * 1.5);
        captions.say(`[${best.g.species === 'deer' ? 'A deer barks' : 'Boar grunting'}, ${heardAt(best.d)}, ${compass(best.x - eye.x, best.z - eye.z)}]`);
      }
    }
  }

  function renderCheck(): void {
    if (clock - checkAt < 0.25) return;
    checkAt = clock;
    const el = $('hunt-check');
    if ((!valley.scoped || binos) && o.course) {
      el.className = '';
      el.textContent = o.course.summary();
      return;
    }
    if ((!valley.scoped || binos) && !o.caseHooks && o.assist !== 'purist') {
      // Guided and Standard: point toward the nearest spotted group you are not looking at.
      lastCheck = null;
      letGo();
      let near: { g: (typeof herd.groups)[number]; deg: number; dist: number } | null = null;
      for (const id of spotted) {
        const g = herd.groups[id];
        const lead = g && herd.animals.find((a) => a.group === id && a.alive);
        if (!g || !lead) continue;
        const b = bearing(lead.x, lead.z);
        if (!near || b.dist < near.dist) near = { g, ...b };
      }
      el.className = '';
      el.textContent = near ? `Spotted: ${groupWords(near.g)} · ${Math.round(near.dist / 10) * 10} m · ${Math.abs(near.deg) < 4 ? 'straight ahead' : `${Math.abs(near.deg)}° ${near.deg > 0 ? 'right' : 'left'}`}` : spotted.size ? '' : 'Glass the open ground with the binoculars (B) to spot animals.';
      return;
    }
    if (!valley.scoped || binos) {
      el.textContent = '';
      lastCheck = null;
      letGo();
      return;
    }
    if (o.course) {
      const info = o.course.aimInfo(valley.eye, valley.aimDir());
      el.className = info ? 'ok' : '';
      el.textContent = info ?? '';
      return;
    }
    if (o.caseHooks) {
      // In a case the scope shows the safety lock's verdict on where it points, all the time.
      const eye = valley.eye;
      const aim = valley.aimDir();
      const l = o.caseHooks.lock(boreOrigin(eye, aim, rifle), boreFrom(aim, zero + dial.elev, dial.wind), rifle);
      el.className = l.allowed ? 'ok' : 'bad';
      el.textContent = l.allowed ? `Safety lock: clear${tagRound ? ' · tag round loaded' : ''}` : `Safety lock: ${l.reasons.join(' ')}`;
      return;
    }
    const a = aimedAnimal();
    if (!a) {
      // Other wildlife in the reticle: say plainly that it is protected.
      const w = aimedWild();
      el.className = w ? (w.kind === 'wolf' && o.wolfPermit ? 'warn' : 'bad') : '';
      el.textContent = w ? (w.kind === 'wolf' && o.wolfPermit ? 'Wolf: a permit covers one problem wolf. Be sure.' : `${WILD_NAME[w.kind]}: protected, never a target`) : '';
      lastCheck = null;
      letGo();
      return;
    }
    if (watched && watched.a !== a) letGo();
    const c = cleanShotCheck({ eye: valley.eye, target: a, others: herd.animals, terrain, stance: body.stance, support: body.support, hour: herd.hour, maxRange, nightOrder: !!o.weather?.night });
    lastCheck = c;
    if (!watched) watched = { a, since: clock, check: c };
    else watched.check = c;
    const name = `${a.species === 'deer' ? 'Deer' : 'Boar'}, ${a.age === 'young' ? 'young' : a.sex === 'f' ? 'female' : 'male'}`;
    const shown = o.assist === 'purist' ? c.issues.filter((i) => i.includes('backstop') || i.includes('skyline')) : c.issues;
    el.className = c.ok ? 'ok' : c.violation ? 'bad' : 'warn';
    el.textContent = o.assist === 'guided' || o.assist === 'standard' ? `${name} · ${Math.round(Math.hypot(a.x - valley.eye.x, a.z - valley.eye.z))} m · ${c.ok ? 'clean shot' : shown.join(' · ')}` : shown.length ? shown.join(' · ') : '';
  }

  // ---- The shot ----
  function fire(br: Break, ignoreGround = false): { hit: string | null; zone: Zone | 'miss'; los: boolean } {
    const eye = valley.eye;
    const aim = valley.aimDir();
    const target = aimedAnimal();
    const check = target ? cleanShotCheck({ eye, target, others: herd.animals, terrain, stance: body.stance, support: body.support, hour: herd.hour, maxRange, nightOrder: !!o.weather?.night }) : null;
    const bodies = herd.animals.filter((a) => !(a.activity === 'bed' && !a.alive) || finishable(a)).map((a) => ({ a, b: bodyOf(a, terrain.heightAt(a.x, a.z)) }));
    let lock: Lock | null = null;
    if (o.caseHooks) {
      // The safety lock decides first: a refused shot is never fired.
      lock = o.caseHooks.lock(boreOrigin(eye, aim, rifle), boreFrom(aim, zero + dial.elev + br.error.y, dial.wind + br.error.x), rifle);
      if (!lock.allowed) {
        log.unshift(`Safety lock: the shot was refused. ${lock.reasons.join(' ')}`);
        renderLog();
        emit({ kind: 'refused' });
        return { hit: null, zone: 'miss', los: false };
      }
    }
    const result = fireShot({
      origin: boreOrigin(eye, aim, rifle),
      dir: boreFrom(aim, zero + dial.elev + br.error.y, dial.wind + br.error.x),
      // The rifle is zeroed at 15 °C: colder powder is slower, so long shots strike a little low.
      rifle: o.weather ? { ...rifle, muzzleVelocity: rifle.muzzleVelocity * o.weather.mvFactor } : rifle,
      wind: (p, t) => valley.wind.at(p, valley.windTime + t),
      collide: (p, q) => {
        let best: { f: number; id: string } | null = null;
        for (const { a, b } of bodies) {
          const f = hitBody(b, p, q);
          if (f !== null && (!best || f < best.f)) best = { f, id: String(a.id) };
        }
        const extra = o.caseHooks?.collide(p, q) ?? o.course?.collide(p, q);
        if (extra && (!best || extra.f < best.f)) best = extra;
        const w = hitWild(field.wild, terrain.heightAt, p, q, field.lake);
        if (w && (!best || w.f < best.f)) best = { f: w.f, id: `wild:${w.id}` };
        return best;
      },
      ground: ignoreGround ? undefined : terrain.heightAt,
      maxTime: 2.5,
    });
    o.onFire?.({ from: boreOrigin(eye, aim, rifle), impact: result.impact, hit: result.hit, path: result.path });
    const f = recoilFactor(body.stance, body.support);
    recoil = { start: clock, kick: rifle.recoil.kick * f.kick, settle: rifle.recoil.settle * f.settle };
    if (dartMode) sound.impact('paper', 0, 20);
    else sound.shot();
    haptic(35);
    field.noise(eye.x, eye.z, dartMode ? 0.2 : 1);
    if (o.caseHooks && result.hit?.startsWith('prop:') && result.impact && lock) {
      o.caseHooks.onHit(result.hit.slice(5), result.impact, lock);
      return { hit: result.hit, zone: 'miss', los: true };
    }
    if (o.caseHooks) {
      log.unshift(result.hit === 'ground' ? 'The round went into the ground behind: nothing hit.' : 'The round flew on: nothing hit.');
      renderLog();
      return { hit: result.hit, zone: 'miss', los: false };
    }
    const hitAnimal = result.hit && result.hit !== 'ground' ? herd.animals[Number(result.hit)] : undefined;
    const zone: Zone | 'miss' = hitAnimal && result.impact ? zoneOf(bodyOf(hitAnimal, terrain.heightAt(hitAnimal.x, hitAnimal.z)), result.impact) : 'miss';
    const struck = hitAnimal ?? target;
    const windAt = valley.windTime;
    const aimPoint = struck ? bodyOf(struck, terrain.heightAt(struck.x, struck.z)).c : result.impact;
    const range = aimPoint ? Math.max(20, (aimPoint.x - eye.x) * aim.x + (aimPoint.y - eye.y) * aim.y + (aimPoint.z - eye.z) * aim.z) : 300;
    const shotTeach: TeachInput = {
      eye: { ...eye },
      aim: { ...aim },
      rifle,
      zero,
      hold: { ...dial },
      error: br.error,
      jerk: br.jerk,
      wind: (p, t) => valley.wind.at(p, windAt + t),
      range,
      zones: zones(valley.wind, eye, { x: eye.x + aim.x * range, y: eye.y + aim.y * range, z: eye.z + aim.z * range }, windAt),
      pause: lastPause,
      breathHeld: breathFor,
    };
    if (result.hit?.startsWith('wild:')) {
      // Other wildlife: never a target. It goes down; the shot is on the record.
      const w = field.wild.list[Number(result.hit.slice(5))];
      if (w) {
        w.alive = false;
        emit({ kind: 'shot', zone: 'vitals', jerk: br.jerk, wild: w.kind, check: check ?? undefined });
        log.unshift(w.kind === 'wolf' && o.wolfPermit ? 'The problem wolf is down, under the permit. Report it.' : `You hit ${WILD[w.kind].label}: protected, never a target. It went down. Report it honestly.`);
        renderLog();
      }
      return { hit: result.hit, zone: 'miss', los: true };
    }
    if (o.course) {
      // The field course: cardboard only. The replay works for every shot.
      teach = shotTeach;
      if (result.hit?.startsWith('card:') && result.impact) o.course.onHit(result.hit.slice(5), result.impact, eye);
      else {
        o.course.onMiss(result.impact, eye, aim);
        if (dial.elev !== 0 || dial.wind !== 0) {
          log.unshift(`Your dial is at ${dial.elev.toFixed(1)} up and ${dial.wind.toFixed(1)} right: the round goes that much off your aim. Backspace sets it back to zero.`);
          renderLog();
        }
      }
      return { hit: result.hit, zone: 'miss', los: true };
    }
    if (hitAnimal && follow && finishable(hitAnimal) && zone !== 'graze') {
      // The finishing shot: the follow-up goes on, now to recover it.
      emit({ kind: 'shot', animal: hitAnimal, zone, check: check ?? undefined, jerk: br.jerk, finish: true });
      follow.phase = 'down';
      log.unshift('Finished it. Walk up and recover it (E).');
      renderLog();
      return { hit: result.hit, zone, los: true };
    }
    if (follow && outcome && target && finishable(target)) {
      // A missed (or grazing) finishing shot: the wounded animal gets up and goes on. It is still the same
      // follow-up, never a new shot with a new outcome.
      const f = follow;
      emit({ kind: 'shot', zone: zone === 'graze' ? 'graze' : 'miss', check: check ?? undefined, jerk: br.jerk, finish: true });
      f.phase = 'running';
      target.activity = 'flee';
      outcome = { ...outcome, run: Math.hypot(target.x - f.site.x, target.z - f.site.z) + 120 };
      target.heading = Math.atan2(target.z - eye.z, target.x - eye.x);
      log.unshift('Missed the finishing shot: it got up and went on. Let it settle, then follow again, slowly.');
      renderLog();
      return { hit: result.hit, zone, los: true };
    }
    if (result.impact) {
      const dist = Math.hypot(result.impact.x - eye.x, result.impact.z - eye.z);
      sound.impact(hitAnimal ? 'paper' : 'ground', result.time + dist / 343, dist);
      captions.say(hitAnimal ? '[A dull thump: the round struck the animal]' : '[A miss: the round smacks into earth or wood]', result.time + dist / 343);
    }
    emit({ kind: 'shot', animal: struck ?? undefined, zone, check: check ?? undefined, jerk: br.jerk });
    watched = null;
    if (struck && dartMode) {
      // A dart: a body hit sedates the animal after a short trot; a miss or a graze only startles it.
      if (zone === 'miss' || zone === 'graze') {
        pending.push({ at: clock + 2, text: `The dart ${zone === 'miss' ? 'missed' : 'glanced off'}: the ${struck.species} startled.` });
        return { hit: result.hit, zone, los: !!target };
      }
      outcome = { zone: 'vitals', run: 40 + rng.next() * 40, down: 8, wounded: false, reaction: 'flinched at the dart and trotted off' };
      follow = startFollow(struck, 'vitals');
      follow.inspected = true;
      siteMarker.position.set(struck.x, terrain.heightAt(struck.x, struck.z), struck.z);
      siteMarker.visible = true;
      trailGroup.count = 0;
      struck.alive = false;
      struck.activity = 'flee';
      struck.heading = Math.atan2(struck.z - eye.z, struck.x - eye.x) + (rng.next() - 0.5) * 1.2;
      teach = shotTeach;
      pending.push({ at: clock + 2, text: `The ${struck.species} ${outcome.reaction}. Give the drug a minute, then walk up quietly.` });
      return { hit: result.hit, zone, los: true };
    }
    if (struck) {
      outcome = outcomeOf(zone, () => rng.next());
      follow = startFollow(struck, zone);
      siteMarker.position.set(struck.x, terrain.heightAt(struck.x, struck.z), struck.z);
      siteMarker.visible = true;
      trailGroup.count = 0;
      if (follow.phase === 'running') {
        // The hit animal leaves its group: the hunt moves it now (alive = false keeps the herd's hands off).
        struck.alive = false;
        struck.activity = 'flee';
        struck.heading = Math.atan2(struck.z - eye.z, struck.x - eye.x) + (rng.next() - 0.5) * 1.2;
      }
      teach = shotTeach;
      $('replay-open').hidden = true;
      pending.push({ at: clock + 2, text: `${struck.species === 'deer' ? 'The deer' : 'The boar'} ${outcome.reaction}${check && !check.ok ? ` · doubtful shot: ${check.issues[0]}` : ''}` });
    } else pending.push({ at: clock + 2, text: 'No animal in the reticle: the shot went into the hillside.' });
    return { hit: result.hit, zone, los: !!target };
  }

  function renderLog(): void {
    $('range-log').innerHTML = log
      .slice(0, 4)
      .map((l) => `<li>${l}</li>`)
      .join('');
  }

  // ---- Follow-up ----
  function stepFollow(dt: number): void {
    if (!follow || !outcome) return;
    const f = follow;
    f.t += dt;
    const a = herd.animals[f.animalId] as Animal;
    const eye = valley.eye;
    if (f.phase === 'running') {
      const travelled = Math.hypot(a.x - f.site.x, a.z - f.site.z);
      const lim = terrain.size / 2 - 40;
      const sp = outcome.wounded ? 3.5 : 8;
      // Never off the map: at the valley's edge a hit animal goes down there (before, it ran out of the valley).
      const nx = Math.max(-lim, Math.min(lim, a.x + Math.cos(a.heading) * sp * dt));
      const nz = Math.max(-lim, Math.min(lim, a.z + Math.sin(a.heading) * sp * dt));
      const blocked = Math.hypot(nx - a.x, nz - a.z) < sp * dt * 0.35;
      if (travelled < outcome.run && !blocked) {
        a.x = nx;
        a.z = nz;
        a.heading += (rng.next() - 0.5) * 0.15;
        trackMove(f, a.x, a.z);
      } else {
        a.activity = 'bed';
        f.phase = outcome.wounded ? 'bedded' : 'down';
      }
    }
    if (tooEarly(f, eye)) {
      // Followed too soon: it gets up and goes on.
      f.pushed++;
      f.phase = 'running';
      a.activity = 'flee';
      outcome = { ...outcome, run: Math.hypot(a.x - f.site.x, a.z - f.site.z) + 150 };
      a.heading = Math.atan2(a.z - eye.z, a.x - eye.x);
      log.unshift('It got up and went on: you followed too soon.');
      renderLog();
      emit({ kind: 'pushed', animal: a });
    }
    // Trail sign shows near the player (all of it once the dog is on it).
    const showR = f.dog ? 1e9 : 25;
    let n = 0;
    for (const p of f.trail) {
      if (n >= 400 || Math.hypot(p.x - eye.x, p.z - eye.z) > showR) continue;
      trailGroup.setMatrixAt(n++, tm.makeTranslation(p.x, terrain.heightAt(p.x, p.z) + 0.03, p.z));
    }
    trailGroup.count = n;
    trailGroup.instanceMatrix.needsUpdate = true;
    const near = Math.hypot(eye.x - a.x, eye.z - a.z) < 25;
    let text = '';
    if (f.t < 2 && f.phase !== 'recovered') {
      $('hunt-follow').textContent = '';
      return;
    }
    const toSite = Math.hypot(eye.x - f.site.x, eye.z - f.site.z);
    const wait = Math.max(0, WAIT_S - f.t);
    if (f.phase === 'none') text = toSite < 8 ? (f.inspected ? strikeSign(f.zone) : 'At the strike site: press E to inspect.') : 'Check the shot: walk to the orange marker where it stood (E to inspect).';
    else if (f.phase === 'recovered') text = 'Recovered. Well done: a clean, finished job.';
    else if (near && f.phase === 'down') text = 'Found it down. Press E to recover and tag it.';
    else if (near && f.phase === 'bedded') text = 'Found it, still alive. Finish it with a close, careful shot.';
    else if (!f.inspected) text = toSite < 8 ? 'At the strike site: press E to inspect.' : `Mark where it stood (orange marker)${outcome.wounded && wait > 0 ? `, and wait ${Math.ceil(wait)} s before following` : ''}. Then inspect the strike site (E).`;
    else text = `${strikeSign(f.zone)} Follow the sign (dark marks), or press G for the tracking dog.${outcome.wounded && wait > 0 ? ` Wait ${Math.ceil(wait)} s first.` : ''}`;
    $('hunt-follow').textContent = text;
  }

  function inspect(): void {
    if (o.caseHooks?.interact()) return;
    if (o.extra?.interact()) return;
    const eye = valley.eye;
    if (follow) {
      const a = herd.animals[follow.animalId] as Animal;
      if (Math.hypot(eye.x - follow.site.x, eye.z - follow.site.z) < 8 && !follow.inspected) {
        follow.inspected = true;
        emit({ kind: 'inspected', zone: follow.zone });
        return;
      }
      if (follow.phase === 'down' && Math.hypot(eye.x - a.x, eye.z - a.z) < 25 && dartMode) {
        // Working on a sedated animal: the dose, the purpose and the day decide what happens.
        const out = dartOutcome({ purpose: dartMode.purpose, animal: a, dose, warm: dartMode.warm, roll: rng.next() });
        follow.phase = 'recovered';
        emit({ kind: 'darted', animal: a, dart: out });
        if (out.result === 'relocated') a.activity = 'bed';
        else {
          // Released: it gets up and goes back to its group.
          a.alive = true;
          a.activity = 'walk';
          a.awareness = 0.6;
        }
        log.unshift(out.text);
        renderLog();
        return;
      }
      if (follow.phase === 'down' && Math.hypot(eye.x - a.x, eye.z - a.z) < 25) {
        follow.phase = 'recovered';
        a.activity = 'bed';
        const sampled = !!o.sampling && a.species === 'boar';
        emit({ kind: 'recovered', animal: a, zone: follow.zone, sampled });
        log.unshift(`Recovered, tagged and checked.${sampled ? ' A sample is taken for the vet (disease alert).' : ''} Press R for the shot replay.`);
        $('replay-open').hidden = !teach;
        renderLog();
        return;
      }
    }
    // Reading sign near a group's ground.
    for (const s of signs) if (Math.hypot(eye.x - s.x, eye.z - s.z) < 6 && readSign(s)) return;
    hideAction();
  }

  /** Reads one patch of sign. Only reading: walking over sign never inspects a strike site or recovers. */
  function readSign(s: (typeof signs)[number]): boolean {
    const g = herd.groups[s.group];
    if (!g) return false;
    const lead = herd.animals[g.members[0] as number] as Animal;
    const dir = compass(lead.x - s.x, lead.z - s.z);
    log.unshift(`Fresh ${g.species === 'deer' ? 'slots and pellets' : 'rooting and tracks'}: ${g.members.length > 1 ? `a group of about ${g.members.length}` : 'a lone animal'}, the freshest toward the ${dir}.`);
    renderLog();
    s.read = true;
    lastRead = { species: g.species, dir: `toward the ${dir}` };
    return true;
  }

  function act(a: Action): void {
    if (a === 'stance') {
      const next = STANCES[(STANCES.indexOf(body.stance) + 1) % STANCES.length] ?? 'standing';
      body = setPosition(body, next, SUPPORTS[next][SUPPORTS[next].length - 1] ?? 'none');
    } else if (a === 'support') {
      const list = SUPPORTS[body.stance];
      body = setPosition(body, body.stance, list[(list.indexOf(body.support) + 1) % list.length] ?? 'none');
    } else if (a === 'shift') held.shift = true;
    else if ((a === 'dialUp' || a === 'dialDown' || a === 'dialLeft' || a === 'dialRight') && (!valley.scoped || binos)) {
      // In the field the dial turns only with the rifle scope up: with it down, the same keys walk.
      return;
    } else if (a === 'dialUp') dial.elev = Math.round((dial.elev + 0.1) * 10) / 10;
    else if (a === 'dialDown') dial.elev = Math.round((dial.elev - 0.1) * 10) / 10;
    else if (a === 'dialLeft') dial.wind = Math.round((dial.wind - 0.1) * 10) / 10;
    else if (a === 'dialRight') dial.wind = Math.round((dial.wind + 0.1) * 10) / 10;
    else if (a === 'dialZero') dial.elev = dial.wind = 0;
    valley.setEyeHeight(eyeHeight());
    $('range-dial').textContent = `Dial ${dial.elev.toFixed(1)} up · ${dial.wind.toFixed(1)} right (mrad)`;
  }

  /** The rifle scope's magnification, kept while the binoculars (7×) are up. */
  let rifleMag = 0;
  function binoculars(on: boolean): void {
    if (on && !binos) rifleMag = valley.magnification;
    binos = on;
    valley.arrowsDial = !on; // with the binoculars up the arrow keys walk, as W A S D do
    $('valley').classList.toggle('bino', on);
    valley.setScope(on, on ? 7 : rifleMag || undefined, on);
  }
  /** From the binoculars straight to the rifle scope (the scope key or button while glassing). */
  function toRifleScope(): void {
    binoculars(false);
    valley.setScope(true, rifleMag || undefined);
  }
  /** A shot is never dropped silently: if the binoculars are up, say so. */
  function triggerBroke(br: Break): void {
    if (binos) {
      log.unshift('Lower the binoculars (B), or press the scope key, to shoot.');
      renderLog();
      return;
    }
    void fire(br);
  }

  function toggleTag(): void {
    tagRound = !tagRound;
    $('t-tag').classList.toggle('on', tagRound);
    log.unshift(tagRound ? 'Tag round loaded: it marks an empty vehicle for the rangers.' : 'Standard round loaded.');
    renderLog();
  }

  function cycleDose(): void {
    dose = DOSES[(DOSES.indexOf(dose) + 1) % DOSES.length] ?? 'M';
    rifleLine();
    $('t-dose').textContent = `Dose ${dose}`;
  }

  function callDog(): void {
    if (!follow || follow.phase === 'none' || follow.phase === 'recovered' || follow.dog) return;
    follow.dog = true;
    log.unshift('The tracking dog is on the line: follow it along the trail.');
    renderLog();
    emit({ kind: 'dog' });
  }

  // ---- Hides and fieldcraft (RW-31), observation mode (RW-19) ----
  const hideView = new HideView(terrain.heightAt);
  valley.add(hideView.group);
  const seats = o.seats ?? [];
  hideView.show(seats);
  let hide: Hide | null = null;
  let building: { x: number; z: number; until: number } | null = null;
  const builtHides: Hide[] = [];
  const nearSeat = () => seats.find((h) => Math.hypot(valley.eye.x - h.x, valley.eye.z - h.z) < 4) ?? null;
  const canBuildHere = () => !hide && !building && canBuildBrush(valley.treeField.countNear(valley.eye.x, valley.eye.z, 12));
  /** E with nothing else to do: climb a high seat, climb down, or build a brush hide from the cover here. */
  function hideAction(): boolean {
    const seat = nearSeat();
    if (hide?.kind === 'high-seat') {
      hide = null;
      lift = 0;
      valley.setEyeHeight(eyeHeight());
      log.unshift('Down from the high seat.');
    } else if (seat) {
      hide = seat;
      lift = SEAT_LIFT;
      valley.setEyeHeight(eyeHeight());
      log.unshift('Up in the high seat: above their line of sight, and your scent carries over them. Keep still.');
    } else if (canBuildHere()) {
      const e = valley.eye;
      building = { x: e.x, z: e.z, until: clock + BUILD_S };
      log.unshift(`Building a hide from the brush around you (${BUILD_S} s). Keep still.`);
    } else return false;
    renderLog();
    return true;
  }
  function stepHide(): void {
    const e = valley.eye;
    if (building) {
      if (Math.hypot(e.x - building.x, e.z - building.z) > 2) {
        building = null;
        log.unshift('You moved off: the hide is left half-built.');
        renderLog();
      } else if (clock >= building.until) {
        hide = { kind: 'brush', x: building.x, z: building.z };
        builtHides.push(hide);
        hideView.show([...seats, ...builtHides]);
        building = null;
        log.unshift('The hide is up. It breaks your outline best in shade: dawn, dusk, and under the trees.');
        renderLog();
      }
    }
    if (hide && Math.hypot(e.x - hide.x, e.z - hide.z) > HIDE_R) {
      if (hide.kind === 'high-seat') {
        lift = 0;
        valley.setEyeHeight(eyeHeight());
      }
      hide = null;
    }
    // Walking back into a hide already built.
    if (!hide) hide = builtHides.find((h) => Math.hypot(e.x - h.x, e.z - h.z) <= HIDE_R) ?? null;
  }
  /** Observation mode: the trigger takes a photograph of what is in the middle of the view. */
  function takePhoto(): void {
    const a = aimedAnimal();
    const w = a ? null : aimedWild();
    const where = (x: number, z: number) => Math.round(Math.hypot(x - valley.eye.x, z - valley.eye.z));
    if (a) {
      photos.push({ id: `a:${a.id}`, cls: `${a.species} ${a.sex} ${a.age}` });
      log.unshift(`Photo: ${a.species === 'deer' ? 'deer' : 'boar'}, ${a.age === 'young' ? 'young' : `${a.age} ${a.sex === 'f' ? 'female' : 'male'}`} · ${where(a.x, a.z)} m.`);
    } else if (w) {
      photos.push({ id: `w:${w.id}`, cls: w.kind });
      log.unshift(`Photo: ${WILD_NAME[w.kind].toLowerCase()} · ${where(w.x, w.z)} m.`);
    } else {
      photos.push({ id: 'none', cls: 'none' });
      log.unshift('Photo: no animal in the middle of the frame.');
    }
    emit({ kind: 'photo' });
    renderLog();
    rifleLine();
  }

  /** What E would do here and now (the touch context button shows it), or null. */
  function contextAction(): string | null {
    if (o.caseHooks) return o.caseHooks.contextLabel();
    const extra = o.extra?.contextLabel();
    if (extra) return extra;
    const eye = valley.eye;
    if (follow) {
      const a = herd.animals[follow.animalId] as Animal;
      if (!follow.inspected && Math.hypot(eye.x - follow.site.x, eye.z - follow.site.z) < 8) return 'Inspect';
      if (follow.phase === 'down' && Math.hypot(eye.x - a.x, eye.z - a.z) < 25) return dartMode ? 'Work on it' : 'Recover';
    }
    for (const sgn of signs) if (!sgn.read && Math.hypot(eye.x - sgn.x, eye.z - sgn.z) < 6) return 'Read sign';
    if (hide?.kind === 'high-seat') return 'Climb down';
    if (nearSeat()) return 'Climb the high seat';
    if (canBuildHere()) return 'Build a hide';
    return null;
  }
  let contextAt = -1;
  function renderContext(): void {
    if (clock - contextAt < 0.25) return;
    contextAt = clock;
    const label = contextAction();
    const act = $('t-act');
    act.hidden = !label;
    if (label) act.textContent = label;
    $('t-dog').hidden = !follow || follow.phase === 'none' || follow.phase === 'recovered' || follow.dog;
    $('t-replay').hidden = !teach || follow?.phase !== 'recovered';
    $('t-scent').classList.toggle('on', held.scent);
  }

  function toggleReplay(open = !replayOpen): void {
    const el = $('replay');
    if (open && (!teach || (follow?.phase !== 'recovered' && !o.course))) return;
    replayOpen = open;
    el.hidden = !open;
    if (open && teach) {
      document.exitPointerLock?.();
      renderReplay(el, teachShot(teach));
      $('replay-close').addEventListener('click', () => toggleReplay(false), { once: true });
    }
  }

  const listeners: Array<() => void> = [];
  const on = (el: EventTarget, type: string, fn: (e: Event) => void) => {
    el.addEventListener(type, fn);
    listeners.push(() => el.removeEventListener(type, fn));
  };
  on(window, 'keydown', (e) => {
    const k = (e as KeyboardEvent).code;
    if (k === 'KeyB') return binoculars(!binos);
    if (k === keys.scope && binos) return toRifleScope();
    if (k === 'KeyQ') return void (held.scent = true);
    if (k === 'KeyE') return inspect();
    if (k === 'KeyR') return toggleReplay();
    if (k === 'KeyV' && dartMode) return cycleDose();
    if (k === 'KeyU' && o.caseHooks) return toggleTag();
    if (k === 'Escape' && replayOpen) return toggleReplay(false);
    if (k === 'KeyG') return callDog();
    const a = actionFor(k, keys);
    if (!a || a === 'scope') return;
    e.preventDefault();
    if (a === 'breath') held.breath = true;
    else act(a);
  });
  on(window, 'keyup', (e) => {
    const k = (e as KeyboardEvent).code;
    if (k === 'KeyQ') held.scent = false;
    if (actionFor(k, keys) === 'breath') held.breath = false;
  });
  const wake = () => sound.wake();
  on(window, 'pointerdown', wake);
  on($('t-breath'), 'pointerdown', (e) => {
    e.preventDefault();
    held.breath = true;
  });
  for (const t of ['pointerup', 'pointerleave', 'pointercancel']) on($('t-breath'), t, () => (held.breath = false));
  on($('replay-open'), 'click', () => toggleReplay(true));
  on($('t-replay'), 'click', () => toggleReplay(true));
  on($('t-act'), 'click', () => inspect());
  on($('t-dog'), 'click', () => callDog());
  on($('t-bino'), 'click', () => binoculars(!binos));
  on($('t-scope'), 'click', () => {
    if (binos) toRifleScope();
  });
  on($('view'), 'mousedown', (e) => {
    if ((e as MouseEvent).button === 2 && binos) toRifleScope();
  });
  on($('t-scent'), 'click', () => (held.scent = !held.scent));
  on($('t-dose'), 'click', () => cycleDose());
  on($('t-tag'), 'click', () => toggleTag());
  on($('t-pos'), 'click', () => act('stance'));
  on($('t-sup'), 'click', () => act('support'));
  act('dialZero');

  let lastEye = valley.eye;
  let lastJumps = valley.jumps;
  const api = {
    /** The animal under the scope's centre (AI spotter, plan part 6.3). */
    aimed(): Animal | null {
      return valley.scoped && !binos ? aimedAnimal() : null;
    },
    /** VR (plan part 6.4): the right grip holds the breath. */
    setBreath(v: boolean): void {
      held.breath = v;
    },
    /** VR: the controller buttons that stand for keys (dial, context action, dog). */
    control(a: 'context' | 'dog' | 'dialUp' | 'dialDown' | 'dialLeft' | 'dialRight' | 'dialZero'): void {
      if (a === 'context') inspect();
      else if (a === 'dog') callDog();
      else act(a);
    },
    /** VR: the left hand raised to the eyes holds the binoculars. */
    binoculars(on: boolean): void {
      if (on !== binos) binoculars(on);
    },
    /** VR: the player's own body sets the stance (head height) and the rest (the fore-end on a trunk or the ground). */
    setPosition(stance: Stance, support: Support): void {
      if (body.stance === stance && body.support === support) return;
      body = setPosition(body, stance, SUPPORTS[stance].includes(support) ? support : 'none');
    },
    trigger(down: boolean): void {
      if (o.observe) {
        if (!down) takePhoto();
        return;
      }
      if (down) {
        triggerDown = true;
        trig.down = true;
        return;
      }
      triggerDown = false;
      if (trig.down) {
        const br = squeeze(trig, 0, { down: false, aimMotion: 0 });
        if (br) triggerBroke(br);
      }
    },
    frame(dt: number): void {
      clock += dt;
      stepHide();
      const look = valley.takeLookDelta();
      // The view was lowered some other way (scope key, Menu): the binoculars are down too.
      if (binos && !valley.scoped) binoculars(false);
      const out = stepBody(body, dt, { holdBreath: held.breath, aimMove: look, shiftBody: held.shift, cold: o.weather?.cold, comfort: o.comfort });
      held.shift = false;
      lastPause = out.pause;
      breathFor = held.breath ? breathFor + dt : 0;
      const br = squeeze(trig, dt, { down: triggerDown, aimMotion: Math.hypot(look.x, look.y) });
      if (br) triggerBroke(br);
      const rc = recoilOffset(clock - recoil.start, recoil.kick, recoil.settle);
      const swayK = binos ? 0.25 : 1; // binoculars: no rifle wobble, only the hands
      valley.viewOffset.yaw = steady ? 0 : (-out.sway.x / 1000) * swayK - rc.right / 1000;
      valley.viewOffset.pitch = steady ? 0 : (out.sway.y / 1000) * swayK + rc.up / 1000;
      $('tunnel').style.opacity = String(out.tunnel);
      $('range-body').textContent = `${body.stance[0]?.toUpperCase()}${body.stance.slice(1)}${body.support !== 'none' ? `, ${body.support}` : ''} · pulse ${Math.round(body.pulse)}`;
      const bar = $('range-breath');
      bar.style.setProperty('--phase', String(body.breath));
      bar.classList.toggle('pause', out.pause);
      bar.hidden = o.assist === 'purist';
      // Scent cone on the ground, downwind of you (Q).
      const eye = valley.eye;
      cone.visible = held.scent;
      if (held.scent) {
        const w = valley.wind.at(eye, valley.windTime);
        cone.position.set(eye.x, terrain.heightAt(eye.x, eye.z) + 0.5, eye.z);
        cone.rotation.y = -Math.atan2(w.z, w.x);
      }
      // Birds flush when you hurry past: an alarm the animals hear.
      // A teleport is not a sprint: it does not flush the birds.
      const speed = valley.jumps !== lastJumps ? 0 : Math.hypot(eye.x - lastEye.x, eye.z - lastEye.z) / Math.max(dt, 1e-3);
      lastEye = eye;
      lastJumps = valley.jumps;
      if (speed > 4 && clock - birdsAt > 25 && rng.next() < dt * 0.4) {
        birdsAt = clock;
        birds.position.set(eye.x + 30, terrain.heightAt(eye.x + 30, eye.z) + 2, eye.z + 10);
        birds.visible = true;
        field.noise(birds.position.x, birds.position.z, 0.15);
        log.unshift('Birds flushed, scolding: everything nearby heard it.');
        renderLog();
      }
      if (birds.visible) {
        const age = clock - birdsAt;
        birds.children.forEach((b, i) => b.position.set(Math.cos(i * 1.7) * age * 4, age * (3 + i * 0.3), Math.sin(i * 1.7) * age * 4));
        if (age > 6) birds.visible = false;
      }
      // The moment after: the reaction is told once the stillness has passed.
      for (let i = pending.length - 1; i >= 0; i--) {
        const p = pending[i];
        if (p && clock >= p.at) {
          log.unshift(p.text);
          pending.splice(i, 1);
          renderLog();
        }
      }
      // Ambience and alarm calls (part 2.8).
      const wv = valley.wind.at(eye, valley.windTime);
      sound.ambience(dt, { hour: herd.hour, wind: Math.hypot(wv.x, wv.z), duck: (valley.scoped ? 0.6 : 0) + (held.breath ? 0.4 : 0), pulse: body.pulse });
      herd.groups.forEach((g, i) => {
        if (g.alarm > (groupAlarm[i] ?? 0) + 1) {
          const lead = herd.animals[g.members[0] as number];
          if (lead) {
            const d = Math.hypot(lead.x - eye.x, lead.z - eye.z);
            sound.alarm(g.species, d);
            captions.say(`[${g.species === 'deer' ? 'Deer alarm bark' : 'Boar alarm grunt'}, ${heardAt(d)}, ${compass(lead.x - eye.x, lead.z - eye.z)}]`);
          }
        }
        groupAlarm[i] = g.alarm;
      });
      // Walking past sign reads it for you.
      for (const s of signs) if (!s.read && Math.hypot(eye.x - s.x, eye.z - s.z) < 3) readSign(s);
      stepFollow(dt);
      if (!o.caseHooks && !o.course) spotting();
      renderCheck();
      renderContext();
    },
    get follow() {
      return follow;
    },
    /** The field instructor: the nearest unread sign within 20 m, and the sign just read (once). */
    nearSign(): { id: number; d: number } | null {
      const eye = valley.eye;
      let best: { id: number; d: number } | null = null;
      signs.forEach((sg, id) => {
        const d = Math.hypot(eye.x - sg.x, eye.z - sg.z);
        if (!sg.read && d < 20 && (!best || d < best.d)) best = { id, d };
      });
      return best;
    },
    takeRead(): { species: Animal['species']; dir: string } | null {
      const r = lastRead;
      lastRead = null;
      return r;
    },
    /** The clean-shot limit for the player's position now (m). */
    get range(): number {
      return Math.min(ethicalRange(body.stance, body.support), maxRange ?? Infinity);
    },
    /** How much of a silhouette the player shows (for the animals' sight). */
    get posture(): number {
      return { standing: 1, kneeling: 0.6, sitting: 0.5, prone: 0.25 }[body.stance];
    },
    get check() {
      return lastCheck;
    },
    events,
    setSteady(v: boolean): void {
      steady = v;
      if (v) {
        valley.viewOffset.yaw = valley.viewOffset.pitch = 0;
        recoil = { start: -10, kick: 0, settle: 1 };
      }
    },
    /** Debug and tests: aim at an animal's vitals and fire a clean break (optionally ignoring ground in the way). */
    fireAt(id: number, ignoreGround = false): { hit: string | null; zone: Zone | 'miss'; los: boolean } | null {
      const a = herd.animals[id];
      if (!a) return null;
      const b = bodyOf(a, terrain.heightAt(a.x, a.z));
      const p: Vec3 = { x: b.c.x + b.f.x * b.l * 0.35, y: b.c.y - b.h * 0.1, z: b.c.z + b.f.z * b.l * 0.35 };
      valley.aimAt(p.x, p.y, p.z);
      valley.viewOffset.yaw = valley.viewOffset.pitch = 0;
      recoil = { start: -10, kick: 0, settle: 1 };
      return fire({ error: { x: 0, y: 0 }, jerk: 0, motion: 0 }, ignoreGround);
    },
    inspect,
    /** Debug and tests: the clean-shot check on an animal from where the player stands now. */
    checkFor(id: number): Check | null {
      const a = herd.animals[id];
      return a ? cleanShotCheck({ eye: valley.eye, target: a, others: herd.animals, terrain, stance: body.stance, support: body.support, hour: herd.hour, maxRange, nightOrder: !!o.weather?.night }) : null;
    },
    replay: toggleReplay,
    /** Debug and tests: aim at a point and fire a clean break (cases: the safety lock still decides). */
    fireAtPoint(x: number, y: number, z: number): { hit: string | null; zone: Zone | 'miss'; los: boolean } {
      valley.aimAt(x, y, z);
      valley.viewOffset.yaw = valley.viewOffset.pitch = 0;
      recoil = { start: -10, kick: 0, settle: 1 };
      return fire({ error: { x: 0, y: 0 }, jerk: 0, motion: 0 });
    },
    /** Adds a line to the field log (cases and clues speak through it). */
    say(text: string): void {
      log.unshift(text);
      renderLog();
    },
    /** Cases: whether the next round is a tag round. */
    get tagRound() {
      return tagRound;
    },
    setTagRound(v: boolean): void {
      if (v !== tagRound) toggleTag();
    },
    /** Debug and tests: the dose for the next dart. */
    setDose(d: Dose): void {
      dose = d;
      rifleLine();
    },
    get dose() {
      return dose;
    },
    get replayOpen() {
      return replayOpen;
    },
    /** Groups spotted through the binoculars or the scope. */
    get spotted(): number[] {
      return [...spotted];
    },
    /** Animals watched in the scope and let go without a shot. */
    get passed(): number {
      return passedIds.size;
    },
    /** Observation mode's photographs this outing. */
    get photos(): PhotoShot[] {
      return photos;
    },
    /** How much a hide hides the player now (RW-31), for the field's detection step. */
    coverAt(eye: { x: number; z: number }, speed: number): { sight: number; scent: number } {
      return cover(hide, eye, speed, herd.hour);
    },
    get hide(): Hide | null {
      return hide;
    },
    dispose(): void {
      listeners.forEach((f) => f());
      valley.remove(hideView.group);
      hideView.dispose();
      $('t-fire').textContent = 'FIRE';
      for (const g of [signGroup, cone, trailGroup, siteMarker, birds]) valley.remove(g);
      sound.dispose();
      captions.dispose();
      $('valley').classList.remove('range', 'hunt', 'bino', 'dart');
      $('range-hud').hidden = true;
      $('hunt-check').textContent = '';
      $('hunt-follow').textContent = '';
      $('replay').hidden = true;
      $('replay-open').hidden = true;
      for (const id of ['t-act', 't-dog', 't-replay']) $(id).hidden = true;
      $('range-log').innerHTML = '';
      valley.viewOffset.yaw = valley.viewOffset.pitch = 0;
      (window as Window & { __ridgewatchHunt?: unknown }).__ridgewatchHunt = undefined;
    },
  };
  let steady = false;
  (window as Window & { __ridgewatchHunt?: unknown }).__ridgewatchHunt = api;
  return api;
}
