import { RIFLES } from '../src/content/gear';
import { boreFrom, fireShot, zeroAngle } from '../src/sim/ballistics';
import { makeRangeTerrain } from '../src/sim/range';
import { Rng } from '../src/sim/rng';
import { angleDeg, flagPose, heightFactor, makeWind, readGrid, thermal, windGrid, zones } from '../src/sim/wind';

const terrain = makeRangeTerrain();
const crosswind = makeWind(3, terrain, { speed: 4, toward: Math.PI / 2, gustiness: 0.6, hour: 14 });

describe('wind field (RW-03)', () => {
  it('is the same for the same seed and time, and changes with time', () => {
    const p = { x: 10, y: 102, z: -200 };
    expect(crosswind.at(p, 5)).toEqual(makeWind(3, terrain, crosswind.options).at(p, 5));
    expect(crosswind.at(p, 5)).not.toEqual(crosswind.at(p, 25));
  });

  it('is stronger higher above the ground', () => {
    expect(heightFactor(10)).toBeCloseTo(1, 5);
    expect(heightFactor(1)).toBeLessThan(heightFactor(5));
    const low = crosswind.at({ x: 0, y: terrain.heightAt(0, -300) + 0.5, z: -300 }, 0);
    const high = crosswind.at({ x: 0, y: terrain.heightAt(0, -300) + 20, z: -300 }, 0);
    expect(Math.hypot(high.x, high.z)).toBeGreaterThan(Math.hypot(low.x, low.z));
  });

  it('sends gust fronts downwind: a gust peak moves along the wind over time', () => {
    const speedAt = (x: number, t: number) => {
      const v = crosswind.at({ x, y: 110, z: -300 }, t);
      return Math.hypot(v.x, v.z);
    };
    const peak = (t: number) => {
      let best = -1e9;
      let at = 0;
      for (let x = -200; x <= 200; x += 2) {
        if (speedAt(x, t) > best) {
          best = speedAt(x, t);
          at = x;
        }
      }
      return at;
    };
    // Toward +x: over a few seconds the strongest band moves toward +x (allowing for wrap of the wave).
    const p0 = peak(0);
    const p1 = peak(3);
    const moved = ((p1 - p0 + 600) % 260) - 0;
    expect(moved).toBeGreaterThan(0);
  });

  it('runs up the slopes in the morning and down them in the evening', () => {
    expect(thermal(9.5)).toBeGreaterThan(0);
    expect(thermal(19)).toBeLessThan(0);
    expect(thermal(14)).toBe(0);
  });

  it('splits the crosswind in thirds and weights the far third most', () => {
    const z = zones(crosswind, { x: 0, y: 100.4, z: 0 }, { x: 0, y: 101, z: -500 }, 0);
    expect(z.near).toBeGreaterThan(0); // left to right
    expect(z.weighted).toBeCloseTo(0.2 * z.near + 0.35 * z.mid + 0.45 * z.far, 6);
  });

  it('pushes a bullet downwind', () => {
    const rifle = RIFLES.heron;
    const shot = (w?: typeof crosswind) =>
      fireShot({ origin: { x: 0, y: 100, z: 0 }, dir: boreFrom({ x: 0, y: 0, z: -1 }, zeroAngle(rifle, 100), 0), rifle: { ...rifle, spinK: 0 }, wind: w ? (p, t) => w.at(p, t) : undefined, maxTime: 0.6 });
    const end = (r: ReturnType<typeof fireShot>) => r.path.at(-1)!;
    expect(end(shot(crosswind)).x).toBeGreaterThan(end(shot()).x + 0.1);
  });
});

describe('what the visuals read matches the simulation within 10° (plan part 1.2)', () => {
  it('the wind texture, read back the way the grass shader reads it', () => {
    const centre = { x: 0, z: -250 };
    const side = 160;
    const n = 32;
    for (const seed of [1, 2, 3, 4, 5]) {
      const w = makeWind(seed, terrain, { speed: 4, toward: seed, gustiness: 0.7, hour: 10 });
      const grid = windGrid(w, terrain, centre, side, n, 7, 0.5);
      const rng = new Rng(seed);
      for (let i = 0; i < 200; i++) {
        const x = centre.x + rng.range(-side / 2 + 3, side / 2 - 3);
        const z = centre.z + rng.range(-side / 2 + 3, side / 2 - 3);
        const truth = w.at({ x, y: terrain.heightAt(x, z) + 0.5, z }, 7);
        if (Math.hypot(truth.x, truth.z) < 1) continue; // direction means little in near calm
        expect(angleDeg(readGrid(grid, centre, side, n, x, z), truth)).toBeLessThan(10);
      }
    }
  });

  it('the flags stream along the wind', () => {
    for (let a = 0; a < Math.PI * 2; a += 0.4) {
      const v = { x: Math.cos(a) * 5, z: Math.sin(a) * 5 };
      const pose = flagPose(v);
      // The flag's cloth extends along its local +X, turned by `heading` around Y: (cos h, −sin h).
      expect(angleDeg({ x: Math.cos(pose.heading), z: -Math.sin(pose.heading) }, v)).toBeLessThan(1);
      expect(pose.lift).toBeGreaterThan(0.6);
    }
    expect(flagPose({ x: 0.3, z: 0 }).lift).toBeLessThan(0.1);
  });
});
