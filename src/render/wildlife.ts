import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WILD, type Wildlife, type WildKind } from '../sim/wildlife';

/**
 * Other wildlife, greybox (plan parts 5.4–5.5): one instanced mesh per kind, built from a few boxes, facing +X.
 * Wolves grey, bear dark brown, fox russet, hare brown-grey, waterfowl dark with a pale side. About five draw calls.
 */
const COLOURS: Record<WildKind, number> = { wolf: 0x77736c, bear: 0x3b2c22, fox: 0xb0592a, hare: 0x8a7d68, duck: 0x3d4236 };

function shape(kind: WildKind): THREE.BufferGeometry {
  const s = WILD[kind].size;
  const parts: THREE.BufferGeometry[] = [];
  const box = (w: number, h: number, d: number, x: number, y: number, z = 0) => parts.push(new THREE.BoxGeometry(w, h, d).translate(x, y, z));
  if (kind === 'duck') {
    box(s.l, s.h * 0.6, s.l * 0.45, 0, s.h * 0.3);
    box(s.l * 0.3, s.h * 0.45, s.l * 0.25, s.l * 0.4, s.h * 0.7);
  } else {
    const legH = kind === 'hare' ? s.h * 0.3 : s.h * 0.45;
    const bodyH = s.h - legH;
    const w = kind === 'bear' ? s.l * 0.45 : s.l * 0.3;
    box(s.l * 0.75, bodyH, w, 0, legH + bodyH / 2);
    box(s.l * 0.25, bodyH * 0.7, w * 0.8, s.l * 0.45, legH + bodyH * 0.85); // head
    for (const [x, z] of [[-0.28, -0.3], [-0.28, 0.3], [0.28, -0.3], [0.28, 0.3]] as const) box(s.l * 0.1, legH, s.l * 0.1, s.l * x, legH / 2, w * z);
    if (kind === 'fox' || kind === 'wolf') box(s.l * 0.35, bodyH * 0.25, w * 0.35, -s.l * 0.52, legH + bodyH * 0.6); // tail
    if (kind === 'hare') box(s.l * 0.06, s.h * 0.35, s.l * 0.06, s.l * 0.5, s.h * 1.05); // ears
  }
  return mergeGeometries(parts) as THREE.BufferGeometry;
}

export class WildView {
  readonly group = new THREE.Group();
  private readonly meshes = new Map<WildKind, THREE.InstancedMesh>();
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();

  constructor(w: Wildlife) {
    const counts = new Map<WildKind, number>();
    for (const a of w.list) counts.set(a.kind, (counts.get(a.kind) ?? 0) + 1);
    for (const [kind, n] of counts) {
      const mesh = new THREE.InstancedMesh(shape(kind), new THREE.MeshLambertMaterial({ color: COLOURS[kind] }), n);
      this.meshes.set(kind, mesh);
      this.group.add(mesh);
    }
  }

  update(w: Wildlife, heightAt: (x: number, z: number) => number, water: number | null, t: number): void {
    const used = new Map<WildKind, number>();
    for (const a of w.list) {
      const mesh = this.meshes.get(a.kind);
      if (!mesh || !a.alive) continue;
      const i = used.get(a.kind) ?? 0;
      used.set(a.kind, i + 1);
      let y = a.kind === 'duck' && water !== null ? Math.max(water, heightAt(a.x, a.z)) : heightAt(a.x, a.z);
      if (a.fleeing && a.kind === 'duck') y += 2 + Math.sin(t * 9 + a.id) * 0.2; // flying off low
      else if (a.fleeing) y += Math.abs(Math.sin(t * 10 + a.id)) * 0.25;
      this.e.set(0, -a.heading, 0, 'YXZ');
      this.q.setFromEuler(this.e);
      this.m.compose(new THREE.Vector3(a.x, y, a.z), this.q, new THREE.Vector3(1, 1, 1));
      mesh.setMatrixAt(i, this.m);
    }
    for (const [k, mesh] of this.meshes) {
      mesh.count = used.get(k) ?? 0;
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.count) mesh.computeBoundingSphere();
    }
  }

  dispose(): void {
    for (const mesh of this.meshes.values()) mesh.geometry.dispose();
  }
}
