/**
 * Trigger, recoil and follow-through (PRD RW-25, RW-26; plan part 1.4). Pure.
 *
 * Trigger: pressing takes up the slack; the shot breaks on release (mouse, touch FIRE) or when an analogue
 * trigger passes 95%. A clean break needs the slack held for at least `CLEAN_S`; a quicker stab is a jerk,
 * which pushes the shot low and left (a right-handed shooter's classic error) by a fixed, repeatable
 * amount. Moving the aim in the last tenth of a second before the break adds its own error.
 *
 * Recoil: the view jumps up (and a little sideways) at the break and settles back on an exponential curve
 * whose time depends on the rifle and the position. If the player holds still (follows through), the view
 * returns to where it was, in time to see the impact; moving away loses the sight picture.
 */
import type { Stance, Support } from './shooter';

export const CLEAN_S = 0.15;
/** Jerk error at its worst (a stab with no slack taken), mrad: left and down. */
export const JERK_ERROR = { x: -0.45, y: -0.8 };

export interface TriggerState {
  down: boolean;
  /** Seconds the slack has been held. */
  heldFor: number;
  /** Aim motion over the last 0.1 s (mrad), most recent first-in. */
  motion: Array<{ dt: number; m: number }>;
  analog: number;
  analogRiseFrom: number;
  analogRiseT: number;
}

export interface Break {
  /** Error added to the shot, mrad (+ right, + up). */
  error: { x: number; y: number };
  /** 0 clean … 1 full jerk. */
  jerk: number;
  /** Aim motion at the break (mrad over the last 0.1 s). */
  motion: number;
}

export const newTrigger = (): TriggerState => ({ down: false, heldFor: 0, motion: [], analog: 0, analogRiseFrom: 0, analogRiseT: 0 });

function motionLast(s: TriggerState): number {
  return s.motion.reduce((a, b) => a + b.m, 0);
}

function makeBreak(jerk: number, motion: number): Break {
  const j = Math.max(0, Math.min(1, jerk));
  const mErr = Math.min(1.2, motion * 0.5);
  return { error: { x: JERK_ERROR.x * j - mErr * 0.3, y: JERK_ERROR.y * j - mErr * 0.4 }, jerk: j, motion };
}

/**
 * Advances the trigger. `down` is the button or touch; `analog` (0–1) a gamepad trigger when present;
 * `aimMotion` how far the aim moved this step (mrad). Returns a break when the shot fires.
 */
export function squeeze(s: TriggerState, dt: number, input: { down: boolean; analog?: number; aimMotion: number }): Break | null {
  s.motion.push({ dt, m: input.aimMotion });
  let span = s.motion.reduce((a, b) => a + b.dt, 0);
  while (span > 0.1 && s.motion.length > 1) span -= (s.motion.shift() as { dt: number }).dt;

  if (input.analog !== undefined) {
    const a = input.analog;
    if (a < 0.4) {
      s.analogRiseFrom = a;
      s.analogRiseT = 0;
    } else s.analogRiseT += dt;
    const prev = s.analog;
    s.analog = a;
    if (prev < 0.95 && a >= 0.95) {
      // Rising from below 40% to the break in under CLEAN_S is a jerk.
      return makeBreak(1 - s.analogRiseT / CLEAN_S, motionLast(s));
    }
    return null;
  }

  if (input.down) {
    s.down = true;
    s.heldFor += dt;
    return null;
  }
  if (s.down) {
    s.down = false;
    const held = s.heldFor;
    s.heldFor = 0;
    return makeBreak(1 - held / CLEAN_S, motionLast(s));
  }
  return null;
}

/** How much the position steadies the recoil: kick scale and settle-time scale. */
export function recoilFactor(stance: Stance, support: Support): { kick: number; settle: number } {
  if (support === 'bipod-loaded') return { kick: 0.55, settle: 0.6 };
  if (support === 'bipod') return { kick: 0.7, settle: 0.75 };
  if (stance === 'prone') return { kick: 0.85, settle: 0.9 };
  if (stance === 'sitting' || support !== 'none') return { kick: 1, settle: 1.15 };
  return { kick: 1.3, settle: 1.6 };
}

/** View offset (mrad, + up, + right) `t` seconds after the break, for a kick (mrad) and settle time (s). */
export function recoilOffset(t: number, kick: number, settle: number): { up: number; right: number } {
  if (t < 0) return { up: 0, right: 0 };
  const rise = Math.min(1, t / 0.04); // the jump takes ~40 ms
  const decay = Math.exp(-Math.max(0, t - 0.04) / (settle / 3));
  return { up: kick * rise * decay, right: kick * 0.25 * rise * decay };
}

/**
 * Whether a held follow-through shows the impact: at some moment while the impact mark is visible
 * (from arrival for `markS` seconds) the view is back within `withinMrad` of the point of aim.
 */
export function impactSeen(tof: number, kick: number, settle: number, withinMrad: number, markS = 1.4): boolean {
  for (let t = tof; t <= tof + markS; t += 0.01) {
    const o = recoilOffset(t, kick, settle);
    if (Math.hypot(o.up, o.right) <= withinMrad) return true;
  }
  return false;
}
