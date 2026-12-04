import { describe, expect, it } from 'vitest';
import { DEFAULT_COMFORT, EASY_COMFORT, easierAim, newBody, stepBody, type Comfort } from '../src/body/shooter';

/** RMS sway over a minute of normal breathing, and how long a held breath stays steady. */
function measure(comfort?: Comfort): { rms: number; steadyFor: number } {
  const b = newBody(11, 'standing', 'none');
  const dt = 1 / 60;
  let sum = 0;
  let n = 0;
  for (let t = 0; t < 60; t += dt) {
    const o = stepBody(b, dt, { holdBreath: false, comfort });
    if (t > 5) {
      sum += o.sway.x ** 2 + o.sway.y ** 2;
      n++;
    }
  }
  let steadyFor = 0;
  for (let t = 0; t < 10; t += dt) {
    const o = stepBody(b, dt, { holdBreath: true, comfort });
    if (o.tunnel > 0) break;
    steadyFor = t;
  }
  return { rms: Math.sqrt(sum / n), steadyFor };
}

describe('comfort settings on the aim (plan part 7.4)', () => {
  it('the standard settings change nothing', () => {
    const a = measure();
    const b = measure(DEFAULT_COMFORT);
    expect(b.rms).toBe(a.rms);
    expect(b.steadyFor).toBe(a.steadyFor);
  });

  it('half the sway halves it, and a 6 s hold stays steady about twice as long', () => {
    const std = measure(DEFAULT_COMFORT);
    const easy = measure(EASY_COMFORT);
    expect(easy.rms / std.rms).toBeCloseTo(0.5, 1);
    expect(std.steadyFor).toBeGreaterThan(2.9);
    expect(std.steadyFor).toBeLessThan(3.1);
    expect(easy.steadyFor).toBeGreaterThan(5.9);
  });

  it('values outside the ranges are clamped', () => {
    expect(measure({ sway: 0.1, hold: 60 }).rms).toBeCloseTo(measure(EASY_COMFORT).rms, 5);
    expect(measure({ sway: 3, hold: 1 }).rms).toBeCloseTo(measure(DEFAULT_COMFORT).rms, 5);
  });

  it('knows when the aim was made easier (for the Daily Contract code)', () => {
    expect(easierAim(undefined)).toBe(false);
    expect(easierAim(DEFAULT_COMFORT)).toBe(false);
    expect(easierAim({ sway: 0.9, hold: 3 })).toBe(true);
    expect(easierAim({ sway: 1, hold: 4 })).toBe(true);
  });
});
