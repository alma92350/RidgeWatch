import { describe, expect, it } from 'vitest';
import { aiStep, newAi, type AiInput, type Reliability } from '../src/sim/aispotter';
import { Rng } from '../src/sim/rng';

const target = { id: 3, words: 'adult female deer', dir: 'north-east', solution: { range: 372, upMrad: 1.9, windMrad: -0.6 } };

/** Runs the spotter on one animal for `secs`, with a gust pattern, and returns its calls. */
function run(rel: Exclude<Reliability, 'off'>, seed: number, o: { purist?: boolean; gust?: (t: number) => number; gustiness?: number; secs?: number } = {}) {
  const s = newAi();
  const rng = Rng.stream(seed, 'ballistics');
  const calls: string[] = [];
  for (let t = 0; t < (o.secs ?? 12); t += 0.2) {
    const inp: AiInput = { t, target, gust: o.gust?.(t) ?? 1, gustiness: o.gustiness ?? 0.4, purist: !!o.purist };
    for (const c of aiStep(s, inp, rel, rng)) calls.push(`${c.k}: ${c.text}`);
  }
  return calls;
}

/** The wind hold in a hold call, in mrad (+ right). */
const holdOf = (calls: string[]): number => {
  const m = calls.map((c) => /hold (left|right) (\w+) point (\w+)/.exec(c)).find(Boolean);
  if (!m) return 0;
  const N = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
  return (m[1] === 'left' ? -1 : 1) * (N.indexOf(m[2] as string) + N.indexOf(m[3] as string) / 10);
};

describe('AI spotter (plan part 6.3)', () => {
  it('names the target, then range, then the hold, then sends in a lull', () => {
    const calls = run('steady', 1, { gust: (t) => (t > 7 ? 0.9 : 1) });
    expect(calls[0]).toMatch(/^target: Target: adult female deer, to your north-east/);
    expect(calls[1]).toMatch(/^range: Three-seven-0|^range: Three-(six|seven)-/);
    expect(calls[2]).toMatch(/^hold: Dial up .*hold left/);
    expect(calls.some((c) => c === 'send: Send it.')).toBe(true);
  });
  it('says wait through a gust before sending', () => {
    const calls = run('steady', 2, { gust: (t) => (t > 5 && t < 8 ? 1.4 : 0.9) });
    const wait = calls.indexOf('wait: Wait. Gust.');
    expect(wait).toBeGreaterThan(-1);
    expect(calls.indexOf('send: Send it.')).toBeGreaterThan(wait);
  });
  it('a steady spotter reads the wind close; a shaky one strays, more in gusty air', () => {
    const err = (rel: Exclude<Reliability, 'off'>, gustiness: number) => {
      let sum = 0;
      for (let seed = 0; seed < 200; seed++) sum += Math.abs(holdOf(run(rel, seed, { gustiness, secs: 6 })) - target.solution.windMrad);
      return sum / 200;
    };
    expect(err('steady', 0.4)).toBeLessThan(0.15);
    expect(err('shaky', 0.4)).toBeGreaterThan(err('fair', 0.4));
    expect(err('shaky', 0.8)).toBeGreaterThan(err('shaky', 0.1));
  });
  it('on the purist tier it never reads the wind for the shooter', () => {
    const calls = run('steady', 3, { purist: true });
    expect(calls.some((c) => /Dial (up|down)|[Hh]old (left|right)/.test(c))).toBe(false);
    expect(calls.some((c) => c.includes('Your wind, your dial.'))).toBe(true);
  });
  it('calls the shot: a hit, or a miss with the correction', () => {
    const s = newAi();
    const rng = Rng.stream(4, 'ballistics');
    const miss = aiStep(s, { t: 1, target, gust: 1, gustiness: 0.3, purist: false, shot: { hit: false, off: { x: -0.8, y: -0.5 } } }, 'steady', rng);
    expect(miss[0]?.text).toMatch(/^Miss, low left .*: correct right .*, up /);
    const hit = aiStep(s, { t: 3, target, gust: 1, gustiness: 0.3, purist: false, shot: { hit: true, off: null } }, 'steady', rng);
    expect(hit[0]?.k).toBe('hit');
  });
  it('is seeded: the same outing gives the same calls', () => {
    expect(run('shaky', 9)).toEqual(run('shaky', 9));
  });
});
