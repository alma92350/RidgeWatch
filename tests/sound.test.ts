import { describe, expect, it } from 'vitest';
import { masterGain, MIX } from '../src/ui/sound';

describe('the mix (plan part 7.3)', () => {
  it('maps the volume on a squared curve, clamped', () => {
    expect(masterGain(0)).toBe(0);
    expect(masterGain(100)).toBe(1);
    expect(masterGain(50)).toBeCloseTo(0.25);
    expect(masterGain(-5)).toBe(0);
    expect(masterGain(250)).toBe(1);
  });

  it('keeps the layers in order: the shot over everything, ambience far under the calls', () => {
    expect(MIX.shot).toBeGreaterThan(MIX.thump);
    expect(MIX.shot).toBeGreaterThan(MIX.impactMax);
    expect(MIX.impactMax).toBeGreaterThan(MIX.alarmMax);
    expect(MIX.alarmMax).toBeGreaterThan(MIX.windMax);
    // Birds and crickets are texture: at least 10 dB under an alarm call.
    for (const v of [MIX.bird, MIX.cricket]) expect(20 * Math.log10(MIX.alarmMax / v)).toBeGreaterThan(10);
    // Nothing alone reaches full scale: the limiter catches the sums.
    for (const v of Object.values(MIX)) expect(v).toBeLessThan(1);
  });
});
