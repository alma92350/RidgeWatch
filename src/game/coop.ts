/**
 * Co-op in the field (plan parts 6.1–6.2; RW-17, RW-42). The host shoots and runs the valley; the guest
 * spots: a stronger scope, a rangefinder, the wind read along the shooter's line, a mark that shows as a faint
 * caret in the shooter's scope when it is inside the lens, and a call wheel (keys 1–9 for the spotter, 1–3 for
 * the shooter). Every call is shown as a subtitle on both screens.
 */
import { RIFLES, withAmmo } from '../content/gear';
import type { PeerLink } from '../net/peer';
import { applySnap, snapOf, thinPath, type Pose, type ShotMsg, type StartInfo } from '../net/protocol';
import { PartnerView } from '../render/partner';
import type { Valley } from '../render/valley';
import type { Animal } from '../sim/animal';
import { zeroAngle } from '../sim/ballistics';
import { CALL_LABEL, dialCall, firingSolution, holdCall, missCall, offsetMrad, rangeWords, SHOOTER_CALLS, SPOTTER_CALLS, type CallKind, type Solution } from '../sim/calls';
import { bodyOf } from '../sim/hunt';
import { raycastTerrain, type Vec3 } from '../sim/terrain';
import type { Weather } from '../sim/weather';
import type { FieldApi } from './field';

const $ = (id: string) => document.getElementById(id) as HTMLElement;

export interface Coop {
  frame(dt: number): void;
  /** The trigger or a click: the spotter marks what is in the middle of the view. */
  primary(down: boolean): void;
  /** Host: a round was fired (from the hunt's `onFire`). */
  fired(s: { from: Vec3; impact: Vec3 | null; hit: string | null; path: Vec3[] }): void;
  /** What the co-op HUD shows, for the tests. */
  state(): { role: 'shooter' | 'spotter'; calls: string[]; pin: Vec3 | null; read: string; partner: Pose | null; shots: number };
  dispose(): void;
}

