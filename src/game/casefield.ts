import { boreFrom, fireShot } from '../sim/ballistics';
import type { RifleSpec } from '../content/gear';
import { CaseRun, debrief, type CaseCtx, type CaseDef, type Debrief } from '../sim/cases';
import { cameraCapture, photograph, type EvidenceItem } from '../sim/evidence';
import { actAt, shootProp, signal, type ShotPart } from '../sim/interventions';
import { safetyLock, type Lock } from '../sim/safety';
import { PROP_SIZE, stepPeople, type Prop } from '../sim/scene';
import type { Terrain, Vec3 } from '../sim/terrain';
import { addExposure, stepWatchers, type WatchEvent } from '../sim/watchers';
import { CaseView } from '../render/caseprops';
import type { Valley } from '../render/valley';
import type { FieldApi } from './field';
import type { CaseHooks, runHunt } from './hunt';

/**
 * A Quiet Bench case in the field (plan parts 4.3–4.6): the case scene drawn in Pine Ridge, its people and
 * watchers stepping on the case clock (T speeds it up while you watch), photographs (P), actions at props (E),
 * tag rounds (U), the ranger signal (K), the safety lock on every shot, and the debrief.
 */
type Hunt = ReturnType<typeof runHunt>;
const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;

/** Where a case happens: a gentle, dry spot 280–450 m from the lookout, along its view. */
export function caseOrigin(terrain: Terrain, from: { x: number; z: number; yaw: number }, lake: number | null): { x: number; z: number } {
  // The view direction for a yaw (as Valley.aimDir): forward (−sin, −cos), and its right-hand side.
  const fx = -Math.sin(from.yaw);
  const fz = -Math.cos(from.yaw);
  const margin = 120;
  const ok = (x: number, z: number) => {
    // The valley spans −size/2 … +size/2 on both axes.
    if (Math.abs(x) > terrain.size / 2 - margin || Math.abs(z) > terrain.size / 2 - margin) return false;
    const h = terrain.heightAt(x, z);
    const slope = Math.hypot(terrain.heightAt(x + 4, z) - terrain.heightAt(x - 4, z), terrain.heightAt(x, z + 4) - terrain.heightAt(x, z - 4)) / 8;
    // Flat, and dry all round: the scene spreads about 60 m, so check its edges stand above the water too.
    if (slope >= 0.2) return false;
    if (lake === null) return true;
    for (const [dx, dz] of [[0, 0], [40, 0], [-40, 0], [0, 40], [0, -40]] as const) if (terrain.heightAt(x + dx, z + dz) < lake + 2) return false;
    return true;
  };
  for (let d = 300; d <= 700; d += 10) {
    for (const side of [0, 40, -40, 80, -80, 140, -140, 200, -200]) {
      const x = from.x + fx * d - fz * side;
      const z = from.z + fz * d + fx * side;
      if (ok(x, z)) return { x, z };
    }
  }
  // Nothing ahead: the nearest flat, dry spot anywhere in the valley to where the scene would have been.
  const want = { x: from.x + fx * 350, z: from.z + fz * 350 };
  let best: { x: number; z: number } | null = null;
  let bd = Infinity;
  const lim = terrain.size / 2 - margin;
  for (let x = -lim; x <= lim; x += 32)
    for (let z = -lim; z <= lim; z += 32) {
      const d = Math.hypot(x - want.x, z - want.z);
      if (d < bd && ok(x, z)) {
        bd = d;
        best = { x, z };
      }
    }
  return best ?? want;
}

/** Segment p→q against an axis-aligned box: the fraction along the segment where it enters, or null. */
function segBox(p: Vec3, q: Vec3, min: Vec3, max: Vec3): number | null {
  let t0 = 0;
  let t1 = 1;
  for (const k of ['x', 'y', 'z'] as const) {
    const d = q[k] - p[k];
    if (Math.abs(d) < 1e-9) {
      if (p[k] < min[k] || p[k] > max[k]) return null;
      continue;
    }
    let a = (min[k] - p[k]) / d;
    let b = (max[k] - p[k]) / d;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, b);
    if (t0 > t1) return null;
  }
  return t0;
}

