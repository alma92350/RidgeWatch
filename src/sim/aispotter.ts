/**
 * The AI spotter (plan part 6.3; PRD "Solo players"; RW-43). It follows the shooter's scope: once the shooter
 * settles on an animal it names it, calls the range, then the dial and the wind hold, says "Wait" through a gust
 * and "Send it" in a lull, and calls each shot. Its reliability sets how far its readings stray: a steady
 * spotter is nearly always right; a shaky one misreads the wind, more in gusty conditions, and sometimes sends
 * in a gust. On the purist tier it names the target and calls the range and the shot, but never reads the wind
 * for the shooter. Pure and seeded: the same outing gives the same calls.
 */
import type { CallKind, Solution } from './calls';
import { dialCall, holdCall, missCall, rangeWords } from './calls';
import type { Rng } from './rng';

export type Reliability = 'off' | 'steady' | 'fair' | 'shaky';

export const RELIABILITY: Record<Exclude<Reliability, 'off'>, { label: string; wind: number; range: number; badSend: number; see: number }> = {
  steady: { label: 'Steady (nearly always right)', wind: 0.08, range: 0.01, badSend: 0, see: 0.05 },
  fair: { label: 'Fair (sometimes off in the gusts)', wind: 0.25, range: 0.03, badSend: 0.1, see: 0.15 },
  shaky: { label: 'Shaky (a beginner beside you)', wind: 0.55, range: 0.07, badSend: 0.3, see: 0.35 },
};

export interface AiTarget {
  id: number;
  /** "adult female deer" */
  words: string;
  /** Compass word from the shooter: "north-east". */
  dir: string;
  /** The true solution from the shooter to the animal. */
  solution: Solution;
}

export interface AiInput {
  t: number;
  /** The animal the shooter's scope is on, or null. */
  target: AiTarget | null;
  /** Wind speed at the target now, over its recent mean (1 = average; above 1.15 a gust, below 0.95 a lull). */
  gust: number;
  /** The wind's gustiness, 0–1: misreads grow with it. */
  gustiness: number;
  /** A shot since the last step: where it struck against the animal (mrad), or a hit. */
  shot?: { hit: boolean; off: { x: number; y: number } | null } | null;
  purist: boolean;
}

export interface AiState {
  on: number | null;
  since: number;
  stage: number;
  last: number;
  lastWait: boolean;
}

export interface AiCall {
  k: CallKind;
  text: string;
}

export const newAi = (): AiState => ({ on: null, since: 0, stage: 0, last: -10, lastWait: false });

/** A normal draw (Box–Muller) from the seeded stream. */
const normal = (rng: Rng): number => Math.sqrt(-2 * Math.log(Math.max(1e-9, rng.next()))) * Math.cos(2 * Math.PI * rng.next());

const GAP = 1.4;

export function aiStep(s: AiState, inp: AiInput, reliability: Exclude<Reliability, 'off'>, rng: Rng): AiCall[] {
  const r = RELIABILITY[reliability];
  const out: AiCall[] = [];
  if (inp.shot) {
    // The shot call. The spotter sees the strike through its own glass: the miss is read a little off too.
    if (inp.shot.hit) out.push({ k: 'hit', text: 'Hit. Watch the reaction.' });
    else if (inp.shot.off) {
      const e = r.see * (1 + inp.gustiness);
      out.push({ k: 'miss', text: `${missCall(inp.shot.off.x + normal(rng) * e, inp.shot.off.y + normal(rng) * e * 0.6)}.` });
    } else out.push({ k: 'miss', text: 'Miss. Lost the strike.' });
    s.stage = 3; // after a shot: ready to send again on the same animal
    s.last = inp.t;
    return out;
  }
  const tg = inp.target;
  if (!tg) {
    // Off the animal for a moment is fine; for longer, the next one starts over.
    if (s.on !== null && inp.t - s.since > 4) s.on = null;
    return out;
  }
  if (tg.id !== s.on) {
    s.on = tg.id;
    s.since = inp.t;
    s.stage = 0;
    return out;
  }
  if (inp.t - s.last < GAP) return out;
  const say = (k: CallKind, text: string) => {
    out.push({ k, text });
    s.last = inp.t;
    s.stage++;
  };
  const sol = tg.solution;
  if (s.stage === 0 && inp.t - s.since >= 1) say('target', `Target: ${tg.words}, to your ${tg.dir}. That one.`);
  else if (s.stage === 1) say('range', `${rangeWords(sol.range * (1 + normal(rng) * r.range))}.`);
  else if (s.stage === 2) {
    if (inp.purist) say('hold', 'Your wind, your dial.');
    else {
      // The dial follows the range it called; the wind hold strays more in gusty air.
      const up = sol.upMrad * (1 + normal(rng) * r.range * 2);
      const wind = sol.windMrad + normal(rng) * r.wind * (1 + inp.gustiness);
      say('hold', `${dialCall(up)}, ${holdCall(wind).toLowerCase()}.`);
    }
  } else if (s.stage >= 3) {
    const gusting = inp.gust > 1.15;
    const lull = inp.gust < 0.95;
    if (gusting && !s.lastWait && rng.next() >= r.badSend) {
      out.push({ k: 'wait', text: 'Wait. Gust.' });
      s.lastWait = true;
      s.last = inp.t;
    } else if (s.stage === 3 && (lull || (gusting && rng.next() < r.badSend * 0.2) || (!gusting && inp.t - s.last > 4))) {
      say('send', 'Send it.');
      s.lastWait = false;
    } else if (!gusting) s.lastWait = false;
  }
  return out;
}