const COMPASS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
const compass = (dx: number, dz: number) => COMPASS[Math.round(((Math.atan2(dz, dx) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8];

function animalWords(a: Animal): string {
  const sex = a.sex === 'f' ? 'female' : 'male';
  return `${a.age === 'young' ? 'young' : a.age === 'yearling' ? `yearling ${sex}` : `adult ${sex}`} ${a.species}`;
}

function shared(valley: Valley, link: PeerLink, role: 'shooter' | 'spotter') {
  const partner = new PartnerView();
  valley.add(partner.group);
  valley.warm.push(partner.group);
  const calls: string[] = [];
  let clock = 0;
  let partnerPose: Pose | null = null;
  const log = $('coop-log');
  const say = (who: string, text: string) => {
    calls.unshift(`${who}: ${text}`);
    const li = document.createElement('li');
    li.innerHTML = `<b></b> `;
    (li.firstChild as HTMLElement).textContent = who;
    li.append(text);
    log.prepend(li);
    while (log.children.length > 6) log.lastElementChild?.remove();
  };
  const pose = (): Pose => {
    const e = valley.eye;
    return { x: Math.round(e.x * 100) / 100, y: Math.round(e.y * 100) / 100, z: Math.round(e.z * 100) / 100, yaw: Math.round(valley.yawAngle * 1000) / 1000, pitch: Math.round(valley.pitchAngle * 1000) / 1000, scoped: valley.scoped };
  };
  const wheel = $('coop-wheel');
  const list = role === 'spotter' ? SPOTTER_CALLS : SHOOTER_CALLS;
  wheel.innerHTML = list.map((k, i) => `<button data-call="${k}"><kbd>${i + 1}</kbd>${CALL_LABEL[k]}</button>`).join('');
  $('coop-ui').hidden = false;
  log.innerHTML = '';
  $('coop-read').textContent = '';
  return {
    partner,
    calls,
    say,
    pose,
    list,
    get clock() {
      return clock;
    },
    tick(dt: number) {
      clock += dt;
      partner.update(dt, valley.terrainModel.heightAt, clock);
    },
    setPartner(p: Pose) {
      partnerPose = p;
      partner.setPose(p);
    },
    get partnerPose() {
      return partnerPose;
    },
    bind(onCall: (k: CallKind) => void) {
      const onKey = (e: KeyboardEvent) => {
        const m = /^Digit([1-9])$/.exec(e.code) ?? /^Numpad([1-9])$/.exec(e.code);
        const k = m ? list[Number(m[1]) - 1] : undefined;
        if (!k) return;
        e.preventDefault();
        onCall(k);
      };
      const onClick = (e: Event) => {
        const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-call]');
        if (b) onCall(b.dataset.call as CallKind);
      };
      window.addEventListener('keydown', onKey);
      wheel.addEventListener('click', onClick);
      return () => {
        window.removeEventListener('keydown', onKey);
        wheel.removeEventListener('click', onClick);
      };
    },
    dispose() {
      valley.remove(partner.group);
      partner.dispose();
      valley.setPin(null);
      $('coop-ui').hidden = true;
      wheel.innerHTML = '';
      link.onMessage = () => {};
      link.onState = () => {};
    },
  };
}

/** The host: the shooter. Sends the valley as it stands ten times a second; shows the spotter's calls and mark. */
export function runCoopShooter(valley: Valley, field: FieldApi, link: PeerLink, say: (t: string) => void): Coop {
  const s = shared(valley, link, 'shooter');
  let acc = 0;
  let pin: Vec3 | null = null;
  let shots = 0;
  link.onMessage = (m) => {
    if (m.t === 'pose') s.setPartner(m.p);
    else if (m.t === 'call') s.say('Spotter', m.c.text);
    else if (m.t === 'pin') {
      pin = m.p;
      valley.setPin(pin);
    }
  };
  link.onState = (st) => {
    if (st === 'closed') say('Your spotter has left the outing. You carry on alone.');
  };
  const unbind = s.bind((k) => {
    const text = k === 'tally' ? 'Tally.' : k === 'no-tally' ? 'No tally.' : 'Ready.';
    s.say('You', text);
    link.send({ t: 'call', c: { k, text } });
  });
  return {
    frame(dt) {
      s.tick(dt);
      acc += dt;
      if (acc >= 0.1) {
        acc = 0;
        link.send({ t: 'snap', s: snapOf(s.clock, valley.windTime, field.herd, field.wild, s.pose()) });
      }
      const p = s.partnerPose;
      $('coop-read').textContent = p ? `Spotter ${Math.round(Math.hypot(p.x - valley.eye.x, p.z - valley.eye.z))} m ${compass(p.x - valley.eye.x, p.z - valley.eye.z)}${pin ? ' · mark set: look for the caret in your scope' : ''}` : 'Waiting for the spotter…';
    },
    primary() {},
    fired(f) {
      shots++;
      const hit: ShotMsg['hit'] = !f.hit ? 'none' : f.hit === 'ground' ? 'ground' : /^\d+$/.test(f.hit) ? 'animal' : 'other';
      link.send({ t: 'shot', from: f.from, impact: f.impact, hit, path: thinPath(f.path) });
    },
    state: () => ({ role: 'shooter', calls: [...s.calls], pin, read: $('coop-read').textContent ?? '', partner: s.partnerPose, shots }),
    dispose() {
      unbind();
      s.dispose();
    },
  };
}

/**
 * The guest: the spotter. Draws the host's animals from the snapshots (eased between them), ranges what is in
 * the middle of the spotting scope, reads the wind along the shooter's line, and works out the call.
 */
export function runCoopSpotter(valley: Valley, field: FieldApi, link: PeerLink, start: StartInfo, weather: Weather, onLost: () => void): Coop {
  const s = shared(valley, link, 'spotter');
  const base = withAmmo(RIFLES[start.rifle], start.ammo);
  const rifle = { ...base, muzzleVelocity: base.muzzleVelocity * weather.mvFactor };
  const zero = zeroAngle(base, 100);
  const herd = field.herd;
  // Snapshots land in a shadow copy; the drawn animals ease toward it every frame.
  const shadow = { ...herd, animals: herd.animals.map((a) => ({ ...a })) };
  const shadowWild = { ...field.wild, list: field.wild.list.map((w) => ({ ...w })) };
  let shooter: Pose | null = null;
  let pin: Vec3 | null = null;
  let pinned: Animal | null = null;
  let ranged: { p: Vec3; animal: Animal | null } | null = null;
  let sol: Solution | null = null;
  let lastShot: ShotMsg | null = null;
  let shots = 0;
  let poseAcc = 0;
  let readAcc = 1;
  let gotSnap = false;
  link.onMessage = (m) => {
    if (m.t === 'snap') {
      applySnap(m.s, shadow, shadowWild);
      if (!gotSnap) applySnap(m.s, herd, field.wild);
      gotSnap = true;
      valley.syncWindTime(m.s.wt);
      shooter = m.s.me;
      s.setPartner(m.s.me);
    } else if (m.t === 'call') s.say('Shooter', m.c.text);
    else if (m.t === 'shot') {
      shots++;
      lastShot = m;
      s.partner.showShot(m.path, m.impact, s.clock);
    }
  };
  link.onState = (st) => {
    if (st === 'closed') onLost();
  };
  valley.setScope(false, 15);
  const eyeOf = (p: Pose): Vec3 => ({ x: p.x, y: p.y, z: p.z });
  const windAt = (p: Vec3, t: number) => valley.wind.at(p, valley.windTime + t);

  /** What is in the middle of the view: an animal within 5 mrad of the line, or the ground. */
  function range(): { p: Vec3; animal: Animal | null } | null {
    const eye = valley.eye;
    const dir = valley.aimDir();
    let best: { a: Animal; off: number; c: Vec3 } | null = null;
    for (const a of herd.animals) {
      const c = bodyOf(a, valley.terrainModel.heightAt(a.x, a.z)).c;
      const o = offsetMrad(eye, dir, c);
      const off = Math.hypot(o.x, o.y);
      const along = (c.x - eye.x) * dir.x + (c.y - eye.y) * dir.y + (c.z - eye.z) * dir.z;
      if (along > 0 && off < 5 && (!best || off < best.off)) best = { a, off, c };
    }
    if (best) return { p: best.c, animal: best.a };
    const g = raycastTerrain(valley.terrainModel, eye, dir, 2500, 2);
    return g ? { p: g, animal: null } : null;
  }

  function read(): void {
    ranged = range();
    const target = pin ?? ranged?.p ?? null;
    sol = shooter && target ? firingSolution(rifle, zero, eyeOf(shooter), target, windAt) : null;
    const lines: string[] = [];
    if (ranged) {
      const d = Math.hypot(ranged.p.x - valley.eye.x, ranged.p.y - valley.eye.y, ranged.p.z - valley.eye.z);
      lines.push(`Rangefinder: ${ranged.animal ? animalWords(ranged.animal) : 'ground'} at ${Math.round(d)} m`);
    } else lines.push('Rangefinder: no return');
    if (shooter && target) {
      const mid = { x: (shooter.x + target.x) / 2, y: (shooter.y + target.y) / 2 + 1.5, z: (shooter.z + target.z) / 2 };
      const w = valley.wind.at(mid, valley.windTime);
      const lx = target.x - shooter.x;
      const lz = target.z - shooter.z;
      const l = Math.hypot(lx, lz) || 1;
      const cross = (w.x * -lz + w.z * lx) / l; // + blows from the shooter's left to right
      const speed = Math.hypot(w.x, w.z);
      lines.push(`Wind on the line: ${speed.toFixed(1)} m/s, ${Math.abs(cross) < 0.3 ? 'along it' : cross > 0 ? 'from the left' : 'from the right'}`);
      if (sol) lines.push(`${pin ? 'Mark' : 'Centre'} from the shooter: ${Math.round(sol.range)} m · ${sol.upMrad >= 0 ? 'up' : 'down'} ${Math.abs(sol.upMrad).toFixed(1)} · ${Math.abs(sol.windMrad) < 0.05 ? 'no wind hold' : `${sol.windMrad > 0 ? 'right' : 'left'} ${Math.abs(sol.windMrad).toFixed(1)}`} mrad`);
    } else lines.push('Waiting for the shooter…');
    if (lastShot) lines.push(`Last round: ${lastShot.hit === 'animal' ? 'struck an animal' : lastShot.hit === 'ground' ? 'struck the ground' : lastShot.hit === 'none' ? 'flew on' : 'struck something'}${missOffset() ? ` (${missText()})` : ''}`);
    $('coop-read').textContent = lines.join('\n');
  }

  /** Where the last round struck against the mark, from the shooter's eye (mrad). */
  function missOffset(): { x: number; y: number } | null {
    if (!lastShot?.impact) return null;
    const mark = pin ?? ranged?.p;
    if (!mark) return null;
    const aim = { x: mark.x - lastShot.from.x, y: mark.y - lastShot.from.y, z: mark.z - lastShot.from.z };
    return offsetMrad(lastShot.from, aim, lastShot.impact);
  }
  const missText = () => {
    const o = missOffset();
    if (!o) return '';
    const v = Math.abs(o.y) < 0.05 ? '' : `${Math.abs(o.y).toFixed(1)} ${o.y < 0 ? 'low' : 'high'}`;
    const h = Math.abs(o.x) < 0.05 ? '' : `${Math.abs(o.x).toFixed(1)} ${o.x < 0 ? 'left' : 'right'}`;
    return [v, h].filter(Boolean).join(', ') + ' of the mark';
  };

  function mark(): void {
    const r = range();
    pin = r?.p ?? null;
    pinned = r?.animal ?? null;
    valley.setPin(pin);
    link.send({ t: 'pin', p: pin });
    s.say('You', pin ? `Mark set${pinned ? ` on the ${animalWords(pinned)}` : ''}.` : 'Mark cleared.');
    readAcc = 1;
  }

  function callText(k: CallKind): string {
    read();
    const target = pin ?? ranged?.p;
    switch (k) {
      case 'target': {
        if (!target || !shooter) return 'Stand by for target.';
        const dir = compass(target.x - shooter.x, target.z - shooter.z);
        const what = pinned ? `${animalWords(pinned)}` : ranged?.animal && !pin ? animalWords(ranged.animal) : 'my mark';
        return `Target: ${what}, to your ${dir}. Look for my caret.`;
      }
      case 'range':
        return sol ? `${rangeWords(sol.range)}.` : 'No range yet.';
      case 'wind':
        return sol ? `${holdCall(sol.windMrad)}.` : 'Reading the wind.';
      case 'hold':
        return sol ? `${dialCall(sol.upMrad)}, ${holdCall(sol.windMrad).toLowerCase()}.` : 'No solution yet.';
      case 'wait':
        return 'Wait. Gust.';
      case 'send':
        return 'Send it.';
      case 'abort':
        return 'Abort, abort. Off the trigger.';
      case 'hit':
        return lastShot?.hit === 'animal' ? 'Hit. Watch the reaction.' : 'Hit.';
      case 'miss': {
        const o = missOffset();
        return o ? `${missCall(o.x, o.y)}.` : 'Miss.';
      }
      default:
        return CALL_LABEL[k];
    }
  }

  const unbind = s.bind((k) => {
    const text = callText(k);
    s.say('You', text);
    link.send({ t: 'call', c: { k, text } });
  });
  const onKey = (e: KeyboardEvent) => {
    if (e.code === 'KeyP' && !e.repeat) mark();
  };
  window.addEventListener('keydown', onKey);
  // On a phone the fire button marks instead.
  const fireBtn = document.getElementById('t-fire');
  const fireLabel = fireBtn?.textContent ?? 'FIRE';
  if (fireBtn) fireBtn.textContent = 'MARK';

  return {
    frame(dt) {
      s.tick(dt);
      // Ease the drawn animals toward the last snapshot; jump when they are far off (a new animal state).
      const k = Math.min(1, dt * 10);
      herd.animals.forEach((a, i) => {
        const t = shadow.animals[i];
        if (!t) return;
        if (Math.hypot(t.x - a.x, t.z - a.z) > 25) {
          a.x = t.x;
          a.z = t.z;
        } else {
          a.x += (t.x - a.x) * k;
          a.z += (t.z - a.z) * k;
        }
        a.heading = t.heading;
        a.activity = t.activity;
        a.alive = t.alive;
      });
      field.wild.list.forEach((w, i) => {
        const t = shadowWild.list[i];
        if (!t) return;
        w.x += (t.x - w.x) * k;
        w.z += (t.z - w.z) * k;
        w.heading = t.heading;
        w.fleeing = t.fleeing;
        w.alive = t.alive;
      });
      poseAcc += dt;
      if (poseAcc >= 0.2) {
        poseAcc = 0;
        link.send({ t: 'pose', p: s.pose() });
      }
      readAcc += dt;
      if (readAcc >= 0.25) {
        readAcc = 0;
        read();
      }
    },
    primary(down) {
      if (down) mark();
    },
    fired() {},
    state: () => ({ role: 'spotter', calls: [...s.calls], pin, read: $('coop-read').textContent ?? '', partner: shooter, shots }),
    dispose() {
      window.removeEventListener('keydown', onKey);
      if (fireBtn) fireBtn.textContent = fireLabel;
      unbind();
      s.dispose();
    },
  };
}
