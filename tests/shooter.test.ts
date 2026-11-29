import { allowedStances, BREATH_S, breathCurve, inPause, newBody, setPosition, stepBody, type Stance, type Support } from '../src/body/shooter';

const DT = 1 / 120;

/** A disciplined shooter: breaks one shot at each natural pause; returns the spread of the shots (mrad). */
function groupSize(stance: Stance, support: Support, seed: number, shots = 40): number {
  let b = setPosition(newBody(seed), stance, support);
  for (let i = 0; i < 240; i++) stepBody(b, DT, { holdBreath: false }); // settle in
  const hits: Array<{ x: number; y: number }> = [];
  let wasPause = false;
  let guard = 0;
  while (hits.length < shots && guard++ < 200000) {
    const out = stepBody(b, DT, { holdBreath: false });
    if (out.pause && !wasPause) {
      // Break a little into the pause.
      for (let k = 0; k < 20; k++) stepBody(b, DT, { holdBreath: false });
      const o = stepBody(b, DT, { holdBreath: false });
      hits.push(o.sway);
    }
    wasPause = out.pause;
  }
  const mx = hits.reduce((s, h) => s + h.x, 0) / hits.length;
  const my = hits.reduce((s, h) => s + h.y, 0) / hits.length;
  return Math.sqrt(hits.reduce((s, h) => s + (h.x - mx) ** 2 + (h.y - my) ** 2, 0) / hits.length);
}

describe('shooter body (RW-04, RW-24)', () => {
  it('orders group sizes: bipod prone < pack prone < sitting < sticks < standing (plan part 1.3)', () => {
    for (const seed of [1, 2, 3]) {
      const bipod = groupSize('prone', 'bipod-loaded', seed);
      const pack = groupSize('prone', 'pack', seed);
      const sitting = groupSize('sitting', 'none', seed);
      const sticks = groupSize('standing', 'sticks', seed);
      const standing = groupSize('standing', 'none', seed);
      expect(bipod).toBeLessThan(pack);
      expect(pack).toBeLessThan(sitting);
      expect(sitting).toBeLessThan(sticks);
      expect(sticks).toBeLessThan(standing);
    }
  });

  it('has a natural pause at the end of each exhale, where breathing is still', () => {
    expect(inPause(0.9)).toBe(true);
    expect(inPause(0.2)).toBe(false);
    expect(breathCurve(0.85)).toBe(breathCurve(0.95));
    const b = newBody(1);
    let pauses = 0;
    let was = false;
    for (let i = 0; i < Math.round((BREATH_S * 3) / DT); i++) {
      const p = stepBody(b, DT, { holdBreath: false }).pause;
      if (p && !was) pauses++;
      was = p;
    }
    expect(pauses).toBe(3);
  });

  it('a held breath is steady at first, then shakes and narrows the vision', () => {
    const spread = (from: number, to: number) => {
      const b = setPosition(newBody(4), 'standing', 'sticks');
      for (let i = 0; i < 240; i++) stepBody(b, DT, { holdBreath: false });
      const ys: number[] = [];
      let tunnel = 0;
      for (let i = 0; i < Math.round(to / DT); i++) {
        const o = stepBody(b, DT, { holdBreath: true });
        if (i * DT >= from) ys.push(o.sway.y);
        tunnel = o.tunnel;
      }
      const m = ys.reduce((a, c) => a + c, 0) / ys.length;
      return { sd: Math.sqrt(ys.reduce((a, c) => a + (c - m) ** 2, 0) / ys.length), tunnel };
    };
    const early = spread(0.3, 2.5);
    const late = spread(6, 8.5);
    expect(late.sd).toBeGreaterThan(early.sd * 1.5);
    expect(early.tunnel).toBe(0);
    expect(late.tunnel).toBeGreaterThan(0.5);
  });

  it('pushing the aim away from the natural point adds drift until the body is shifted', () => {
    const b = setPosition(newBody(5), 'prone', 'bipod');
    for (let i = 0; i < 240; i++) stepBody(b, DT, { holdBreath: false });
    stepBody(b, DT, { holdBreath: false, aimMove: { x: 8, y: 0 } });
    expect(Math.hypot(b.npa.x, b.npa.y)).toBeCloseTo(8, 5);
    stepBody(b, DT, { holdBreath: false, shiftBody: true });
    expect(b.npa).toEqual({ x: 0, y: 0 });
  });

  it('a startle raises the pulse, which eases with normal breathing', () => {
    const b = newBody(6);
    stepBody(b, DT, { holdBreath: false, startle: 0.8 });
    const high = b.pulse;
    for (let i = 0; i < 20 / DT; i++) stepBody(b, DT, { holdBreath: false });
    expect(high).toBeGreaterThan(100);
    expect(b.pulse).toBeLessThan(high - 30);
  });

  it('limits stances on slopes and is deterministic', () => {
    expect(allowedStances(0.1)).toContain('prone');
    expect(allowedStances(0.5)).not.toContain('prone');
    const run = () => {
      const b = newBody(9, 'sitting', 'sticks');
      let last = { x: 0, y: 0 };
      for (let i = 0; i < 500; i++) last = stepBody(b, DT, { holdBreath: i > 200 && i < 400 }).sway;
      return last;
    };
    expect(run()).toEqual(run());
  });
});
