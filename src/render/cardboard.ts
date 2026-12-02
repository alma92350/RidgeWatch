import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CARD, type CardTarget } from '../sim/course';

/**
 * Cardboard silhouettes on stakes for the field course: one merged board per target (body, head, legs,
 * stakes), a white vitals ring on both faces, and the shot holes, all instanced. About two draw calls a target.
 */
const BOARD = new THREE.MeshLambertMaterial({ color: 0xb08a5a });
const RING = new THREE.MeshBasicMaterial({ color: 0xf4f1e6, side: THREE.DoubleSide });
const HOLE = new THREE.MeshBasicMaterial({ color: 0x101010, side: THREE.DoubleSide });
const T = 0.025; // board thickness

function boardGeometry(t: CardTarget): THREE.BufferGeometry {
  const s = CARD[t.kind];
  const parts: THREE.BufferGeometry[] = [];
  const box = (u0: number, u1: number, v0: number, v1: number) => parts.push(new THREE.BoxGeometry(u1 - u0, v1 - v0, T).translate((u0 + u1) / 2, (v0 + v1) / 2, 0));
  box(s.body.u0, s.body.u1, s.body.v0, s.body.v1);
  box(s.head.u0, s.head.u1, s.head.v0, s.head.v1);
  const legW = t.kind === 'deer' ? 0.08 : 0.1;
  for (const u of [s.body.u0 + 0.15, s.body.u0 + 0.3, s.body.u1 - 0.3, s.body.u1 - 0.15]) box(u - legW / 2, u + legW / 2, 0, s.body.v0);
  // Stakes behind the board.
  for (const u of [s.body.u0 + 0.2, s.body.u1 - 0.2]) parts.push(new THREE.BoxGeometry(0.04, s.body.v0 + 0.3, 0.04).translate(u, (s.body.v0 + 0.3) / 2, -0.05));
  return mergeGeometries(parts) as THREE.BufferGeometry;
}

export class CardboardView {
  readonly group = new THREE.Group();
  private readonly holes: THREE.InstancedMesh;
  private readonly frames = new Map<number, THREE.Object3D>();
  private nHoles = 0;
  private readonly m = new THREE.Matrix4();

  constructor(targets: CardTarget[], heightAt: (x: number, z: number) => number) {
    for (const t of targets) {
      const s = CARD[t.kind];
      const frame = new THREE.Group();
      // Board coordinates: u along +X, v up +Y, the board's normal along +Z; turned so +X points along the heading.
      frame.position.set(t.x, heightAt(t.x, t.z), t.z);
      frame.rotation.y = -t.heading;
      frame.add(new THREE.Mesh(boardGeometry(t), BOARD));
      const ring = new THREE.Mesh(new THREE.RingGeometry(s.vitals.r - 0.025, s.vitals.r, 24), RING);
      ring.position.set(s.vitals.u, s.vitals.v, 0);
      const back = ring.clone();
      ring.position.z = T / 2 + 0.002;
      back.position.z = -T / 2 - 0.002;
      frame.add(ring, back);
      frame.updateMatrixWorld(true);
      this.frames.set(t.id, frame);
      this.group.add(frame);
    }
    this.holes = new THREE.InstancedMesh(new THREE.CircleGeometry(0.02, 8), HOLE, 200);
    this.holes.count = 0;
    this.holes.frustumCulled = false;
    this.group.add(this.holes);
  }

  /** A hole at board coordinates (u, v), on both faces. */
  addHole(id: number, u: number, v: number): void {
    const f = this.frames.get(id);
    if (!f || this.nHoles >= 198) return;
    for (const z of [T / 2 + 0.004, -T / 2 - 0.004]) {
      this.m.makeTranslation(u, v, z).premultiply(f.matrixWorld);
      this.holes.setMatrixAt(this.nHoles++, this.m);
    }
    this.holes.count = this.nHoles;
    this.holes.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
  }
}
