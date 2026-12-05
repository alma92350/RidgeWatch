import * as THREE from 'three';
import type { Animal, Herd } from '../sim/animal';
import { buildAnimal } from './animals';
import { BED_SQUASH } from '../sim/hunt';

/**
 * Herd rendering (plan part 2.2, ADR-03): one instanced mesh per class (species × sex × age; old females share
 * the adult female's shape, young share one shape), so a whole herd costs at most 12 draw calls. Poses come
 * from each animal's transform: a bob when walking, a bound when fleeing, a lowered body when bedded, a
 * slight dip when grazing. Greybox shapes; skinned and vertex-animated models replace them in the art pass.
 */
export const classKey = (a: Pick<Animal, 'species' | 'sex' | 'age'>): string => {
  if (a.age === 'young') return `${a.species}-young`;
  const age = a.sex === 'f' && a.age === 'old' ? 'adult' : a.age;
  return `${a.species}-${a.sex}-${age}`;
};

export class HerdView {
  readonly group = new THREE.Group();
  private readonly meshes = new Map<string, THREE.InstancedMesh>();
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();

  constructor(herd: Herd, detail = 1) {
    const counts = new Map<string, { n: number; a: Animal }>();
    for (const a of herd.animals) {
      const k = classKey(a);
      const c = counts.get(k);
      counts.set(k, { n: (c?.n ?? 0) + 1, a: c?.a ?? a });
    }
    for (const [k, { n, a }] of counts) {
      const src = buildAnimal({ species: a.species, sex: a.age === 'young' ? 'f' : a.sex, age: a.age === 'old' && a.sex === 'f' ? 'adult' : a.age, pose: 'standing', facing: 'broadside' }, detail);
      const mesh = new THREE.InstancedMesh(src.geometry, src.material, n);
      // Culled as a whole by a bounding sphere refreshed each frame: off-screen classes cost no draw call.
      this.meshes.set(k, mesh);
      this.group.add(mesh);
    }
  }

  get drawCalls(): number {
    return this.meshes.size;
  }

  update(herd: Herd, heightAt: (x: number, z: number) => number, t: number): void {
    const used = new Map<string, number>();
    for (const a of herd.animals) {
      const k = classKey(a);
      const mesh = this.meshes.get(k);
      if (!mesh) continue;
      const i = used.get(k) ?? 0;
      used.set(k, i + 1);
      let y = heightAt(a.x, a.z);
      let sy = 1;
      let pitch = 0;
      const phase = t * 7 + a.id * 1.3;
      if (a.activity === 'walk') y += Math.abs(Math.sin(phase)) * 0.04;
      else if (a.activity === 'flee') y += Math.abs(Math.sin(phase * 1.6)) * 0.35;
      else if (a.activity === 'bed' || !a.alive) {
        sy = BED_SQUASH;
        y -= 0.05;
      } else if (a.activity === 'graze') pitch = -0.08;
      // The model faces +X; rotation.y = −heading points it along (cos h, sin h).
      this.e.set(0, -a.heading, pitch, 'YXZ');
      this.q.setFromEuler(this.e);
      this.m.compose(new THREE.Vector3(a.x, y, a.z), this.q, new THREE.Vector3(1, sy, 1));
      mesh.setMatrixAt(i, this.m);
    }
    for (const [k, mesh] of this.meshes) {
      mesh.count = used.get(k) ?? 0;
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.count > 0) mesh.computeBoundingSphere();
    }
  }
}
