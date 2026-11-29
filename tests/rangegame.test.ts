import { aimedTarget, holdOn, missAt } from '../src/game/range';
import { makeRangeTerrain, makeTargets } from '../src/sim/range';

const t = makeRangeTerrain();
const targets = makeTargets(t);
const eye = { x: 0, y: t.heightAt(0, 0) + 0.32, z: 0 };
const toward = (tg: (typeof targets)[number], upMrad = 0, rightMrad = 0) => {
  const d = { x: tg.centre.x - eye.x, y: tg.centre.y - eye.y, z: tg.centre.z - eye.z };
  const yaw = Math.atan2(-d.x, -d.z) - rightMrad / 1000;
  const pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)) + upMrad / 1000;
  return { x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) };
};

describe('range helpers', () => {
  it('finds the aimed target and measures a hold on it', () => {
    const steel = targets.find((x) => x.id === 'steel-400')!;
    expect(aimedTarget(targets, eye, toward(steel, 2.6, 0)).id).toBe('steel-400');
    const h = holdOn(steel, eye, toward(steel, 2.6, -0.4));
    expect(h.up).toBeCloseTo(2.6, 3);
    expect(h.right).toBeCloseTo(-0.4, 3);
  });

  it('measures a miss against the target in mrad', () => {
    const steel = targets.find((x) => x.id === 'steel-400')!;
    const below = { x: steel.centre.x, y: steel.centre.y - 0.4, z: steel.centre.z };
    const m = missAt([eye, { x: below.x * 1.1, y: eye.y + (below.y - eye.y) * 1.1, z: below.z * 1.1 }], steel, eye)!;
    expect(m.y).toBeCloseTo(-1, 1);
  });
});
