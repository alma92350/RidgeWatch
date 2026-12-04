import { OPTICS, RIFLES, withAmmo, type Ammo, type OpticSpec, type RifleSpec } from '../content/gear';
import { coldBoreAverage, recordColdBore, recordHit, rows as bookRows, type DataBook } from '../sim/databook';
import { mirage, mirageVisible, parallaxError } from '../sim/optics';
import { aimPoint } from '../sim/guided';
import { LESSONS, LessonRun, type ShotFact } from '../sim/lessons';
import { zones } from '../sim/wind';
import { actionFor, bindings, PAD, rateToLook, stick, type Action } from '../ui/controls';
import type { AssistTier } from '../core/save';
import { TargetField } from '../render/targets';
import type { Valley } from '../render/valley';
import { boreFrom, boreOrigin, fireShot, rangeCard, zeroAngle, type CardRow, type ShotResult } from '../sim/ballistics';
import { collideTargets, describeHit, faceOffset, LANE_HALF, makeRangeTerrain, makeTargets, type Target } from '../sim/range';
import type { Terrain, Vec3 } from '../sim/terrain';
import { makeWind, randomWind, type WindField } from '../sim/wind';
import { newTrigger, recoilFactor, recoilOffset, squeeze, type Break } from '../body/trigger';
import { FieldSound, haptic } from '../ui/sound';
import { baseSway, EYE, inPause, newBody, setPosition, STANCES, stepBody, SUPPORTS, type Body, type Comfort } from '../body/shooter';
import { Flags } from '../render/flags';

/**
 * The range (plan part 1.1): shoot from the firing point at paper and steel from 100 to 600 m. Each shot is
 * simulated at once (src/sim/ballistics.ts) and shown when the bullet arrives. The shot log says where it
 * went against the target you aimed at, in mrad, so every miss can be understood and corrected.
 */
/** A template: {action} and {KeyX} become the keys as printed on the player's keyboard (ui/controls.ts `hintText`). */
export const RANGE_HINT = 'Click to aim · right mouse or {scope}: scope · wheel: zoom · hold left mouse, release to fire · {breath}: hold breath · {stance}: stance · {support}: support · {shift}: shift body · arrows: dial · {card}: range card · {book}: data book · {focusOut}/{focusIn}: focus';

export interface RangeOptions {
  rifle: RifleSpec['id'];
  /** The load (plan part 5.10): lead-free drops a little differently, so its range card differs. */
  ammo?: Ammo;
  assist: AssistTier;
  sound?: boolean;
  /** 0-100 (plan part 7.3). */
  volume?: number;
  /** Sway scale and steady hold (plan part 7.4). */
  comfort?: Comfort;
  optic?: OpticSpec['id'];
  book?: DataBook;
  /** Called when the data book changes (to save it). */
  onBook?: (book: DataBook) => void;
  /** Saved key remaps (settings.keys). */
  keys?: Record<string, string>;
  /** Gyro fine aim while scoped (phones). */
  gyro?: boolean;
  /** An Academy lesson to run (part 1.7). */
  lesson?: string;
  onLessonDone?: (id: string) => void;
}

export interface ShotRecord {
  n: number;
  target: Target;
  result: ShotResult;
  /** Where the shot crossed the aimed target's distance, relative to its centre, in mrad (+ right, + up). */
  miss: { x: number; y: number } | null;
  words: string;
  cold: boolean;
  /** 0 clean … 1 full jerk. */
  jerk: number;
}

