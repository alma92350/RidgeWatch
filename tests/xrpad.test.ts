import { describe, expect, it } from 'vitest';
import { eyeBox, restFor, stanceFromHead, XrPadReader, type PadSnapshot } from '../src/ui/xrpad';

const pad = (o: { trigger?: number; grip?: number; a?: boolean; b?: boolean; x?: number; y?: number } = {}): PadSnapshot => ({
  axes: [0, 0, o.x ?? 0, o.y ?? 0],
  buttons: [
    { pressed: (o.trigger ?? 0) > 0.5, value: o.trigger ?? 0 },
    { pressed: (o.grip ?? 0) > 0.5, value: o.grip ?? 0 },
    { pressed: false, value: 0 },
    { pressed: false, value: 0 },
    { pressed: !!o.a, value: o.a ? 1 : 0 },
    { pressed: !!o.b, value: o.b ? 1 : 0 },
  ],
});

describe('Quest controls (plan part 6.4)', () => {
  it('breaks the trigger at 0.6 and resets below 0.35', () => {
    const r = new XrPadReader();
    expect(r.read(pad(), pad({ trigger: 0.5 })).trigger).toBe(false);
    expect(r.read(pad(), pad({ trigger: 0.7 })).trigger).toBe(true);
    expect(r.read(pad(), pad({ trigger: 0.45 })).trigger).toBe(true);
    expect(r.read(pad(), pad({ trigger: 0.2 })).trigger).toBe(false);
  });
  it('teleports when the left stick comes back after aiming forward', () => {
    const r = new XrPadReader();
    expect(r.read(pad({ y: -0.9 }), pad()).teleportAim).toBe(true);
    expect(r.read(pad({ y: -0.4 }), pad()).teleportAim).toBe(true);
    const back = r.read(pad({ y: 0 }), pad());
    expect(back.teleport).toBe(true);
    expect(r.read(pad(), pad()).teleport).toBe(false);
  });
  it('snap-turns once per flick and zooms while the right stick is held', () => {
    const r = new XrPadReader();
    expect(r.read(pad(), pad({ x: 0.9 })).turn).toBe(1);
    expect(r.read(pad(), pad({ x: 0.9 })).turn).toBe(0);
    r.read(pad(), pad());
    expect(r.read(pad(), pad({ x: -0.9 })).turn).toBe(-1);
    expect(r.read(pad(), pad({ y: -0.8 })).zoom).toBeCloseTo(0.8);
  });
  it('dials with Y / X and the wind with the left grip and a flick; buttons fire once', () => {
    const r = new XrPadReader();
    expect(r.read(pad({ b: true }), pad()).dialUp).toBe(true);
    expect(r.read(pad({ b: true }), pad()).dialUp).toBe(false);
    expect(r.read(pad({ a: true }), pad()).dialDown).toBe(true);
    expect(r.read(pad({ grip: 1, x: 0.9 }), pad()).dialRight).toBe(true);
    expect(r.read(pad({ grip: 1, x: 0.9 }), pad()).dialRight).toBe(false);
    expect(r.read(pad({ trigger: 1 }), pad()).context).toBe(true);
    expect(r.read(pad(), pad({ grip: 1 })).breath).toBe(true);
    expect(r.read(pad(), pad({ a: true })).dog).toBe(true);
    expect(r.read(pad(), pad({ b: true })).dialZero).toBe(true);
  });
  it('reads the stance from the head, the rest from the fore-end, and the eye box from the eye', () => {
    expect(stanceFromHead(1.65)).toBe('standing');
    expect(stanceFromHead(1.0)).toBe('kneeling');
    expect(stanceFromHead(0.6)).toBe('sitting');
    expect(stanceFromHead(0.3)).toBe('prone');
    expect(restFor('standing', 1.3, true)).toBe('tree');
    expect(restFor('prone', 0.2, false)).toBe('pack');
    expect(restFor('sitting', 0.2, true)).toBe('none');
    expect(eyeBox(0.08, 0)).toBe(1);
    expect(eyeBox(0.08, 0.03)).toBeLessThan(0.6);
    expect(eyeBox(0.08, 0.05)).toBe(0);
    expect(eyeBox(0.4, 0)).toBe(0);
    expect(eyeBox(0.18, 0)).toBeGreaterThan(0);
  });
});

describe('Quest tiers (plan part 6.4)', () => {
  it('picks the tier from the headset browser and keeps the PRD budgets', async () => {
    const { questTier, TIERS, XR_SETTINGS } = await import('../src/render/tiers');
    expect(questTier('Mozilla/5.0 (X11; Linux x86_64; Quest 3) OculusBrowser/33.0')).toBe('quest3');
    expect(questTier('Mozilla/5.0 (X11; Linux x86_64; Quest 3S) OculusBrowser/33.0')).toBe('quest3');
    expect(questTier('Mozilla/5.0 (X11; Linux x86_64; Quest 2) OculusBrowser/33.0')).toBe('quest2');
    expect(TIERS.quest2.budget).toEqual({ drawCalls: 80, triangles: 250_000 });
    expect(TIERS.quest3.budget).toEqual({ drawCalls: 120, triangles: 500_000 });
    expect([TIERS.quest2.lensSize, TIERS.quest3.lensSize]).toEqual([512, 768]);
    expect(XR_SETTINGS.quest2.foveation).toBeGreaterThan(XR_SETTINGS.quest3.foveation);
  });
});
