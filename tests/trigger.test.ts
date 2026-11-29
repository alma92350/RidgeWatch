import { RIFLES } from '../src/content/gear';
import { CLEAN_S, impactSeen, JERK_ERROR, newTrigger, recoilFactor, recoilOffset, squeeze } from '../src/body/trigger';
import { rangeCard } from '../src/sim/ballistics';

const DT = 1 / 120;

/** Presses for `holdS` seconds, then releases; returns the break. */
function pressRelease(holdS: number, motion = 0) {
  const s = newTrigger();
  for (let t = 0; t < holdS; t += DT) expect(squeeze(s, DT, { down: true, aimMotion: motion })).toBeNull();
  return squeeze(s, DT, { down: false, aimMotion: motion });
}

describe('trigger (RW-25)', () => {
  it('a squeeze held past the slack breaks clean; a stab is a jerk low-left by a known amount (plan part 1.4)', () => {
    const clean = pressRelease(0.4)!;
    expect(clean.jerk).toBe(0);
    expect(clean.error).toEqual({ x: -0, y: -0 });
    const stab = pressRelease(DT)!;
    expect(stab.jerk).toBeGreaterThan(0.9);
    expect(stab.error.x).toBeCloseTo(JERK_ERROR.x * stab.jerk, 6);
    expect(stab.error.y).toBeCloseTo(JERK_ERROR.y * stab.jerk, 6);
    const half = pressRelease(CLEAN_S / 2)!;
    expect(half.jerk).toBeGreaterThan(0.3);
    expect(half.jerk).toBeLessThan(0.7);
  });

  it('shifts the group of jerked shots by the same amount every time', () => {
    const a = pressRelease(DT)!;
    const b = pressRelease(DT)!;
    expect(a.error).toEqual(b.error);
  });

  it('moving the aim at the break adds error', () => {
    expect(Math.hypot(pressRelease(0.4, 0.5)!.error.x, pressRelease(0.4, 0.5)!.error.y)).toBeGreaterThan(0.3);
  });

  it('an analogue trigger breaks at 95%, and a fast pull is a jerk', () => {
    const pull = (seconds: number) => {
      const s = newTrigger();
      squeeze(s, DT, { down: false, analog: 0, aimMotion: 0 });
      const steps = Math.max(1, Math.round(seconds / DT));
      let br = null;
      for (let i = 1; i <= steps && !br; i++) br = squeeze(s, DT, { down: false, analog: 0.4 + (0.6 * i) / steps, aimMotion: 0 });
      return br;
    };
    expect(pull(0.5)!.jerk).toBe(0);
    expect(pull(DT)!.jerk).toBeGreaterThan(0.8);
  });
});

describe('recoil and follow-through (RW-26)', () => {
  it('jumps up and settles back, faster from a better position', () => {
    expect(recoilOffset(0.04, 9, 0.6).up).toBeCloseTo(9, 5);
    expect(recoilOffset(1.5, 9, 0.6).up).toBeLessThan(0.05);
    const bipod = recoilFactor('prone', 'bipod-loaded');
    const standing = recoilFactor('standing', 'none');
    expect(bipod.kick).toBeLessThan(standing.kick);
    expect(bipod.settle).toBeLessThan(standing.settle);
  });

  it('a held follow-through always shows the impact, at every range, for both rifles and every position (plan part 1.4)', () => {
    for (const rifle of [RIFLES.heron, RIFLES.cairn]) {
      for (const row of rangeCard(rifle)) {
        for (const [st, su] of [['prone', 'bipod-loaded'], ['prone', 'none'], ['sitting', 'none'], ['standing', 'sticks'], ['standing', 'none']] as const) {
          const f = recoilFactor(st, su);
          // Back within 1 mrad of the aim while the impact mark still shows.
          expect(impactSeen(row.time, rifle.recoil.kick * f.kick, rifle.recoil.settle * f.settle, 1)).toBe(true);
        }
      }
    }
  });
});
