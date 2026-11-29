import { RIFLES } from '../src/content/gear';
import { boreFrom, boreOrigin, fireShot, rangeCard, zeroAngle } from '../src/sim/ballistics';
import { collideTargets, makeRangeTerrain, makeTargets } from '../src/sim/range';

const heron = RIFLES.heron;
const flatAt = <T extends { z: number }>(p: T[], d: number) => p.find((q) => -q.z >= d);

describe('ballistics (RW-02)', () => {
  it('replays a shot bit-identically', () => {
    const s = { origin: { x: 0, y: 0, z: 0 }, dir: { x: 0.01, y: 0.002, z: -1 }, rifle: heron, wind: () => ({ x: 2, y: 0, z: 0.5 }) };
    expect(fireShot(s)).toEqual(fireShot(s));
  });

  it('zeroes: the bullet crosses the line of sight at the zero range', () => {
    const z = zeroAngle(heron, 100);
    expect(z).toBeGreaterThan(0);
    expect(z).toBeLessThan(5);
    const r = fireShot({ origin: { x: 0, y: -heron.sightHeight, z: 0 }, dir: boreFrom({ x: 0, y: 0, z: -1 }, z, 0), rifle: heron, maxTime: 0.5 });
    const p = flatAt(r.path, 100);
    expect(Math.abs(p?.y ?? 1)).toBeLessThan(0.02);
  });

  it('builds a range card that falls, drifts and slows with range', () => {
    const card = rangeCard(heron);
    const r100 = card[0]!;
    const r600 = card.at(-1)!;
    expect(Math.abs(r100.elevation)).toBeLessThan(0.05);
    expect(r600.elevation).toBeGreaterThan(card[6]!.elevation); // 400 m
    expect(r600.windPerMs).toBeGreaterThan(card[4]!.windPerMs);
    expect(r600.speed).toBeLessThan(r100.speed);
    expect(r600.spin).toBeGreaterThan(0); // drifts right
    expect(r600.spin).toBeLessThan(0.5); // small
    expect(card.every((c, i) => i === 0 || c.time > card[i - 1]!.time)).toBe(true);
  });

  it('matches its own range card within 1% when you dial the card (plan part 1.1)', () => {
    for (const rifle of [RIFLES.heron, RIFLES.cairn]) {
      const card = rangeCard(rifle);
      const z = zeroAngle(rifle, 100);
      for (const row of card.filter((c) => c.range >= 200)) {
        const r = fireShot({ origin: { x: 0, y: -rifle.sightHeight, z: 0 }, dir: boreFrom({ x: 0, y: 0, z: -1 }, z + row.elevation, 0), rifle: { ...rifle, spinK: 0 }, maxTime: 2.5 });
        const p = flatAt(r.path, row.range)!;
        const dropAtRange = (row.elevation / 1000) * row.range;
        // Path points are 10 ms apart, so allow one point's worth of slope plus 1% of the drop.
        expect(Math.abs(p.y)).toBeLessThan(0.01 * dropAtRange + 0.05);
      }
    }
  });

  it('drops less on a steep shot than its line-of-sight distance suggests (angle)', () => {
    const z = zeroAngle(heron, 100);
    const drift = (deg: number) => {
      const a = (deg * Math.PI) / 180;
      const aim = { x: 0, y: Math.sin(a), z: -Math.cos(a) };
      const r = fireShot({ origin: boreOrigin({ x: 0, y: 0, z: 0 }, aim, heron), dir: boreFrom(aim, z, 0), rifle: heron, maxTime: 1.2 });
      // Distance below the line of sight, measured perpendicular to it, at 400 m along it.
      const p = r.path.find((q) => q.x * aim.x + q.y * aim.y + q.z * aim.z >= 400)!;
      const along = p.x * aim.x + p.y * aim.y + p.z * aim.z;
      return Math.hypot(p.x - aim.x * along, p.y - aim.y * along, p.z - aim.z * along);
    };
    expect(drift(35)).toBeLessThan(drift(0));
  });

  it('hits the steel and the paper on the range, and reports what it hit', () => {
    const t = makeRangeTerrain();
    const targets = makeTargets(t);
    const collide = collideTargets(targets);
    const card = rangeCard(heron);
    const eye = { x: 0, y: t.heightAt(0, 0) + 0.35, z: 0 }; // prone
    for (const tg of targets) {
      const aim = { x: tg.centre.x - eye.x, y: tg.centre.y - eye.y, z: tg.centre.z - eye.z };
      const row = card.reduce((a, b) => (Math.abs(b.range - tg.range) < Math.abs(a.range - tg.range) ? b : a));
      const r = fireShot({ origin: boreOrigin(eye, aim, heron), dir: boreFrom(aim, zeroAngle(heron, 100) + row.elevation, -row.spin), rifle: heron, collide, ground: t.heightAt });
      expect(r.hit).toBe(tg.id);
    }
  });
});
