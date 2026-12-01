import { RIFLES } from '../src/content/gear';
import { boreFrom, boreOrigin, fireShot, zeroAngle } from '../src/sim/ballistics';
import { Rng } from '../src/sim/rng';
import { BACKSTOP_M, bodyCentre, SAFETY_RADIUS, safetyLock } from '../src/sim/safety';
import { makeTerrain, type Vec3 } from '../src/sim/terrain';

const terrain = makeTerrain(1);
const rifle = RIFLES.heron;
const zero = zeroAngle(rifle, 100);

/** The predicted path the field computes: fired from the eye along the aim, stopped by the ground. */
function predict(eye: Vec3, aim: Vec3) {
  const dir = { x: aim.x - eye.x, y: aim.y - eye.y, z: aim.z - eye.z };
  const r = fireShot({ origin: boreOrigin(eye, dir, rifle), dir: boreFrom(dir, zero, 0), rifle, ground: terrain.heightAt, maxTime: 2.5 });
  return { path: r.path, impact: r.hit === 'ground' ? r.impact : null };
}

/** An independent check, by dense sampling of the path: the property the lock must guarantee. */
function unsafe(eye: Vec3, aim: Vec3, persons: Vec3[], path: Vec3[], impact: Vec3 | null): boolean {
  const pts: Vec3[] = [];
  const all = impact ? [...path, impact] : path;
  for (let k = 1; k < all.length; k++) {
    const a = all[k - 1] as Vec3;
    const b = all[k] as Vec3;
    for (let f = 0; f <= 1; f += 0.05) pts.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f });
  }
  for (const raw of persons) {
    const p = bodyCentre(raw, terrain);
    if (Math.hypot(p.x - aim.x, p.y - aim.y, p.z - aim.z) < SAFETY_RADIUS) return true;
    for (const q of pts) if (Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) < SAFETY_RADIUS - 0.5) return true;
  }
  if (!impact || Math.hypot(impact.x - aim.x, impact.z - aim.z) > BACKSTOP_M) return true;
  void eye;
  return false;
}

describe('person-safety lock (part 4.1, RW-22, RW-41)', () => {
  it('10,000 randomised case scenes: zero unsafe shots allowed, and the lock is not simply "never" (plan gate)', () => {
    const rng = Rng.stream(4242, 'cases');
    let allowed = 0;
    let unsafeAllowed = 0;
    for (let n = 0; n < 10000; n++) {
      const ex = rng.range(-500, 500);
      const ez = rng.range(-500, 500);
      const eye = { x: ex, y: terrain.heightAt(ex, ez) + 1.7, z: ez };
      const ang = rng.range(0, Math.PI * 2);
      const dist = rng.range(40, 450);
      const ax = ex + Math.cos(ang) * dist;
      const az = ez + Math.sin(ang) * dist;
      const aim = { x: ax, y: terrain.heightAt(ax, az) + rng.range(0.3, 1.5), z: az };
      const persons: Vec3[] = [];
      const count = Math.floor(rng.range(0, 5));
      for (let k = 0; k < count; k++) {
        // People near the target, near the line, behind the target, or anywhere.
        const mode = rng.next();
        const f = mode < 0.3 ? 1 + rng.range(0, 0.6) : mode < 0.6 ? rng.range(0.1, 1) : 1;
        const off = mode < 0.6 ? rng.range(-60, 60) : rng.range(-400, 400);
        const px = ex + (ax - ex) * f - Math.sin(ang) * off;
        const pz = ez + (az - ez) * f + Math.cos(ang) * off;
        persons.push({ x: px, y: 0, z: pz });
      }
      const { path, impact } = predict(eye, aim);
      const lock = safetyLock({ aim, path, impact, persons, terrain });
      if (lock.allowed) {
        allowed++;
        if (unsafe(eye, aim, persons, path, impact)) unsafeAllowed++;
      } else expect(lock.reasons.length).toBeGreaterThan(0);
    }
    expect(unsafeAllowed).toBe(0);
    expect(allowed).toBeGreaterThan(500);
  });

  it('refuses a person as the target, and explains every refusal', () => {
    const eye = { x: 0, y: terrain.heightAt(0, 0) + 1.7, z: 0 };
    const person = { x: 0, y: 0, z: -150 };
    const aim = bodyCentre(person, terrain);
    const { path, impact } = predict(eye, aim);
    const lock = safetyLock({ aim, path, impact, persons: [person], terrain });
    expect(lock.allowed).toBe(false);
    expect(lock.reasons[0]).toMatch(/never targets/);
  });
});
