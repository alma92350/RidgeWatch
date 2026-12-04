import * as THREE from 'three';
import type { Pose } from '../net/protocol';
import type { Vec3 } from '../sim/terrain';

/**
 * Co-op (plan part 6.1): the partner as a figure in a blaze-orange vest, where their last pose put them,
 * and the trace of the shooter's last round (the spotter watches it in the spotting scope).
 */
export class PartnerView {
  readonly group = new THREE.Group();
  private readonly body: THREE.Group;
  private readonly trace: THREE.Line;
  private readonly puff: THREE.Mesh;
  private traceUntil = 0;
  private target: Pose | null = null;

  constructor() {
    this.body = new THREE.Group();
    const vest = new THREE.MeshLambertMaterial({ color: 0xff6a1a });
    const dark = new THREE.MeshLambertMaterial({ color: 0x3a3a30 });
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.7, 10), vest);
    torso.position.y = 1.2;
    const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.85, 8), dark);
    legs.position.y = 0.43;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), new THREE.MeshLambertMaterial({ color: 0xd9a77e }));
    head.position.y = 1.68;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 10), vest);
    cap.position.y = 1.79;
    this.body.add(torso, legs, head, cap);
    this.body.visible = false;
    this.trace = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0.8 }));
    this.trace.visible = false;
    this.trace.frustumCulled = false;
    this.puff = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 8), new THREE.MeshBasicMaterial({ color: 0xc9b48a, transparent: true, opacity: 0.85 }));
    this.puff.visible = false;
    this.group.add(this.body, this.trace, this.puff);
  }

  /** The partner's pose (eye position); `ground` puts the figure's feet on the terrain. */
  setPose(p: Pose): void {
    this.target = p;
    this.body.visible = true;
  }

  /** Eases the figure toward the last pose (poses arrive 5–10 times a second). */
  update(dt: number, ground: (x: number, z: number) => number, now: number): void {
    const p = this.target;
    if (p) {
      const k = Math.min(1, dt * 10);
      const b = this.body.position;
      if (b.lengthSq() === 0) b.set(p.x, 0, p.z);
      b.x += (p.x - b.x) * k;
      b.z += (p.z - b.z) * k;
      b.y = ground(b.x, b.z);
      this.body.rotation.y = p.yaw;
    }
    const left = this.traceUntil - now;
    this.trace.visible = this.puff.visible = left > 0;
    if (left > 0) {
      (this.trace.material as THREE.LineBasicMaterial).opacity = Math.min(0.8, left / 2);
      (this.puff.material as THREE.MeshBasicMaterial).opacity = Math.min(0.85, left / 2);
      this.puff.scale.setScalar(1 + (3 - left) * 0.6);
    }
  }

  /** Shows a round's flight and its strike for a few seconds. */
  showShot(path: Vec3[], impact: Vec3 | null, now: number): void {
    this.trace.geometry.dispose();
    this.trace.geometry = new THREE.BufferGeometry().setFromPoints(path.map((p) => new THREE.Vector3(p.x, p.y, p.z)));
    if (impact) this.puff.position.set(impact.x, impact.y, impact.z);
    this.puff.scale.setScalar(1);
    this.traceUntil = now + 3;
  }

  dispose(): void {
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Line) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
  }
}
