import { RIFLES } from '../src/content/gear';
import { zeroAngle } from '../src/sim/ballistics';
import { teachShot, type TeachInput } from '../src/sim/replay';

const rifle = RIFLES.heron;
const base: TeachInput = {
  eye: { x: 0, y: 100, z: 0 },
  aim: { x: 0, y: 0, z: -1 },
  rifle,
  zero: zeroAngle(rifle, 100),
  hold: { elev: 0, wind: 0 },
  error: { x: 0, y: 0 },
  jerk: 0,
  range: 300,
  zones: { near: 0, mid: 0, far: 0, weighted: 0 },
  pause: true,
  breathHeld: 0,
};

describe('shot replay (RW-45)', () => {
  it('at 300 m with no dial the clean shot goes low, and the ideal hold is up by that much', () => {
    const t = teachShot(base);
    expect(t.offset.up).toBeLessThan(-1);
    expect(t.ideal.elev).toBeCloseTo(-t.offset.up, 6);
    expect(t.drop).toBeGreaterThan(t.ideal.elev);
    expect(t.trigger.grade).toBe('clean');
    expect(t.timing.grade).toBe('in the natural pause');
  });

  it('dialling the ideal hold puts a clean break on the aim point', () => {
    const first = teachShot(base);
    const again = teachShot({ ...base, hold: first.ideal });
    expect(Math.abs(again.offset.up)).toBeLessThan(0.05);
    expect(Math.abs(again.offset.right)).toBeLessThan(0.05);
  });

  it('a crosswind gives a wind hold into it; a jerk moves the actual impact low-left of the clean one', () => {
    const wind = () => ({ x: 4, y: 0, z: 0 });
    const t = teachShot({ ...base, wind, error: { x: -0.45, y: -0.8 }, jerk: 1, pause: false, breathHeld: 8 });
    expect(t.offset.right).toBeGreaterThan(0.1);
    expect(t.ideal.wind).toBeLessThan(0);
    expect(t.actual.up).toBeLessThan(t.offset.up);
    expect(t.actual.right).toBeLessThan(t.offset.right);
    expect(t.trigger.grade).toBe('jerked');
    expect(t.timing.grade).toBe('held too long');
  });

  it('draws the flight from the muzzle to the aim point', () => {
    const t = teachShot(base);
    expect(t.side[0]![0]).toBeLessThan(5);
    expect(t.side.at(-1)![0]).toBeCloseTo(300, 0);
    expect(t.side.length).toBeGreaterThan(10);
  });
});