/** Range scene options for `new Valley(...)`: the levelled lane, prone at the firing point, looking downrange. */
export function rangeScene(windSeed: number, calm = false, crosswind = false): { terrain: Terrain; wind: WindField; start: { x: number; z: number; eye: number; yaw: number; pitch: number }; keepOut: (x: number, z: number) => boolean } {
  const terrain = makeRangeTerrain();
  return {
    terrain,
    // A new day's wind for each visit: speed, direction and gustiness from the seed, a morning hour.
    wind: makeWind(windSeed, terrain, calm ? { speed: 0, toward: 0, gustiness: 0, hour: 14 } : crosswind ? { speed: 4, toward: Math.PI / 2, gustiness: 0.15, hour: 14 } : randomWind(windSeed, 9.5)),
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

/** How far the aim was held off the target's centre (mrad, + up, + right). */
export function holdOn(t: Target, eye: Vec3, aim: Vec3): { up: number; right: number } {
  const d = { x: t.centre.x - eye.x, y: t.centre.y - eye.y, z: t.centre.z - eye.z };
  const flat = Math.hypot(d.x, d.z);
  const aimFlat = Math.hypot(aim.x, aim.z);
  const up = (Math.atan2(aim.y, aimFlat) - Math.atan2(d.y, flat)) * 1000;
  const yawT = Math.atan2(-d.x, -d.z);
  const yawA = Math.atan2(-aim.x, -aim.z);
  const right = -(((yawA - yawT + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * 1000;
  return { up, right };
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
  /** The trigger: pressed (takes up the slack) and released (breaks the shot). */
  trigger(down: boolean): void;
  fire(): void;
  frame(dt: number): void;
  dispose(): void;
}

export function runRange(valley: Valley, o: RangeOptions): RangeApi {
  const rifle = withAmmo(RIFLES[o.rifle], o.ammo ?? 'standard');
  const optic = OPTICS[o.optic ?? 'lark'];
  valley.setOptic(optic);
  let book: DataBook = o.book ?? {};
  const keys = bindings(o.keys);
  // Academy (part 1.7): the lesson's setup and its step engine.
  const lesson = o.lesson ? LESSONS.find((l) => l.id === o.lesson) : undefined;
  const run = lesson ? new LessonRun(lesson) : null;
  const facts: ShotFact[] = [];
  let cardOpened = false;
  const zeroError = lesson?.setup.zeroError ?? { x: 0, y: 0 };
  let focus = 300;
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
  const pending: Array<{ at: number; rec: ShotRecord; fact: ShotFact }> = [];
  let cold = o.assist === 'purist'; // PRD: the cold-bore offset is part of the purist tier
  let clock = 0;
  const listeners: Array<() => void> = [];
  const on = (el: EventTarget, type: string, fn: (e: Event) => void) => {
    el.addEventListener(type, fn);
    listeners.push(() => el.removeEventListener(type, fn));
  };

  $('valley').classList.add('range');
  $('range-hud').hidden = false;
  $('range-rifle').textContent = `${rifle.name} · ${optic.name} scope · zeroed at 100 m`;
  renderCard();
  renderDial();
  renderLog();

  function fire(br: Break = { error: { x: 0, y: 0 }, jerk: 0, motion: 0 }): void {
    const eye = valley.eye;
    const aim = valley.aimDir();
    const target = aimedTarget(targets, eye, aim);
    let up = zero + dial.elev + br.error.y + zeroError.y;
    let right = dial.wind + br.error.x + zeroError.x;
    const wasCold = cold;
    if (cold) {
      up += rifle.coldBore.y;
      right += rifle.coldBore.x;
      cold = false;
    }
    const hold = holdOn(target, eye, aim);
    const t0 = valley.windTime;
    const result = fireShot({ origin: boreOrigin(eye, aim, rifle), dir: boreFrom(aim, up, right), rifle, wind: (p, t) => wind.at(p, t0 + t), collide, ground: terrain.heightAt, maxTime: 2.5 });
    const hitTarget = result.hit && result.hit !== 'ground' ? targets.find((t) => t.id === result.hit) : undefined;
    let words: string;
    if (hitTarget && result.impact) words = `${hitTarget.label}: ${describeHit(hitTarget, faceOffset(hitTarget, result.impact))}`;
    else words = `miss at ${target.range} m`;
    const rec: ShotRecord = { n: shots.length + pending.length + 1, target: hitTarget ?? target, result, miss: missAt(result.path, hitTarget ?? target, eye), words, cold: wasCold, jerk: br.jerk };
    // The data book: what hit (dial + hold on the reticle), in what wind; cold-bore misses.
    if (hitTarget && hitTarget.kind !== 'paper') {
      const v = wind.at({ x: eye.x, y: eye.y + 0.6, z: eye.z }, t0);
      const len = Math.hypot(aim.x, aim.z) || 1;
      book = recordHit(book, rifle.id, hitTarget.range, dial.elev + hold.up, dial.wind + hold.right, (v.x * -aim.z + v.z * aim.x) / len, new Date());
      o.onBook?.(book);
      renderBook();
    }
    if (wasCold && rec.miss) {
      book = recordColdBore(book, rifle.id, rec.miss);
      o.onBook?.(book);
      renderBook();
    }
    // Recoil, sound and a buzz at the break.
    const f = recoilFactor(body.stance, body.support);
    recoil = { start: clock, kick: rifle.recoil.kick * f.kick, settle: rifle.recoil.settle * f.settle };
    sound.shot();
    const dist = result.impact ? Math.hypot(result.impact.x - eye.x, result.impact.z - eye.z) : target.range;
    const kind = result.hit === 'ground' ? 'ground' : hitTarget?.kind === 'paper' ? 'paper' : hitTarget ? 'steel' : null;
    if (kind && result.impact) sound.impact(kind, result.time + dist / 343, dist);
    haptic(35);
    pending.push({ at: clock + result.time, rec, fact: { target: (hitTarget ?? target).id, range: (hitTarget ?? target).range, hit: !!hitTarget, miss: rec.miss, jerk: br.jerk, inPause: inPause(body.breath) && !body.holding, stance: body.stance, support: body.support, dial: { ...dial }, hold } });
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

  // Trigger, recoil and sound (part 1.4).
  const trig = newTrigger();
  let triggerDown = false;
  let recoil = { start: -10, kick: 0, settle: 1 };
  const sound = new FieldSound(o.sound !== false, o.volume);
  const wakeSound = () => sound.wake();
  window.addEventListener('pointerdown', wakeSound);
  window.addEventListener('keydown', wakeSound);

  // The shooter's body (part 1.3): prone on a bipod to start; its sway moves the scope.
  let body: Body = setPosition(newBody(Math.round(valley.windTime * 1000) + 7, 'prone', 'bipod'), 'prone', 'bipod');
  valley.setEyeHeight(EYE[body.stance]);
  const held = { breath: false, shift: false };
  /** Debug and tests: no sway and no recoil (repeatable hits). */
  let steady = false;
  function position(stance = body.stance, support = body.support): void {
    body = setPosition(body, stance, support);
    valley.setEyeHeight(EYE[body.stance]);
    renderBody(0, false);
  }
  function cycleStance(): void {
    const next = STANCES[(STANCES.indexOf(body.stance) + 1) % STANCES.length] ?? 'prone';
    position(next, SUPPORTS[next][SUPPORTS[next].length - 1] ?? 'none');
  }
  function cycleSupport(): void {
    const list = SUPPORTS[body.stance];
    position(body.stance, list[(list.indexOf(body.support) + 1) % list.length] ?? 'none');
  }
  const SUPPORT_WORDS: Record<string, string> = { none: 'no support', sticks: 'on sticks', tree: 'against a tree', pack: 'on a pack', bipod: 'on a bipod', 'bipod-loaded': 'on a loaded bipod' };
  let bodyAt = -1;
  function renderBody(tunnel: number, pause: boolean): void {
    $('tunnel').style.opacity = String(tunnel);
    if (valley.windTime - bodyAt < 0.1) return;
    bodyAt = valley.windTime;
    $('range-body').textContent = `${body.stance[0]?.toUpperCase()}${body.stance.slice(1)}, ${SUPPORT_WORDS[body.support]} · pulse ${Math.round(body.pulse)}${body.holding ? ' · holding breath ' + body.holdTime.toFixed(1) + ' s' : ''}`;
    const bar = $('range-breath');
    bar.hidden = o.assist === 'purist';
    bar.style.setProperty('--phase', String(body.breath));
    bar.classList.toggle('pause', pause);
  }

  // Optics (part 1.5): focus, parallax and mirage.
  let mirageX = 0;
  function optics(sway: { x: number; y: number }, dt: number): void {
    const eye = valley.eye;
    const aim = valley.aimDir();
    const t = aimedTarget(targets, eye, aim);
    if (o.assist === 'guided') focus = t.range; // auto-focus on Guided
    // The eye moves in the eye box with the body's wobble: a share of the sway, relative to the position's base.
    const base = Math.max(0.2, baseSway(body.stance, body.support));
    const eyeBox = steady ? { x: 0, y: 0 } : { x: Math.max(-1.5, Math.min(1.5, sway.x / base)), y: Math.max(-1.5, Math.min(1.5, sway.y / base)) };
    const p = valley.scoped ? parallaxError(focus, t.range, eyeBox) : { x: 0, y: 0 };
    valley.setReticleShift(p.x, p.y);
    const m = $('mirage');
    const show = valley.scoped && mirageVisible(focus, t.range);
    m.style.opacity = show ? '0.55' : '0';
    if (show) {
      const v = wind.at({ x: t.centre.x, y: t.centre.y, z: t.centre.z }, valley.windTime);
      const len = Math.hypot(aim.x, aim.z) || 1;
      const cross = (v.x * -aim.z + v.z * aim.x) / len;
      const mg = mirage(cross);
      mirageX += mg.speed * dt * 30;
      const d = valley.lensPx();
      m.style.width = m.style.height = `${d}px`;
      m.style.backgroundPosition = `${mirageX}px 0`;
      m.style.setProperty('--lean', `${mg.lean}deg`);
      m.classList.toggle('boil', mg.boil);
    }
    $('range-focus').textContent = `Focus ${o.assist === 'guided' ? 'auto' : focus + ' m'}`;
  }

  // Gamepad (part 1.6): right stick looks, LT scopes, RT is the trigger (in the frame), bumpers breath and body.
  const padWas: boolean[] = [];
  let padBreath = false;
  function gamepad(p: Gamepad | null, dt: number): void {
    if (!p) return;
    const pressed = (i: number) => !!p.buttons[i]?.pressed;
    const edge = (i: number) => {
      const now = pressed(i);
      const was = padWas[i] ?? false;
      padWas[i] = now;
      return now && !was;
    };
    const rate = 1.8 * (valley.scoped ? valley.scopeFovDeg / 60 : 1);
    const lx = stick(p.axes[2] ?? 0);
    const ly = stick(p.axes[3] ?? 0);
    if (lx || ly) valley.turn(lx * rate * dt, -ly * rate * dt);
    const lt = (p.buttons[PAD.LT]?.value ?? 0) > 0.5;
    if (lt !== (padWas[PAD.LT] ?? false)) valley.setScope(lt);
    padWas[PAD.LT] = lt;
    padBreath = pressed(PAD.LB);
    if (edge(PAD.RB)) act('shift');
    if (edge(PAD.A)) act('stance');
    if (edge(PAD.B)) act('support');
    if (edge(PAD.X)) act('card');
    if (edge(PAD.Y)) act('book');
    if (edge(PAD.UP)) act('dialUp');
    if (edge(PAD.DOWN)) act('dialDown');
    if (edge(PAD.LEFT)) act('dialLeft');
    if (edge(PAD.RIGHT)) act('dialRight');
    if (edge(PAD.R3)) valley.zoom(2);
    if (edge(PAD.L3)) valley.zoom(-2);
  }

  // Gyro fine aim while scoped (phones, opt-in): turning the phone turns the view 1:1.
  let gyroLook = { x: 0, y: 0 };
  let gyroAt = 0;
  const onMotion = (e: Event) => {
    const m = e as DeviceMotionEvent;
    const now = performance.now();
    const dt = gyroAt ? Math.min(0.1, (now - gyroAt) / 1000) : 0;
    gyroAt = now;
    if (!m.rotationRate || !valley.scoped) return;
    const angle = (screen.orientation?.angle ?? (window as Window & { orientation?: number }).orientation ?? 0) as number;
    const d = rateToLook(m.rotationRate, angle, dt);
    gyroLook = { x: gyroLook.x + d.x, y: gyroLook.y + d.y };
  };
  if (o.gyro) window.addEventListener('devicemotion', onMotion);
  function gyroAim(): void {
    if (gyroLook.x || gyroLook.y) valley.turn(gyroLook.x, gyroLook.y);
    gyroLook = { x: 0, y: 0 };
  }

  // Guided (RW-44): a dot where the bullet will land, and the crosswind in three zones. Information only.
  let zonesAt = -1;
  let lastCross = 0;
  function guided(): void {
    if (o.assist !== 'guided' || !valley.scoped) {
      valley.setAimPoint(null);
      if (o.assist !== 'guided') $('range-zones').textContent = '';
      return;
    }
    const eye = valley.eye;
    const t = aimedTarget(targets, eye, valley.aimDir());
    if (valley.windTime - zonesAt > 0.25) {
      zonesAt = valley.windTime;
      const z = zones(wind, eye, t.centre, valley.windTime);
      lastCross = z.weighted;
      const arrow = (v: number) => `${v >= 0 ? '→' : '←'} ${Math.abs(v).toFixed(1)}`;
      $('range-zones').textContent = `Wind near ${arrow(z.near)} · mid ${arrow(z.mid)} · far ${arrow(z.far)} m/s`;
    }
    valley.setAimPoint(aimPoint(card, t.range, lastCross, dial));
  }

  function renderLesson(): void {
    const box = $('lesson');
    box.hidden = !run;
    if (!run || !lesson) return;
    const step = run.current;
    $('lesson-title').textContent = lesson.title;
    $('lesson-step').textContent = step ? `${run.step + 1}/${lesson.steps.length} · ${step.text}` : 'Lesson complete ✓';
    $('lesson-how').textContent = step ? step.how : 'Well done. Back to the menu for the next lesson, or keep shooting.';
  }
  let lessonDone = false;
  function lessonStep(): void {
    if (!run || run.finished) return;
    if (run.update({ shots: facts, stance: body.stance, support: body.support, dial, cardOpened })) {
      renderLesson();
      if (run.finished && !lessonDone) {
        lessonDone = true;
        o.onLessonDone?.(lesson?.id ?? '');
      }
    }
  }
  if (lesson?.setup.stance) position(lesson.setup.stance, lesson.setup.support ?? 'none');
  renderLesson();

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
        const jerk = s.jerk > 0.3 ? ' · jerked the trigger' : '';
        return `<li>#${s.n} ${s.words}${o.assist === 'purist' ? '' : m}${jerk}${s.cold ? ' · cold bore' : ''} · ${(s.result.time * 1000).toFixed(0)} ms</li>`;
      })
      .join('');
  }

  function renderBook(): void {
    const list = bookRows(book, rifle.id);
    const cb = coldBoreAverage(book, rifle.id);
    const cardAt = (r: number) => card.find((c) => c.range === r)?.elevation;
    $('range-book').innerHTML =
      `<caption>Data book · ${rifle.name}${cb ? ` · cold bore ${fmt(cb.y)} up, ${fmt(cb.x)} right` : ''}</caption>` +
      (list.length
        ? `<tr><th>Range</th>${o.assist === 'purist' ? '' : '<th>Card</th>'}<th>You</th><th>Wind hold</th><th>Hits</th></tr>` +
          list.map((r) => `<tr><td>${r.range} m</td>${o.assist === 'purist' ? '' : `<td>${cardAt(r.range)?.toFixed(1) ?? '–'}</td>`}<td>${r.elev.toFixed(1)}</td><td>${fmt(r.wind)} @ ${Math.abs(r.windSpeed).toFixed(1)} m/s</td><td>${r.hits}</td></tr>`).join('')
        : '<tr><td>Hit steel to write your first line.</td></tr>');
  }

  function renderCard(): void {
    $('range-card').innerHTML =
      `<tr><th>Range</th><th>Up</th><th>Wind 1 m/s</th><th>Flight</th></tr>` +
      card.map((c) => `<tr><td>${c.range} m</td><td>${c.elevation.toFixed(1)}</td><td>${c.windPerMs.toFixed(2)}</td><td>${c.time.toFixed(2)} s</td></tr>`).join('');
    $('range-card-wrap').hidden = o.assist === 'purist' || !$('range-card-wrap').classList.contains('open');
  }

  // Actions from remappable keys (part 1.6), the gamepad and touch all go through `act`.
  function act(a: Action): void {
    const step = 0.1;
    const round = (v: number) => Math.round(v * 10) / 10;
    if (a === 'dialUp') dial.elev = round(dial.elev + step);
    else if (a === 'dialDown') dial.elev = round(dial.elev - step);
    else if (a === 'dialRight') dial.wind = round(dial.wind + step);
    else if (a === 'dialLeft') dial.wind = round(dial.wind - step);
    else if (a === 'dialZero') dial.elev = dial.wind = 0;
    else if (a === 'stance') cycleStance();
    else if (a === 'support') cycleSupport();
    else if (a === 'shift') held.shift = true;
    else if (a === 'focusOut') focus = Math.min(1000, focus + 25);
    else if (a === 'focusIn') focus = Math.max(25, focus - 25);
    else if (a === 'book') {
      $('range-book-wrap').hidden = !$('range-book-wrap').hidden;
      renderBook();
    } else if (a === 'card') {
      $('range-card-wrap').classList.toggle('open');
      cardOpened = true;
      renderCard();
    } else if (a === 'clear') field.clearHoles();
    renderDial();
  }
  on(window, 'keydown', (e) => {
    const a = actionFor((e as KeyboardEvent).code, keys);
    if (!a || a === 'scope') return;
    e.preventDefault();
    if (a === 'breath') held.breath = true;
    else if (!(e as KeyboardEvent).repeat || a.startsWith('dial') || a.startsWith('focus')) act(a);
  });
  on(window, 'keyup', (e) => {
    if (actionFor((e as KeyboardEvent).code, keys) === 'breath') held.breath = false;
  });
  on($('t-breath'), 'pointerdown', (e) => {
    e.preventDefault();
    held.breath = true;
  });
  for (const t of ['pointerup', 'pointerleave', 'pointercancel']) on($('t-breath'), t, () => (held.breath = false));
  on($('t-pos'), 'click', () => cycleStance());
  on($('t-foc-in'), 'click', () => (focus = Math.max(25, focus - 25)));
  on($('t-foc-out'), 'click', () => (focus = Math.min(1000, focus + 25)));
  on($('t-book'), 'click', () => {
    $('range-book-wrap').hidden = !$('range-book-wrap').hidden;
    renderBook();
  });
  on($('t-sup'), 'click', () => cycleSupport());
  for (const [id, de, dw] of [['d-up', 0.1, 0], ['d-down', -0.1, 0], ['d-left', 0, -0.1], ['d-right', 0, 0.1]] as const) {
    on($(id), 'click', () => {
      dial.elev = Math.round((dial.elev + de) * 10) / 10;
      dial.wind = Math.round((dial.wind + dw) * 10) / 10;
      renderDial();
    });
  }

  const api = {
    trigger(down: boolean): void {
      if (down) {
        triggerDown = true;
        trig.down = true;
        return;
      }
      triggerDown = false;
      // Release: break now, even if no frame passed since the press (a stab: the slack was never taken).
      if (trig.down) {
        const br = squeeze(trig, 0, { down: false, aimMotion: 0 });
        if (br) fire(br);
      }
    },
    fire,
    frame(dt: number): void {
      clock += dt;
      for (let i = pending.length - 1; i >= 0; i--) {
        const p = pending[i] as { at: number; rec: ShotRecord; fact: ShotFact };
        if (clock >= p.at) {
          pending.splice(i, 1);
          arrive(p.rec);
          facts.push(p.fact);
        }
      }
      const look = valley.takeLookDelta();
      const out = stepBody(body, dt, { holdBreath: held.breath || padBreath, aimMove: look, shiftBody: held.shift, comfort: o.comfort });
      held.shift = false;
      // The trigger: a gamepad's right trigger is analogue; otherwise press-and-release.
      const pad = navigator.getGamepads?.()[0];
      const rt = pad?.buttons[7]?.value;
      // Held slack accumulates here; a mouse or touch release breaks the shot at once (api.trigger).
      const br = squeeze(trig, dt, { down: triggerDown, analog: rt !== undefined && rt > 0.02 ? rt : undefined, aimMotion: Math.hypot(look.x, look.y) });
      if (br) fire(br);
      const rc = recoilOffset(clock - recoil.start, recoil.kick, recoil.settle);
      valley.viewOffset.yaw = steady ? 0 : -out.sway.x / 1000 - rc.right / 1000;
      valley.viewOffset.pitch = steady ? 0 : out.sway.y / 1000 + rc.up / 1000;
      renderBody(out.tunnel, out.pause);
      optics(out.sway, dt);
      gamepad(pad ?? null, dt);
      gyroAim();
      guided();
      lessonStep();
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
    get body() {
      return body;
    },
    get book() {
      return book;
    },
    get lessonStep() {
      return run ? run.step : -1;
    },
    get lessonFinished() {
      return run?.finished ?? false;
    },
    setFocus(m: number): void {
      focus = m;
    },
    position,
    setSteady(v: boolean): void {
      steady = v;
    },
    dispose(): void {
      listeners.forEach((f) => f());
      valley.remove(field.group);
      valley.remove(flags.group);
      sound.dispose();
      window.removeEventListener('devicemotion', onMotion);
      valley.setAimPoint(null);
      window.removeEventListener('pointerdown', wakeSound);
      window.removeEventListener('keydown', wakeSound);
      $('valley').classList.remove('range');
      $('range-hud').hidden = true;
      $('lesson').hidden = true;
      (window as Window & { __ridgewatchRange?: unknown }).__ridgewatchRange = undefined;
      $('tunnel').style.opacity = '0';
      valley.viewOffset.yaw = valley.viewOffset.pitch = 0;
    },
  };
  (window as Window & { __ridgewatchRange?: unknown }).__ridgewatchRange = api;
  return api;
}
