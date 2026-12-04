import { describe, expect, it } from 'vitest';
import { compassPoint, headingDeg } from '../src/render/valley';

describe('compass', () => {
  it('reads north along −z and east along +x, as the hints name directions', () => {
    // The view's forward is (−sin yaw, −cos yaw).
    expect(headingDeg(0)).toBeCloseTo(0); // forward −z: north
    expect(headingDeg(-Math.PI / 2)).toBeCloseTo(90); // forward +x: east
    expect(headingDeg(Math.PI)).toBeCloseTo(180); // forward +z: south
    expect(headingDeg(Math.PI / 2)).toBeCloseTo(270); // forward −x: west
    expect(headingDeg(4 * Math.PI + 0.1)).toBeGreaterThanOrEqual(0);
  });
  it('names the eight points', () => {
    expect([0, 44, 90, 135, 180, 225, 270, 314, 359].map(compassPoint)).toEqual(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW', 'N']);
  });
});
