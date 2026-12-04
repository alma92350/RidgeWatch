/**
 * Quest controls (plan part 6.4; RW-16). Turns the two hand controllers into hunt controls. Pure: it reads
 * plain snapshots of the buttons and sticks (the `xr-standard` layout every headset browser uses), so it is
 * tested without a headset. The rifle itself follows the hands (render/xr.ts); this is everything else.
 *
 * Right hand (the trigger hand): trigger = squeeze and fire; grip = hold breath; thumbstick up / down = zoom;
 *   thumbstick flick left / right = snap turn; A = call the dog; B = dial back to zero.
 * Left hand (the support hand): thumbstick forward (hold) = aim a teleport, release to go there; trigger =
 *   the context action (inspect, recover, climb a high seat, build a hide); Y / X = dial up / down; grip held
 *   with a thumbstick flick left / right = dial the wind.
 * No continuous walking (PRD: teleport by default, the player is mostly still).
 */

export interface PadSnapshot {
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
}

export interface XrControls {
  /** The trigger is squeezed past the break point. */
  trigger: boolean;
  breath: boolean;
  /** −1 … 1: zoom out / in, held. */
  zoom: number;
  /** A snap turn this frame: −1 left, +1 right. */
  turn: number;
  /** Aiming a teleport (left stick forward). */
  teleportAim: boolean;
  /** Released: go to the aimed point (once). */
  teleport: boolean;
  context: boolean;
  dialUp: boolean;
  dialDown: boolean;
  dialLeft: boolean;
  dialRight: boolean;
  dialZero: boolean;
  dog: boolean;
}

// xr-standard button indices and axes.
const TRIGGER = 0;
const GRIP = 1;
const A_X = 4;
const B_Y = 5;
const STICK_X = 2;
const STICK_Y = 3;

const val = (p: PadSnapshot | null, i: number) => p?.buttons[i]?.value ?? 0;
const down = (p: PadSnapshot | null, i: number) => !!p?.buttons[i]?.pressed;
/** The thumbstick (axes 2–3; older controllers report it on 0–1). */
const stick = (p: PadSnapshot | null): { x: number; y: number } => {
  if (!p) return { x: 0, y: 0 };
  const x = p.axes[STICK_X] ?? p.axes[0] ?? 0;
  const y = p.axes[STICK_Y] ?? p.axes[1] ?? 0;
  return { x, y };
};

export class XrPadReader {
  private prev = { trig: false, ctx: false, a: false, b: false, x: false, y: false, flickR: 0, flickL: 0, aiming: false };

  read(left: PadSnapshot | null, right: PadSnapshot | null): XrControls {
    const p = this.prev;
    // The trigger breaks at 0.6 and resets below 0.35, so a slow squeeze does not chatter.
    const tv = val(right, TRIGGER);
    const trig = p.trig ? tv > 0.35 : tv > 0.6;
    const rs = stick(right);
    const ls = stick(left);
    const flickR = rs.x > 0.7 ? 1 : rs.x < -0.7 ? -1 : 0;
    const leftGrip = val(left, GRIP) > 0.5;
    const flickL = leftGrip ? (ls.x > 0.7 ? 1 : ls.x < -0.7 ? -1 : 0) : 0;
    // Aiming starts past 0.6 forward and holds until the stick comes back past 0.3: then it teleports.
    const aiming = !leftGrip && (ls.y < -0.6 || (p.aiming && ls.y <= -0.3));
    const ctx = val(left, TRIGGER) > 0.6;
    const a = down(right, A_X);
    const b = down(right, B_Y);
    const x = down(left, A_X);
    const y = down(left, B_Y);
    const out: XrControls = {
      trigger: trig,
      breath: val(right, GRIP) > 0.5,
      zoom: Math.abs(rs.y) > 0.5 && flickR === 0 ? -rs.y : 0,
      turn: flickR !== 0 && p.flickR === 0 ? flickR : 0,
      teleportAim: aiming,
      teleport: p.aiming && !aiming && !leftGrip,
      context: ctx && !p.ctx,
      dialUp: y && !p.y,
      dialDown: x && !p.x,
      dialLeft: flickL === -1 && p.flickL === 0,
      dialRight: flickL === 1 && p.flickL === 0,
      dialZero: b && !p.b,
      dog: a && !p.a,
    };
    this.prev = { trig, ctx, a, b, x, y, flickR, flickL, aiming };
    return out;
  }
}

/** The stance the player's own head height (above the ground, m) says they are in. */
export function stanceFromHead(h: number): 'standing' | 'kneeling' | 'sitting' | 'prone' {
  if (h >= 1.3) return 'standing';
  if (h >= 0.8) return 'kneeling';
  if (h >= 0.5) return 'sitting';
  return 'prone';
}

/**
 * Resting the rifle (RW-16): the fore-end against a tree trunk (standing or kneeling), or on the ground or a
 * pack when prone. Otherwise unsupported.
 */
export function restFor(stance: 'standing' | 'kneeling' | 'sitting' | 'prone', forendAboveGround: number, nearTrunk: boolean): 'none' | 'tree' | 'pack' {
  if ((stance === 'standing' || stance === 'kneeling') && nearTrunk) return 'tree';
  if (stance === 'prone' && forendAboveGround < 0.35) return 'pack';
  return 'none';
}

/**
 * The eye box (RW-28): how much of the sight picture the eye gets, from where the eye sits against the
 * ocular. `back` is how far behind the ocular the eye is along the rifle (m), `side` how far off its axis.
 * Too close, too far or off-axis darkens the lens (scope shadow); a few centimetres off and it is black.
 */
export function eyeBox(back: number, side: number): number {
  if (back < -0.02 || back > 0.22) return 0;
  const relief = back < 0.04 ? (back + 0.02) / 0.06 : back > 0.14 ? 1 - (back - 0.14) / 0.08 : 1;
  const axis = 1 - Math.max(0, side - 0.012) / 0.035;
  return Math.max(0, Math.min(1, Math.min(relief, axis)));
}
