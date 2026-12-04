/**
 * The shooter's body (PRD RW-04, RW-24; plan part 1.3), adapted from Sixth Sky's pilot body: what makes the
 * reticle move. Pure and seeded (no DOM, no Math.random), so groups can be measured in tests.
 *
 * - Sway depends on stance and support: from standing unsupported to prone on a loaded bipod.
 * - Breathing moves the reticle up and down on a ~4 s cycle with a natural pause at the end of the exhale,
 *   the steadiest moment to break the shot.
 * - Holding the breath freezes the breathing for a few seconds, then gets worse fast (shaking, tunnel vision).
 * - Pulse adds a small beat that rises with stress (a first sight of the target, "buck fever") and fatigue.
 * - Natural point of aim: in a settled position the body points somewhere; moving the aim away from it makes
 *   the reticle drift back and adds sway, until the player shifts their body to re-centre.
 * All amplitudes are gameplay values, in mrad.
 */
import { Rng } from '../sim/rng';

export type Stance = 'standing' | 'kneeling' | 'sitting' | 'prone';
export type Support = 'none' | 'sticks' | 'tree' | 'pack' | 'bipod' | 'bipod-loaded';

export const STANCES: readonly Stance[] = ['standing', 'kneeling', 'sitting', 'prone'];

/** Which supports go with which stance. */
export const SUPPORTS: Record<Stance, readonly Support[]> = {
  standing: ['none', 'sticks', 'tree'],
  kneeling: ['none', 'tree'],
  sitting: ['none', 'sticks'],
  prone: ['none', 'pack', 'bipod', 'bipod-loaded'],
};

/** Eye height above the ground, m. */
export const EYE: Record<Stance, number> = { standing: 1.62, kneeling: 1.05, sitting: 0.95, prone: 0.32 };

/** Base sway (mrad) for a stance and support. */
export function baseSway(stance: Stance, support: Support): number {
  const table: Record<string, number> = {
    'standing:none': 3.2,
    'standing:sticks': 1.25,
    'standing:tree': 1.0,
    'kneeling:none': 2.0,
    'kneeling:tree': 0.95,
    'sitting:none': 1.05,
    'sitting:sticks': 0.7,
    'prone:none': 0.75,
    'prone:pack': 0.5,
    'prone:bipod': 0.36,
    'prone:bipod-loaded': 0.26,
  };
  return table[`${stance}:${support}`] ?? 3.2;
}

/** Steepest slope (rise per metre) a stance can be taken on. */
export const MAX_SLOPE: Record<Stance, number> = { standing: 1, kneeling: 0.6, sitting: 0.45, prone: 0.25 };

export function allowedStances(slope: number): Stance[] {
  return STANCES.filter((s) => slope <= MAX_SLOPE[s]);
}

export const BREATH_S = 4.2;
/** Fractions of the cycle: inhale, exhale, then the natural pause. */
const INHALE = 0.4;
const EXHALE = 0.38;

export interface Body {
  stance: Stance;
  support: Support;
  t: number;
  /** Position in the breathing cycle, 0–1. */
  breath: number;
  holding: boolean;
  holdTime: number;
  /** Heart rate, beats per minute. */
  pulse: number;
  beat: number;
  /** 0 calm … 1 shaking with excitement. */
  stress: number;
  /** 0 fresh … 1 exhausted. */
  fatigue: number;
  /** How far the aim has been pushed away from the body's natural point (mrad). */
  npa: { x: number; y: number };
  /** Seconds of extra wobble left after a change of position or a body shift. */
  settling: number;
  rng: number;
}

export interface BodyInput {
  holdBreath: boolean;
  /** How far the player moved the aim this step (mrad, + right, + up). */
  aimMove?: { x: number; y: number };
  /** Shift the body to re-centre the natural point of aim. */
  shiftBody?: boolean;
  /** A stress kick this step (0–1), e.g. a first sight of the target. */
  startle?: number;
  /** Cold and wet hands (plan part 5.7), 0–1: more sway. */
  cold?: number;
  /** Comfort settings (plan part 7.4, PRD accessibility): a sway scale and the steady hold in seconds. */
  comfort?: Comfort;
}

/** Accessibility settings that change the aim: how much it sways (0.5–1) and how long a held breath stays steady (s). */
export interface Comfort {
  sway: number;
  hold: number;
}

export const DEFAULT_COMFORT: Comfort = { sway: 1, hold: 3 };
/** The "Comfortable" preset: half the sway, twice the steady hold. */
export const EASY_COMFORT: Comfort = { sway: 0.5, hold: 6 };
/** True when a comfort setting makes the aim steadier than the standard body (recorded with Daily Contract results). */
export const easierAim = (c: Comfort | undefined): boolean => !!c && (c.sway < 1 || c.hold > 3);

export interface BodyOutput {
  /** Where the reticle is pushed, mrad (+ right, + up). */
  sway: { x: number; y: number };
  /** 0 clear … 1 narrowed vision (a long held breath). */
  tunnel: number;
  /** True during the natural pause at the end of the exhale. */
  pause: boolean;
}