export interface CaseOptions {
  def: CaseDef;
  origin: { x: number; z: number };
  harder: number;
  exposure: number;
  onEnd(d: Debrief, evidence: EvidenceItem[]): void;
  onMenu(): void;
}

export function runCase(valley: Valley, field: FieldApi, getHunt: () => Hunt | null, o: CaseOptions) {
  const terrain = valley.terrainModel;
  const setup = o.def.setup(o.origin, o.harder);
  const scene = setup.scene;
  const run = new CaseRun(o.def);
  const ctx: CaseCtx = { scene, evidence: [], done: [], seen: 0, exposure: 0, rangersHere: false };
  const view = new CaseView(terrain.heightAt);
  valley.add(view.group);
  // People are warm bodies: white in the thermal optic on night cases.
  valley.add(view.peopleGroup);
  valley.warm.push(view.peopleGroup);
  const restoreTrees = valley.treeField.clearNear(o.origin.x, o.origin.z, 90);
  const log = (text: string) => getHunt()?.say(text);
  // Shots and loud work near the scene reach the watchers.
  const noises: Array<{ x: number; z: number; loudness: number }> = [];
  const origNoise = field.noise;
  field.noise = (x, z, loudness) => {
    origNoise(x, z, loudness);
    noises.push({ x, z, loudness });
  };

  let speed = 1;
  let watchersOff = false;
  let ended = false;
  let result: Debrief | null = null;
  let acc = 0;
  let last = valley.eye;
  let clock = 0;
  const rangerPos: Array<{ x: number; z: number }> = [];

  const people = () => scene.people.filter((p) => !p.gone).map((p) => ({ x: p.x, y: 0, z: p.z })).concat(rangerPos.map((r) => ({ x: r.x, y: 0, z: r.z })));
  const propBox = (p: Prop) => {
    const s = PROP_SIZE[p.kind];
    const g = terrain.heightAt(p.x, p.z);
    const side = Math.abs(Math.sin(p.heading)) > 0.7;
    const w = side ? s.d : s.w;
    const d = side ? s.w : s.d;
    const y0 = p.kind === 'floodlight' ? g : g + s.y - s.h / 2;
    const y1 = p.kind === 'floodlight' ? g + s.y + s.h / 2 : g + s.y + s.h / 2;
    return { min: { x: p.x - w / 2, y: y0, z: p.z - d / 2 }, max: { x: p.x + w / 2, y: y1, z: p.z + d / 2 } };
  };
  const collide = (p: Vec3, q: Vec3): { f: number; id: string } | null => {
    let best: { f: number; id: string } | null = null;
    for (const pr of scene.props) {
      const b = propBox(pr);
      const f = segBox(p, q, b.min, b.max);
      if (f !== null && (!best || f < best.f)) best = { f, id: `prop:${pr.id}` };
    }
    return best;
  };
  const lock = (origin: Vec3, dir: Vec3, rifle: RifleSpec): Lock => {
    const wind = (p: Vec3, t: number) => valley.wind.at(p, valley.windTime + t);
    const toTarget = fireShot({ origin, dir, rifle, wind, collide, ground: terrain.heightAt, maxTime: 2.5 });
    const onward = fireShot({ origin, dir, rifle, wind, ground: terrain.heightAt, maxTime: 3 });
    const aim = toTarget.impact ?? (toTarget.path.at(-1) as Vec3);
    return safetyLock({ aim, path: onward.path, impact: onward.hit === 'ground' ? onward.impact : null, persons: people(), terrain });
  };
  void boreFrom;

  const nearProp = (): Prop | null => {
    const e = valley.eye;
    let best: Prop | null = null;
    let bd = 3.5;
    for (const p of scene.props) {
      const d = Math.hypot(p.x - e.x, p.z - e.z);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best;
  };
  const nextAction = (p: Prop): 'scale' | 'free' | 'camera' | 'close-gate' | null => {
    if (p.kind === 'gate') return p.closed ? null : 'close-gate';
    // Camera traps watch the places people come back to: snares, baits, plots, the census camera, crates.
    if (p.kind !== 'snare' && !['bait', 'plot', 'census-cam', 'crate'].includes(p.kind)) return p.scale ? null : 'scale';
    if (!p.scale && !p.disturbed) return 'scale';
    if (p.caught === 'alive' && !p.freed) return 'free';
    if (!p.camera && !p.disturbed) return 'camera';
    return null;
  };
  const LABEL = { scale: 'Scale card', free: 'Free it', camera: 'Camera trap', 'close-gate': 'Close gate' } as const;

  const hooks: CaseHooks = {
    lock,
    collide,
    onHit(id, impact, l) {
      const p = scene.props.find((x) => x.id === id);
      if (!p) return;
      const g = terrain.heightAt(p.x, p.z);
      const part: ShotPart = p.kind === 'truck' && impact.y < g + 0.95 ? 'tyre' : p.kind === 'floodlight' && impact.y > g + 2.8 ? 'lamp' : 'body';
      const hunt = getHunt();
      const r = shootProp(scene, p, part, l, hunt?.tagRound ? 'tag' : 'disable');
      if (r.ok) ctx.done.push(hunt?.tagRound ? 'tag' : `disable:${p.kind}`);
      if (r.noisy) noises.push({ x: p.x, z: p.z, loudness: 0.6 });
      if (hunt?.tagRound) hunt.setTagRound(false);
      log(r.text);
      update();
    },
    interact() {
      const p = nearProp();
      if (!p) return false;
      const a = nextAction(p);
      if (!a) return false;
      const r = actAt(scene, p, a);
      if (r.ok) ctx.done.push(a);
      log(r.text);
      if (a === 'free') noises.push({ x: p.x, z: p.z, loudness: 0.1 });
      update();
      return true;
    },
    contextLabel() {
      const p = nearProp();
      const a = p ? nextAction(p) : null;
      return a ? LABEL[a] : null;
    },
  };

  function photo(): void {
    const hunt = getHunt();
    if (!valley.scoped) {
      log('Raise the scope or the binoculars (B) to take a photograph.');
      return;
    }
    const binos = document.getElementById('valley')?.classList.contains('bino') ?? false;
    const items = photograph(scene, { eye: valley.eye, dir: valley.aimDir(), fovDeg: valley.scopeFovDeg, px: valley.lensPx(), source: binos ? 'binoculars' : 'scope' }, terrain.heightAt, ctx.evidence.length);
    void hunt;
    $('range-flash').classList.remove('on');
    void $('range-flash').offsetWidth;
    $('range-flash').classList.add('on');
    if (!items.length) {
      log('Photo: nothing of note in the frame.');
      return;
    }
    ctx.evidence.push(...items);
    const bestItem = items.reduce((a, b) => (b.quality > a.quality ? b : a));
    log(`Photo: ${bestItem.what} · evidence ${Math.round(bestItem.quality * 100)}%${bestItem.notes.length ? ` (${bestItem.notes[0]})` : ''}`);
    update();
  }

  function callRangers(): void {
    const r = signal(scene);
    if (r.ok) ctx.done.push('signal');
    log(r.text);
    update();
  }

  function setSpeed(v: number): void {
    speed = v;
    $('t-wait').classList.toggle('on', speed > 1);
    log(speed > 1 ? 'Watching: time runs six times faster (T again to stop).' : 'Time runs normally.');
  }

  function update(): void {
    ctx.rangersHere = scene.rangersAt !== null && scene.t >= scene.rangersAt;
    if (run.update(ctx)) render();
    if ((run.finished || run.failed) && !ended) end();
  }

  function render(): void {
    const cur = run.current;
    $('lesson').hidden = false;
    $('lesson-title').textContent = `Case · ${o.def.title}${run.failed ? ' · failed' : ''}`;
    $('lesson-step').textContent = run.failed ? run.failed : cur ? `${run.step + 1}/${o.def.objectives.length} · ${cur.text}` : 'Case complete';
    $('lesson-how').textContent = run.failed ? '' : cur?.how ?? '';
  }

  function end(): void {
    if (ended) return;
    ended = true;
    speed = 1;
    document.exitPointerLock?.();
    result = debrief(run, ctx, o.exposure);
    $('lesson').hidden = true;
    $('contract-bar').hidden = true;
    const panel = $('contract-result');
    panel.hidden = false;
    $('report-title').textContent = `${o.def.arc} · ${o.def.title}: ${result.outcome === 'closed' ? 'closed' : 'not closed'}`;
    $('report-intro').textContent = result.text;
    $('report-shots').innerHTML = ctx.evidence.length
      ? ctx.evidence
          .slice()
          .sort((a, b) => b.quality - a.quality)
          .slice(0, 8)
          .map((i) => `<li><span class="ev-q" style="--q:${i.quality}"></span> #${i.seq + 1} · ${i.what} · ${i.source} · ${Math.round(i.quality * 100)}%${i.notes.length ? ` <small>(${i.notes.join('; ')})</small>` : ''}</li>`)
          .join('')
      : '<li>No evidence was recorded.</li>';
    $('report-grade').textContent = `Evidence ${result.score}/100 · ${result.arrests} arrest${result.arrests === 1 ? '' : 's'} · Exposure ${o.exposure} → ${result.exposureAfter}`;
    $('report-grade').className = result.outcome === 'closed' ? 'ok' : 'bad';
    $('report-lines').innerHTML = result.lines.map((l) => `<li><span>${l.label}</span><b class="${l.quality >= 0.5 ? 'plus' : 'minus'}">${Math.round(l.quality * 100)}%</b></li>`).join('');
    $('report-submit').hidden = true;
    o.onEnd(result, ctx.evidence);
  }

  const onEndBtn = () => end();
  const onMenu = () => o.onMenu();
  const onKey = (e: KeyboardEvent) => {
    if (ended) return;
    if (e.code === 'KeyP') photo();
    else if (e.code === 'KeyK') callRangers();
    else if (e.code === 'KeyT') setSpeed(speed > 1 ? 1 : 6);
  };
  $('contract-end').addEventListener('click', onEndBtn);
  $('report-menu').addEventListener('click', onMenu);
  window.addEventListener('keydown', onKey);
  const tap = (id: string, fn: () => void) => {
    const h = () => fn();
    $(id).addEventListener('click', h);
    return () => $(id).removeEventListener('click', h);
  };
  const untap = [tap('t-photo', photo), tap('t-signal', callRangers), tap('t-wait', () => setSpeed(speed > 1 ? 1 : 6))];
  $('valley').classList.add('case');
  $('contract-bar').hidden = false;
  $('contract-title').textContent = `Case: ${o.def.title}`;
  $('contract-title').title = o.def.briefing;
  $('contract-end').textContent = 'End the case';
  render();
  update();

  /** People act on the case clock; camera traps catch anyone who comes to a watched prop; rangers walk in. */
  function stepScene(sdt: number): void {
    for (const a of stepPeople(scene, sdt)) {
      const p = a.prop ? scene.props.find((x) => x.id === a.prop) : null;
      const who = scene.people.find((x) => x.id === a.person);
      if (p && who && p.camera && !p.disturbed) {
        const item = cameraCapture(scene, who, p, ctx.evidence.length);
        if (item) {
          ctx.evidence.push(item);
          log(`Camera trap: ${item.what}.`);
        }
      }
    }
    if (scene.rangersAt !== null && scene.t >= scene.rangersAt - 30) {
      const k = Math.min(1, (scene.t - (scene.rangersAt - 30)) / 30);
      rangerPos.length = 0;
      for (let i = 0; i < 3; i++) rangerPos.push({ x: o.origin.x + (i - 1) * 6, z: o.origin.z - 160 * (1 - k) - 6 });
      view.showRangers(rangerPos);
      if (k >= 1) for (const p of scene.people) if (!p.gone) p.doing = 'detained';
    }
  }

  const api = {
    hooks,
    ctx,
    run,
    scene,
    get ended() {
      return ended;
    },
    get result() {
      return result;
    },
    photo,
    callRangers,
    setSpeed,
    /** Debug and tests: ground height; quiet the watchers (a test player teleports, which reads as sprinting). */
    ground: (x: number, z: number) => terrain.heightAt(x, z),
    setWatchersOff(v: boolean): void {
      watchersOff = v;
    },
    /** Debug and tests: let case time pass quickly (people, camera traps, rangers), as watching would. */
    advance(seconds: number): void {
      for (let t = 0; t < seconds && !ended; t += 0.5) stepScene(0.5);
      view.update(scene);
      update();
    },
    frame(dt: number): void {
      if (ended) return;
      clock += dt;
      const sdt = dt * speed;
      stepScene(sdt);
      // Watchers at 10 Hz on the same detection model as the animals.
      acc += sdt;
      if (acc >= 0.1 && watchersOff) acc = 0;
      if (acc >= 0.1) {
        const eye = valley.eye;
        const speedM = Math.hypot(eye.x - last.x, eye.z - last.z) / Math.max(dt, 1e-3) / Math.max(1, speed);
        last = eye;
        const watchers = setup.watchers;
        const events: WatchEvent[] = stepWatchers(watchers, acc, { eye, speed: speedM, posture: getHunt()?.posture ?? 1, glint: valley.glint, noises: noises.splice(0) }, terrain, valley.wind, valley.windTime);
        acc = 0;
        if (events.length) {
          const before = ctx.exposure;
          ctx.exposure = addExposure(o.exposure + ctx.exposure, events) - o.exposure;
          for (const e of events) {
            if (e.kind === 'seen') {
              ctx.seen++;
              log(`Seen: ${e.label} is sure someone is watching (${ctx.seen} of 2).`);
            } else if (e.kind === 'suspicious') log(`Careful: ${e.label} is suspicious.`);
            else if (before === ctx.exposure) continue;
          }
          if (events.some((e) => e.kind === 'heard-shot')) log('The shot was heard at the scene.');
        }
      }
      view.update(scene);
      const left = Math.max(0, setup.minutes * 60 - clock);
      $('contract-time').textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
      $('contract-order').textContent = `Exposure +${ctx.exposure}${ctx.seen ? ` · seen ${ctx.seen}/2` : ''}${speed > 1 ? ' · watching ×6' : ''}`;
      update();
      if (left <= 0) end();
    },
    end,
    dispose(): void {
      window.removeEventListener('keydown', onKey);
      $('contract-end').removeEventListener('click', onEndBtn);
      $('report-menu').removeEventListener('click', onMenu);
      $('contract-end').textContent = 'End the day';
      untap.forEach((f) => f());
      field.noise = origNoise;
      valley.remove(view.group);
      valley.remove(view.peopleGroup);
      view.dispose();
      restoreTrees();
      $('valley').classList.remove('case');
      $('lesson').hidden = true;
      $('contract-bar').hidden = true;
      $('contract-result').hidden = true;
      $('report-submit').hidden = false;
      (window as Window & { __ridgewatchCase?: unknown }).__ridgewatchCase = undefined;
    },
  };
  (window as Window & { __ridgewatchCase?: unknown }).__ridgewatchCase = api;
  return api;
}
