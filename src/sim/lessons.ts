/**
 * Academy lessons 1–4 (plan part 1.7; PRD RW-14), on a small step engine like Sixth Sky's `LessonRun`:
 * each lesson sets up the range (wind, a knocked-off zero, a starting position) and has ordered steps that
 * complete from what the player actually did. Pure: the range reports shots and events, the run advances.
 */
import type { Stance, Support } from '../body/shooter';

export interface ShotFact {
  target: string;
  range: number;
  hit: boolean;
  /** Where it went against the aimed target, mrad (+ right, + up), or null. */
  miss: { x: number; y: number } | null;
  jerk: number;
  /** Broke in the natural pause at the end of the exhale. */
  inPause: boolean;
  stance: Stance;
  support: Support;
  dial: { elev: number; wind: number };
  hold: { up: number; right: number };
}

export interface LessonCtx {
  shots: readonly ShotFact[];
  stance: Stance;
  support: Support;
  dial: { elev: number; wind: number };
  cardOpened: boolean;
}

export interface Step {
  text: string;
  how: string;
  done(ctx: LessonCtx, since: number): boolean;
}

export interface Lesson {
  id: string;
  title: string;
  summary: string;
  setup: {
    wind: 'calm' | 'crosswind';
    /** A scope knocked off zero, mrad (+ right, + up): where shots land when aimed at the centre. */
    zeroError?: { x: number; y: number };
    stance?: Stance;
    support?: Support;
  };
  steps: Step[];
}

/** Shots fired since a step began. */
const after = (c: LessonCtx, since: number) => c.shots.slice(since);
const at = (list: readonly ShotFact[], id: string) => list.filter((s) => s.target === id);
const mean = (list: readonly ShotFact[]) => {
  const m = list.filter((s) => s.miss).map((s) => s.miss as { x: number; y: number });
  return m.length ? { x: m.reduce((a, b) => a + b.x, 0) / m.length, y: m.reduce((a, b) => a + b.y, 0) / m.length } : null;
};

export const ZERO_ERROR = { x: -0.8, y: 1.2 };

export const LESSONS: Lesson[] = [
  {
    id: 'zero',
    title: '1. Zero your rifle',
    summary: 'Your scope took a knock. Shoot a group on paper, read where it went, dial it back to the middle.',
    setup: { wind: 'calm', zeroError: ZERO_ERROR, stance: 'prone', support: 'bipod' },
    steps: [
      { text: 'Fire a group of three at the 100 m paper.', how: 'Aim at the middle each time. The shot log says where each one went, in mrad.', done: (c, s) => at(after(c, s), 'paper-100').length >= 3 },
      {
        text: 'Dial the correction.',
        how: 'If the group sits high and left, dial down and right by the same amount (arrow keys, or the pad on phones).',
        done: (c) => Math.abs(c.dial.elev + ZERO_ERROR.y) <= 0.3 && Math.abs(c.dial.wind + ZERO_ERROR.x) <= 0.3,
      },
      {
        text: 'Fire three more: the group should be in the middle.',
        how: 'Same aim, same squeeze. Within half a mrad of the centre counts.',
        done: (c, s) => {
          // The last three shots on paper make the group.
          const g = at(after(c, s), 'paper-100').slice(-3);
          const m = mean(g);
          return g.length >= 3 && !!m && Math.hypot(m.x, m.y) <= 0.5;
        },
      },
    ],
  },
  {
    id: 'positions',
    title: '2. Steadier is better',
    summary: 'Feel the difference a position makes: standing wobbles, prone on a bipod is a rock.',
    setup: { wind: 'calm', stance: 'standing', support: 'none' },
    steps: [
      { text: 'Standing, fire three shots at the 200 m plate.', how: 'Watch how the reticle wanders. Hits or not, three shots.', done: (c, s) => after(c, s).filter((x) => x.target === 'steel-200' && x.stance === 'standing').length >= 3 },
      { text: 'Go prone on a bipod.', how: 'C changes stance, X the support (POS and SUP on phones).', done: (c) => c.stance === 'prone' && (c.support === 'bipod' || c.support === 'bipod-loaded') },
      { text: 'Ring the 300 m plate three times from the bipod.', how: 'Dial or hold the card for 300 m. Break each shot in the bright pause of your breath.', done: (c, s) => after(c, s).filter((x) => x.target === 'steel-300' && x.hit && x.stance === 'prone').length >= 3 },
    ],
  },
  {
    id: 'trigger',
    title: '3. Squeeze, don’t stab',
    summary: 'Most misses are made by the finger. Take up the slack, then let the shot surprise you.',
    setup: { wind: 'calm', stance: 'prone', support: 'bipod' },
    steps: [
      { text: 'Fire three clean breaks at the 100 m paper.', how: 'Hold the button (FIRE) a moment, then release. A quick click is a jerk and the log will say so.', done: (c, s) => after(c, s).filter((x) => x.target === 'paper-100' && x.jerk === 0).length >= 3 },
      { text: 'Break one shot in the natural pause.', how: 'Watch the breath bar: release while it sits in the bright end, after you breathe out.', done: (c, s) => after(c, s).some((x) => x.inPause && x.jerk === 0) },
      { text: 'Ring the 400 m plate twice, without a jerk.', how: 'Dial or hold the card for 400 m.', done: (c, s) => after(c, s).filter((x) => x.target === 'steel-400' && x.hit && x.jerk === 0).length >= 2 },
    ],
  },
  {
    id: 'wind',
    title: '4. Read the wind',
    summary: 'A steady wind blows across the range. Read the flags, use the card, and hold into it.',
    setup: { wind: 'crosswind', stance: 'prone', support: 'bipod' },
    steps: [
      { text: 'Open the range card.', how: 'K (or the BOOK and card buttons). The wind column says how far 1 m/s moves the shot at each range.', done: (c) => c.cardOpened },
      { text: 'Hit the 400 m plate with a wind correction.', how: 'Wind from the left pushes right: hold or dial left. Speed × the card’s wind value = mrad.', done: (c, s) => after(c, s).some((x) => x.target === 'steel-400' && x.hit && Math.abs(x.dial.wind + x.hold.right) >= 0.4) },
      { text: 'Hit the 500 m plate twice.', how: 'More flight time, more drift: correct more.', done: (c, s) => after(c, s).filter((x) => x.target === 'steel-500' && x.hit).length >= 2 },
    ],
  },
];

export class LessonRun {
  step = 0;
  private since = 0;
  constructor(readonly lesson: Lesson) {}

  get finished(): boolean {
    return this.step >= this.lesson.steps.length;
  }

  get current(): Step | null {
    return this.lesson.steps[this.step] ?? null;
  }

  /** Advances through every step the context completes; returns true when something changed. */
  update(ctx: LessonCtx): boolean {
    let moved = false;
    while (!this.finished && (this.current as Step).done(ctx, this.since)) {
      this.step += 1;
      this.since = ctx.shots.length;
      moved = true;
    }
    return moved;
  }
}
