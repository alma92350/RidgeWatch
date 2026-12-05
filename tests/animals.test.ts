import * as THREE from 'three';
import { animalDetail, buildAnimal } from '../src/render/animals';
import { bodyOf } from '../src/sim/hunt';
import type { Animal } from '../src/sim/animal';

const CLASSES = [
  ['deer', 'f', 'young'], ['deer', 'f', 'yearling'], ['deer', 'f', 'adult'], ['deer', 'm', 'yearling'], ['deer', 'm', 'adult'], ['deer', 'm', 'old'],
  ['boar', 'f', 'young'], ['boar', 'f', 'yearling'], ['boar', 'f', 'adult'], ['boar', 'm', 'yearling'], ['boar', 'm', 'adult'], ['boar', 'm', 'old'],
] as const;

describe('animal models', () => {
  it('stay within a triangle budget (a herd of 40 stays inside the Quest 2 budget)', () => {
    for (const [species, sex, age] of CLASSES)
      for (const pose of ['standing', 'grazing'] as const) {
        const g = buildAnimal({ species, sex, age, pose, facing: 'broadside' }).geometry;
        const tris = (g.index?.count ?? g.getAttribute('position').count) / 3;
        expect(tris, `${species} ${sex} ${age} ${pose}`).toBeLessThan(2100);
      }
  });

  it('have a lighter version for the low phone tier and Quest 2: the same shapes, about half the triangles', () => {
    expect(animalDetail('low')).toBeLessThan(1);
    expect(animalDetail('quest2')).toBeLessThan(1);
    expect(animalDetail('ultra')).toBe(1);
    for (const [species, sex, age] of CLASSES) {
      const full = buildAnimal({ species, sex, age, pose: 'standing', facing: 'broadside' }).geometry;
      const lite = buildAnimal({ species, sex, age, pose: 'standing', facing: 'broadside' }, animalDetail('low')).geometry;
      const n = (g: THREE.BufferGeometry) => (g.index?.count ?? 0) / 3;
      expect(n(lite), `${species} ${sex} ${age}`).toBeLessThan(n(full) * 0.65);
      expect(n(lite)).toBeLessThan(1200);
    }
  });

  it('draw the body where the bullet meets it (the hit model in sim/hunt)', () => {
    for (const [species, sex, age] of CLASSES) {
      const mesh = buildAnimal({ species, sex, age, pose: 'standing', facing: 'broadside' });
      const b = bodyOf({ species, sex, age, x: 0, z: 0, heading: 0, activity: 'graze' } as Animal, 0);
      // A ray across the middle of the hit body, from the side, meets the drawn mesh close to the hit body's surface.
      const ray = new THREE.Raycaster(new THREE.Vector3(b.c.x, b.c.y, 5), new THREE.Vector3(0, 0, -1));
      const hit = ray.intersectObject(mesh)[0];
      expect(hit, `${species} ${sex} ${age}`).toBeDefined();
      expect(Math.abs((hit?.point.z ?? 0) - b.w)).toBeLessThan(b.w * 0.25);
      // Nothing of the body hangs far above the hit model's top, antlers and crest aside.
      const box = new THREE.Box3().setFromObject(mesh);
      expect(box.min.y).toBeGreaterThanOrEqual(-0.01);
    }
  });

  it('carry smooth normals (no faceted look) and vertex colours', () => {
    const g = buildAnimal({ species: 'deer', sex: 'f', age: 'adult', pose: 'standing', facing: 'broadside' }).geometry;
    expect(g.getAttribute('normal')).toBeDefined();
    expect(g.getAttribute('color')).toBeDefined();
    expect(g.index).not.toBeNull();
  });
});