export function newBody(seed: number, stance: Stance = 'prone', support: Support = 'none'): Body {
  return { stance, support, t: 0, breath: 0, holding: false, holdTime: 0, pulse: 72, beat: 0, stress: 0, fatigue: 0, npa: { x: 0, y: 0 }, settling: 0, rng: Rng.stream(seed, 'body').state };
}

/** Changing position takes a moment of extra wobble. */
export function setPosition(b: Body, stance: Stance, support: Support): Body {
  const ok = SUPPORTS[stance].includes(support) ? support : 'none';
  return { ...b, stance, support: ok, settling: 1.2, npa: { x: 0, y: 0 } };
}

/** Breathing offset (−1 … 1) over the cycle: rise on the inhale, fall on the exhale, still in the pause. */
export function breathCurve(phase: number): number {
  if (phase < INHALE) return -Math.cos((phase / INHALE) * Math.PI);
  if (phase < INHALE + EXHALE) return Math.cos(((phase - INHALE) / EXHALE) * Math.PI);
  return -1;
}

export const inPause = (phase: number): boolean => phase >= INHALE + EXHALE;

/** Advances the body by `dt` seconds and returns where the reticle is pushed. Mutates and returns `b`. */
export function stepBody(b: Body, dt: number, input: BodyInput): BodyOutput {
  const rng = new Rng(0);
  rng.state = b.rng;
  b.t += dt;
  const comfort = input.comfort ?? DEFAULT_COMFORT;
  const A = baseSway(b.stance, b.support) * (1 + b.fatigue * 0.8) * (1 + (input.cold ?? 0) * 0.45) * Math.max(0.5, Math.min(1, comfort.sway));

  // Breath: frozen while held; the hold is steady for ~3 s, then gets worse quickly.
  if (input.holdBreath && !b.holding && b.holdTime <= 0) b.holding = true;
  if (!input.holdBreath) b.holding = false;
  if (b.holding) b.holdTime += dt;
  else {
    b.holdTime = Math.max(0, b.holdTime - dt * 1.5);
    b.breath = (b.breath + dt / BREATH_S) % 1;
  }
  const holdBad = Math.max(0, b.holdTime - Math.max(3, Math.min(6, comfort.hold)));
  const breathY = b.holding ? breathCurve(b.breath) * 0.25 : breathCurve(b.breath);

  // Stress rises with a startle and with a long hold; it eases while breathing normally.
  b.stress = Math.min(1, b.stress + (input.startle ?? 0) + (holdBad > 0 ? dt * 0.08 : 0));
  b.stress = Math.max(0, b.stress - dt * (b.holding ? 0.01 : 0.06));
  b.fatigue = Math.max(0, Math.min(1, b.fatigue + (holdBad > 0 ? dt * 0.02 : -dt * 0.004)));
  b.pulse = 68 + b.stress * 55 + b.fatigue * 25;
  b.beat = (b.beat + (dt * b.pulse) / 60) % 1;
  const beatKick = b.beat < 0.12 ? Math.sin((b.beat / 0.12) * Math.PI) : 0;

  // Natural point of aim: in settled positions, moving the aim away from where the body points builds up an
  // offset that pulls the reticle back and adds wobble, until the body is shifted.
  const settled = b.stance === 'prone' || b.stance === 'sitting' || b.support !== 'none';
  if (input.shiftBody) {
    b.npa = { x: 0, y: 0 };
    b.settling = Math.max(b.settling, 0.6);
  } else if (settled && input.aimMove) {
    b.npa.x += input.aimMove.x;
    b.npa.y += input.aimMove.y;
  }
  b.settling = Math.max(0, b.settling - dt);
  const npaMag = Math.hypot(b.npa.x, b.npa.y);

  // A slow figure-of-eight wander plus a little noise; bigger when held too long, settling or fighting the body.
  const w = 0.9;
  const wander = 0.55 * (b.holding ? (holdBad > 0 ? 0.5 + holdBad * 0.9 : 0.45) : 1) * (1 + b.settling * 1.5) * (1 + Math.min(1.5, npaMag * 0.08)) * (1 + b.stress * 0.8);
  const shake = holdBad > 0 ? Math.min(1.5, holdBad * 0.5) * (rng.next() - 0.5) : 0;
  const jitter = 0.08 * (rng.next() - 0.5);
  const sway = {
    x: A * (wander * Math.sin(w * b.t + 0.7) + shake + jitter) - b.npa.x * Math.min(0.6, npaMag > 0 ? 0.6 : 0) * 0.5,
    y: A * (wander * 0.5 * Math.sin(2 * w * b.t) + 0.9 * breathY + 0.16 * beatKick * (1 + b.stress) + shake * 0.7 + jitter) - b.npa.y * 0.3,
  };
  b.rng = rng.state;
  return { sway, tunnel: Math.min(1, holdBad * 0.35), pause: !b.holding && inPause(b.breath) };
}
