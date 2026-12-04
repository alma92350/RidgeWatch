/**
 * Spotter and shooter calls (plan part 6.2; PRD "Spotter and shooter"; RW-42). The words of the call
 * workflow, and the numbers behind them: the firing solution (range, dial, wind hold) from the shooter's
 * position to the spotter's mark, how a miss sits against the mark, and where the mark falls in the scope.
 * Pure: the co-op link, the AI spotter (part 6.3) and the tests all use it.
 */
import type { RifleSpec } from '../content/gear';
import { boreFrom, boreOrigin, fireShot, type WindAt } from './ballistics';
import type { Vec3 } from './terrain';

export type CallKind = 'target' | 'range' | 'wind' | 'hold' | 'wait' | 'send' | 'abort' | 'hit' | 'miss' | 'tally' | 'no-tally' | 'ready';

/** The call wheel, in key order (1–9 for the spotter, 1–3 for the shooter). */
export const SPOTTER_CALLS: CallKind[] = ['target', 'range', 'wind', 'hold', 'wait', 'send', 'abort', 'hit', 'miss'];
export const SHOOTER_CALLS: CallKind[] = ['tally', 'no-tally', 'ready'];

export const CALL_LABEL: Record<CallKind, string> = {
  target: 'Target',
  range: 'Range',
  wind: 'Wind',
  hold: 'Hold',
  wait: 'Wait',
  send: 'Send',
  abort: 'Abort',
  hit: 'Hit',
  miss: 'Miss',
  tally: 'Tally',
  'no-tally': 'No tally',
  ready: 'Ready',
};

const DIGIT = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const cap = (s: string) => (s[0] ?? '').toUpperCase() + s.slice(1);

/** A range as it is said on the radio: 420 m → "Four-two-zero" (to 10 m; under 100 m, to 5 m). */
export function rangeWords(m: number): string {
  const r = m < 100 ? Math.max(5, Math.round(m / 5) * 5) : Math.round(m / 10) * 10;
  return cap(String(r).split('').map((d) => DIGIT[Number(d)]).join('-'));
}

/** Mrad as said: 0.6 → "zero point six", 2.4 → "two point four" (to a tenth). */
export function mradWords(x: number): string {
  const r = Math.round(Math.abs(x) * 10) / 10;
  const whole = Math.floor(r);
  const tenth = Math.round((r - whole) * 10);
  return `${String(whole).split('').map((d) => DIGIT[Number(d)]).join(' ')} point ${DIGIT[tenth]}`;
}

/** The wind call from a hold in mrad (+ right): "Hold left zero point six". */
export function holdCall(rightMrad: number): string {
  if (Math.abs(rightMrad) < 0.05) return 'Hold centre for wind';
  return `Hold ${rightMrad > 0 ? 'right' : 'left'} ${mradWords(rightMrad)}`;
}

/** The elevation call (+ up): "Dial up two point four". */
export function dialCall(upMrad: number): string {
  if (Math.abs(upMrad) < 0.05) return 'No dial, hold centre';
  return `Dial ${upMrad > 0 ? 'up' : 'down'} ${mradWords(upMrad)}`;
}

const tenth = (x: number) => (Math.round(Math.abs(x) * 10) / 10).toFixed(1);

/**
 * The miss call from where the round struck against the mark, in mrad from the shooter's eye (+ right, + up):
 * "Miss, low left 0.3: correct right 0.3, up 0.2".
 */
export function missCall(dx: number, dy: number): string {
  const v = Math.abs(dy) < 0.05 ? '' : dy < 0 ? 'low' : 'high';
  const h = Math.abs(dx) < 0.05 ? '' : dx < 0 ? 'left' : 'right';
  const where = [v, h].filter(Boolean).join(' ');
  if (!where) return 'Miss, on the line: hold the same';
  const mag = tenth(Math.max(Math.abs(dx), Math.abs(dy)));
  const fix = [Math.abs(dx) >= 0.05 ? `${dx < 0 ? 'right' : 'left'} ${tenth(dx)}` : '', Math.abs(dy) >= 0.05 ? `${dy < 0 ? 'up' : 'down'} ${tenth(dy)}` : ''].filter(Boolean).join(', ');
  return `Miss, ${where} ${mag}: correct ${fix}`;
}

export interface Solution {
  /** Straight-line distance to the mark (m). */
  range: number;
  /** Elevation to dial over the rifle's zero (mrad, + up). */
  upMrad: number;
  /** Wind (and spin) hold (mrad, + right). */
  windMrad: number;
}

const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(a.x, a.y, a.z) || 1;
  return { x: a.x / l, y: a.y / l, z: a.z / l };
};

/** The aim's right and up vectors (right is horizontal, as the bore's). */
export function aimFrame(aim: Vec3): { right: Vec3; up: Vec3 } {
  const right = unit({ x: -aim.z, y: 0, z: aim.x });
  const up = { x: right.y * aim.z - right.z * aim.y, y: right.z * aim.x - right.x * aim.z, z: right.x * aim.y - right.y * aim.x };
  return { right, up };
}

/** Where `p` sits against the line from `eye` along `aim`, in mrad (+ right, + up). */
export function offsetMrad(eye: Vec3, aim: Vec3, p: Vec3): { x: number; y: number } {
  const a = unit(aim);
  const d = sub(p, eye);
  const along = Math.max(0.1, dot(d, a));
  const { right, up } = aimFrame(a);
  return { x: (Math.atan2(dot(d, right), along) * 1000), y: (Math.atan2(dot(d, up), along) * 1000) };
}

/**
 * The firing solution from `from` to `to`: a round fired along the line of sight at the rifle's zero angle,
 * in this wind, crosses the target's plane off the mark; the solution is what brings it back.
 */
export function firingSolution(rifle: RifleSpec, zero: number, from: Vec3, to: Vec3, wind: WindAt | null): Solution {
  const aim = unit(sub(to, from));
  const range = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
  const plane = (p: Vec3) => dot(sub(p, from), aim) - range;
  const r = fireShot({
    // From the bore, below the eye: the zero angle allows for the sight height.
    origin: boreOrigin(from, aim, rifle),
    dir: boreFrom(aim, zero, 0),
    rifle,
    wind: wind ?? undefined,
    collide: (p, q) => {
      const a = plane(p);
      const b = plane(q);
      return a < 0 && b >= 0 ? { f: a / (a - b), id: 'plane' } : null;
    },
    maxTime: 3,
  });
  if (!r.impact) return { range, upMrad: 0, windMrad: 0 };
  const off = offsetMrad(from, aim, r.impact);
  return { range, upMrad: Math.round(-off.y * 10) / 10, windMrad: Math.round(-off.x * 10) / 10 };
}

/**
 * Where a world point falls in a camera's view, in mrad from its centre (+ right, + up), from the point in the
 * camera's own frame (the camera looks along −z). Null when it is behind.
 */
export function pinOffset(local: Vec3): { x: number; y: number } | null {
  if (local.z >= -0.1) return null;
  return { x: Math.atan2(local.x, -local.z) * 1000, y: Math.atan2(local.y, -local.z) * 1000 };
}

/** Whether a mark at `off` (mrad) shows inside a lens spanning `lensMrad` across. */
export const insideLens = (off: { x: number; y: number }, lensMrad: number): boolean => Math.hypot(off.x, off.y) <= lensMrad / 2;
