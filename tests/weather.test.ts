import { describe, expect, it } from 'vitest';
import { CONDITIONS, forecast, makeWeather, normalizeConditions, weatherFor } from '../src/sim/weather';
import { RIFLES } from '../src/content/gear';
import { fireShot, zeroAngle, boreFrom } from '../src/sim/ballistics';
import { detectRate } from '../src/sim/detect';
import { makeWind } from '../src/sim/wind';
import type { Terrain } from '../src/sim/terrain';
import { cleanShotCheck } from '../src/sim/hunt';
import { spawnHerd } from '../src/sim/animal';
import { stepBody, newBody } from '../src/body/shooter';

const flat: Terrain = { size: 2048, heightAt: () => 50, slopeAt: () => 0 } as unknown as Terrain;

describe('weather and night (part 5.7, RW-51)', () => {
  it('a forecast is seeded and follows the season: autumn is wetter than summer, winter is cold', () => {
    expect(forecast(11, 'autumn')).toEqual(forecast(11, 'autumn'));
    const wet = (s: 'autumn' | 'summer') => Array.from({ length: 400 }, (_, i) => forecast(i, s)).filter((w) => w.sky === 'rain' || w.sky === 'snow').length;
    expect(wet('autumn')).toBeGreaterThan(wet('summer'));
    const winter = Array.from({ length: 100 }, (_, i) => forecast(i, 'winter'));
    expect(winter.reduce((t, w) => t + w.temp, 0) / 100).toBeLessThan(2);
    expect(winter.some((w) => w.sky === 'snow')).toBe(true);
    expect(winter.some((w) => w.sky === 'rain' && w.temp <= 1)).toBe(false);
  });

  it('rain masks footsteps, fog and night hide the outline, cold numbs the hands', () => {
    const rain = makeWeather('rain', false, 6);
    const fog = makeWeather('fog', false, 8);
    const night = makeWeather('clear', true, 4);
    const clear = makeWeather('clear', false, 15);
    expect(rain.hearMul).toBeLessThan(1);
    expect(fog.sightMul).toBeLessThan(0.6);
    expect(night.sightMul).toBeLessThan(0.6);
    expect(clear.cold).toBe(0);
    expect(makeWeather('snow', false, -8).cold).toBeGreaterThan(0.7);
    expect(clear.mvFactor).toBe(1);
    for (const c of Object.keys(CONDITIONS)) expect(weatherFor(c as keyof typeof CONDITIONS, 3, 'autumn').label.length).toBeGreaterThan(0);
    expect(weatherFor('night', 3, 'autumn').night).toBe(true);
    expect(weatherFor('snow', 3, 'summer').temp).toBeLessThanOrEqual(-1);
    expect(normalizeConditions('hail')).toBe('dawn');
    expect(normalizeConditions('night')).toBe('night');
  });

  it('animals see the player less in fog and at night (the shared detection model)', () => {
    const wind = makeWind(1, flat, { speed: 0.1, toward: 0, gustiness: 0, hour: 12 });
    const seen = { eye: { x: 1000, y: 51.7, z: 1000 }, speed: 1.4, posture: 1, glint: false };
    const o = { x: 1100, z: 1000, eyeH: 1.3, sense: { sight: 1, sightRange: 330, hearing: 1, smell: 0, smellRange: 1 }, look: 1 };
    const base = detectRate(o, seen, flat, wind, 0).sight;
    expect(base).toBeGreaterThan(0);
    expect(detectRate(o, { ...seen, sightMul: makeWeather('fog', false, 8).sightMul }, flat, wind, 0).sight).toBeLessThan(base * 0.6);
  });

  it('a cold cartridge strikes low at long range; cold hands sway more', () => {
    const rifle = RIFLES.heron;
    const z = zeroAngle(rifle, 100);
    const shot = (mv: number) => fireShot({ origin: { x: 0, y: 100, z: 0 }, dir: boreFrom({ x: 1, y: 0, z: 0 }, z, 0), rifle: { ...rifle, muzzleVelocity: rifle.muzzleVelocity * mv }, collide: (a, b) => (a.x <= 400 && b.x >= 400 ? { f: (400 - a.x) / (b.x - a.x), id: 'plane' } : null), maxTime: 2 });
    const warm = shot(1).impact?.y ?? 0;
    const cold = shot(makeWeather('snow', false, -10).mvFactor).impact?.y ?? 0;
    expect(warm - cold).toBeGreaterThan(0.03); // centimetres low at 400 m
    expect(warm - cold).toBeLessThan(0.4);
    const sway = (cold: number) => {
      const b = newBody(7, 'prone', 'bipod');
      let m = 0;
      for (let i = 0; i < 600; i++) {
        const out = stepBody(b, 1 / 60, { holdBreath: false, cold });
        m = Math.max(m, Math.hypot(out.sway.x, out.sway.y));
      }
      return m;
    };
    expect(sway(1)).toBeGreaterThan(sway(0) * 1.2);
  });

  it('at night boar may be taken under the night order; deer never', () => {
    const herd = spawnHerd(5, flat, { x: 1000, z: 1000 }, { deerGroups: 1, boarGroups: 1, solitary: 0 }, 22.5, null);
    const deer = herd.animals.find((a) => a.species === 'deer');
    const boar = herd.animals.find((a) => a.species === 'boar');
    if (!deer || !boar) throw new Error('herd');
    const check = (target: typeof deer, nightOrder: boolean) => cleanShotCheck({ eye: { x: target.x - 120, y: 51.7, z: target.z }, target, others: [target], terrain: flat, stance: 'prone', support: 'bipod', hour: 22.5, nightOrder });
    expect(check(boar, false).issues).toContain('outside legal light');
    expect(check(boar, true).issues).not.toContain('outside legal light');
    expect(check(deer, true).issues).toContain('deer are never shot at night');
    expect(check(deer, true).violation).toBe(true);
  });
});
