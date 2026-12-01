import { senseRate, SENSES, type Animal, type Stimulus } from '../src/sim/animal';
import { detectRate } from '../src/sim/detect';
import { makeRangeTerrain } from '../src/sim/range';
import { makeWind } from '../src/sim/wind';
import { addExposure, benchPaused, coolExposure, EXPOSURE_PAUSE, makeWatcher, stepWatchers, watcherRate, WATCHER_SENSES } from '../src/sim/watchers';

const terrain = makeRangeTerrain(); // flat and open: nothing blocks the line of sight
const eyeAt = (x: number, z: number) => ({ x, y: terrain.heightAt(x, z) + 1.7, z });
const still = (x: number, z: number): Stimulus => ({ eye: eyeAt(x, z), speed: 0.8, posture: 1, glint: false, noises: [] });

describe('watchers (part 4.2, RW-12)', () => {
  it('detect by the same rules as animals: one shared model (plan gate)', () => {
    const wind = makeWind(1, terrain, { speed: 4, toward: 0, gustiness: 0.2, hour: 10 });
    for (const [px, pz] of [[0, 0], [60, -40], [-120, 30], [200, 10]] as const) {
      const a = { x: 0, z: -150, species: 'deer', activity: 'walk', role: 'follower', state: 'unaware' } as unknown as Animal;
      const s = still(px, pz);
      const animal = senseRate(a, s, terrain, wind, 5);
      const shared = detectRate({ x: 0, z: -150, eyeH: 1.3, sense: SENSES.deer, look: 1 }, s, terrain, wind, 5);
      expect(shared).toEqual(animal);
    }
  });

  it('a dog smells you downwind of you and not upwind; a spotter does not see behind him', () => {
    const toward = (ang: number) => makeWind(2, terrain, { speed: 5, toward: ang, gustiness: 0.1, hour: 10 });
    // The air moves toward +x (toward = π/2 in the wind's convention): a dog at +x is downwind of the player.
    const dogDown = makeWatcher(1, 'dog', { x: 200, z: 0 });
    const dogUp = makeWatcher(2, 'dog', { x: -200, z: 0 });
    const w = toward(Math.PI / 2);
    expect(watcherRate(dogDown, { ...still(0, 0), speed: 0 }, terrain, w, 3).scent).toBeGreaterThan(0);
    expect(watcherRate(dogUp, { ...still(0, 0), speed: 0 }, terrain, w, 3).scent).toBe(0);
    const facingAway = makeWatcher(3, 'spotter', { x: 0, z: -200 }, { heading: -Math.PI / 2 });
    const facingYou = makeWatcher(4, 'spotter', { x: 0, z: -200 }, { heading: Math.PI / 2 });
    const calm = makeWind(3, terrain, { speed: 0, toward: 0, gustiness: 0, hour: 10 });
    expect(watcherRate(facingYou, still(0, 0), terrain, calm, 1).sight).toBeGreaterThan(watcherRate(facingAway, still(0, 0), terrain, calm, 1).sight * 4);
  });

  it('a spotter facing you grows sure and reports it; a shot near a camp is heard', () => {
    const calm = makeWind(3, terrain, { speed: 0, toward: 0, gustiness: 0, hour: 10 });
    const w = [makeWatcher(1, 'spotter', { x: 0, z: -180 }, { heading: Math.PI / 2 })];
    const events: ReturnType<typeof stepWatchers> = [];
    for (let i = 0; i < 300 && !events.some((e) => e.kind === 'seen'); i++) events.push(...stepWatchers(w, 0.1, { ...still(0, 0), speed: 1.4 }, terrain, calm, i * 0.1));
    expect(events.map((e) => e.kind)).toContain('suspicious');
    expect(events.map((e) => e.kind)).toContain('seen');
    const shot = stepWatchers([makeWatcher(2, 'patrol', { x: 0, z: -300 })], 0.1, { ...still(0, 0), noises: [{ x: 0, z: 0, loudness: 1 }] }, terrain, calm, 0);
    expect(shot.map((e) => e.kind)).toContain('heard-shot');
  });

  it('patrols and drones move along their loops', () => {
    const p = makeWatcher(1, 'patrol', { x: 0, z: 0 }, { path: [{ x: 0, z: 0 }, { x: 100, z: 0 }, { x: 100, z: 100 }] });
    const calm = makeWind(3, terrain, { speed: 0, toward: 0, gustiness: 0, hour: 10 });
    for (let i = 0; i < 100; i++) stepWatchers([p], 0.5, still(-900, -900), terrain, calm, i);
    expect(Math.hypot(p.x, p.z)).toBeGreaterThan(10);
    expect(WATCHER_SENSES.drone.eyeH).toBeGreaterThan(20);
  });

  it('Exposure rises with being seen and heard, persists, cools with clean work, and pauses the Bench', () => {
    let e = 0;
    e = addExposure(e, [{ kind: 'seen', watcher: 1, label: '' }, { kind: 'heard-shot', watcher: 1, label: '' }, { kind: 'heard-shot', watcher: 2, label: '' }]);
    expect(e).toBe(35);
    e = addExposure(e, [{ kind: 'seen', watcher: 1, label: '' }, { kind: 'seen', watcher: 2, label: '' }]);
    expect(benchPaused(e)).toBe(e >= EXPOSURE_PAUSE);
    expect(benchPaused(85)).toBe(true);
    expect(coolExposure(85, 'clean-case')).toBe(75);
    expect(coolExposure(5, 'season')).toBe(0);
  });
});

describe('the Bench invites on conduct (PRD "How cases open")', () => {
  it('needs clean recent work and low Exposure', async () => {
    const { standing, newBench } = await import('../src/sim/bench');
    const clean = [{ score: 80, violations: [] }, { score: 75, violations: [] }, { score: 70, violations: [] }];
    expect(standing(clean, newBench()).invited).toBe(true);
    expect(standing([{ score: 90, violations: ['unsafe shot'] }, ...clean], newBench()).invited).toBe(false);
    expect(standing(clean, { exposure: 80, cases: {} }).invited).toBe(false);
    expect(standing([{ score: 80, violations: [] }], newBench()).invited).toBe(false);
    expect(standing([{ score: 40, violations: [] }, { score: 50, violations: [] }], newBench()).why).toMatch(/averages/);
  });
});
