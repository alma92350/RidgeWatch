import { LESSONS, LessonRun, ZERO_ERROR, type LessonCtx, type ShotFact } from '../src/sim/lessons';

const shot = (o: Partial<ShotFact>): ShotFact => ({ target: 'paper-100', range: 100, hit: true, miss: { x: 0, y: 0 }, jerk: 0, inPause: false, stance: 'prone', support: 'bipod', dial: { elev: 0, wind: 0 }, hold: { up: 0, right: 0 }, ...o });
const ctx = (shots: ShotFact[], o: Partial<LessonCtx> = {}): LessonCtx => ({ shots, stance: 'prone', support: 'bipod', dial: { elev: 0, wind: 0 }, cardOpened: false, ...o });
const lesson = (id: string) => new LessonRun(LESSONS.find((l) => l.id === id)!);

describe('academy lessons 1–4 (RW-14)', () => {
  it('zero: a group, the right correction, then a centred group', () => {
    const r = lesson('zero');
    const off = { x: ZERO_ERROR.x, y: ZERO_ERROR.y };
    const shots = [shot({ miss: off }), shot({ miss: off }), shot({ miss: off })];
    r.update(ctx(shots));
    expect(r.step).toBe(1);
    r.update(ctx(shots, { dial: { elev: 0.5, wind: 0 } }));
    expect(r.step).toBe(1); // wrong correction
    const dial = { elev: -ZERO_ERROR.y, wind: -ZERO_ERROR.x };
    r.update(ctx(shots, { dial }));
    expect(r.step).toBe(2);
    shots.push(shot({ miss: { x: 0.9, y: 0 } }), shot({ miss: { x: 0.8, y: 0.1 } }), shot({ miss: { x: 1, y: 0 } }));
    r.update(ctx(shots, { dial }));
    expect(r.finished).toBe(false); // not centred
    shots.push(shot({ miss: { x: -0.2, y: 0.1 } }), shot({ miss: { x: 0.1, y: -0.1 } }), shot({ miss: { x: 0, y: 0 } }));
    r.update(ctx(shots, { dial }));
    expect(r.finished).toBe(true); // the last three are centred
  });

  it('positions: standing shots, then prone on a bipod, then three hits at 300 m', () => {
    const r = lesson('positions');
    const shots = [0, 1, 2].map(() => shot({ target: 'steel-200', hit: false, stance: 'standing', support: 'none' }));
    r.update(ctx(shots, { stance: 'standing', support: 'none' }));
    expect(r.step).toBe(1);
    r.update(ctx(shots, { stance: 'prone', support: 'bipod-loaded' }));
    expect(r.step).toBe(2);
    shots.push(...[0, 1, 2].map(() => shot({ target: 'steel-300', range: 300 })));
    r.update(ctx(shots));
    expect(r.finished).toBe(true);
  });

  it('trigger: jerked shots do not count', () => {
    const r = lesson('trigger');
    const shots = [0, 1, 2].map(() => shot({ jerk: 0.9 }));
    r.update(ctx(shots));
    expect(r.step).toBe(0);
    shots.push(...[0, 1, 2].map(() => shot({})));
    r.update(ctx(shots));
    expect(r.step).toBe(1);
    shots.push(shot({ inPause: true }));
    r.update(ctx(shots));
    expect(r.step).toBe(2);
    shots.push(shot({ target: 'steel-400', range: 400 }), shot({ target: 'steel-400', range: 400, jerk: 1 }), shot({ target: 'steel-400', range: 400 }));
    r.update(ctx(shots));
    expect(r.finished).toBe(true);
  });

  it('wind: card, a 400 m hit with a wind correction, two at 500 m', () => {
    const r = lesson('wind');
    r.update(ctx([]));
    expect(r.step).toBe(0);
    const shots: ShotFact[] = [];
    r.update(ctx(shots, { cardOpened: true }));
    expect(r.step).toBe(1);
    shots.push(shot({ target: 'steel-400', range: 400 })); // no wind correction: lucky, does not count
    r.update(ctx(shots, { cardOpened: true }));
    expect(r.step).toBe(1);
    shots.push(shot({ target: 'steel-400', range: 400, hold: { up: 2.6, right: -0.9 } }));
    r.update(ctx(shots, { cardOpened: true }));
    expect(r.step).toBe(2);
    shots.push(shot({ target: 'steel-500', range: 500 }), shot({ target: 'steel-500', range: 500 }));
    r.update(ctx(shots, { cardOpened: true }));
    expect(r.finished).toBe(true);
  });
});
