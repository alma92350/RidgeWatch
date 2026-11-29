import { OPTICS } from '../src/content/gear';
import { bucket, coldBoreAverage, recordColdBore, recordHit, rows } from '../src/sim/databook';
import { markSpacing, markValue, mirage, mirageVisible, parallaxError } from '../src/sim/optics';

describe('optics (RW-28)', () => {
  it('first-focal-plane marks are true at every magnification; second-focal-plane only at 10×', () => {
    for (const mag of [4, 8, 10, 16, 20]) expect(markValue(OPTICS.lark, mag)).toBe(1);
    expect(markValue(OPTICS.thrush, 10)).toBe(1);
    expect(markValue(OPTICS.thrush, 20)).toBe(0.5);
    expect(markValue(OPTICS.thrush, 5)).toBe(2);
    // Drawn spacing: the second-focal-plane reticle keeps its size on screen as the lens zooms.
    const lens = (mag: number) => 1050 / mag; // mrad across the lens at this magnification
    expect(markSpacing(OPTICS.thrush, lens(5), 5)).toBeCloseTo(markSpacing(OPTICS.thrush, lens(20), 20), 6);
    expect(markSpacing(OPTICS.lark, lens(20), 20)).toBeCloseTo(4 * markSpacing(OPTICS.lark, lens(5), 5), 6);
  });

  it('parallax vanishes with the focus on the target, and grows the further off it is', () => {
    const eye = { x: 1, y: 0.5 };
    expect(parallaxError(400, 400, eye)).toEqual({ x: 0, y: 0 });
    const near = Math.abs(parallaxError(300, 400, eye).x);
    const far = Math.abs(parallaxError(100, 400, eye).x);
    expect(far).toBeGreaterThan(near);
    expect(near).toBeGreaterThan(0);
  });

  it('mirage shows only with the focus near the target distance, and leans with the wind', () => {
    expect(mirageVisible(400, 420)).toBe(true);
    expect(mirageVisible(200, 420)).toBe(false);
    expect(mirage(3).lean).toBeGreaterThan(0);
    expect(mirage(-3).lean).toBeLessThan(0);
    expect(mirage(0.2).boil).toBe(true);
  });
});

describe('data book (RW-29)', () => {
  it('fills with observed corrections by range, newest wins, hits counted', () => {
    let b = recordHit({}, 'heron', 412, 2.6, 0.4, 1.8, new Date('2027-01-01'));
    b = recordHit(b, 'heron', 395, 2.7, 0.3, 1.2, new Date('2027-01-02'));
    b = recordHit(b, 'heron', 205, 0.7, 0, 0, new Date('2027-01-02'));
    expect(bucket(412)).toBe(400);
    expect(rows(b, 'heron').map((r) => [r.range, r.elev, r.hits])).toEqual([
      [200, 0.7, 1],
      [400, 2.7, 2],
    ]);
    expect(rows(b, 'cairn')).toEqual([]);
  });

  it('remembers cold-bore misses and averages them', () => {
    let b = recordColdBore({}, 'heron', { x: 0.2, y: -0.3 });
    b = recordColdBore(b, 'heron', { x: 0.1, y: -0.2 });
    expect(coldBoreAverage(b, 'heron')).toEqual({ x: 0.15, y: -0.25 });
    expect(coldBoreAverage(b, 'cairn')).toBeNull();
  });
});
