import * as THREE from 'three';
import type { Terrain } from '../sim/terrain';
import { flagPose, type WindField } from '../sim/wind';

/**
 * Wind flags along the range (plan part 1.2): a pole every 100 m on alternate sides of the lane. Each flag
 * reads the simulated wind at its own place and height every frame (flagPose, tested within 1° of the
 * field), so flags near you and flags far away can disagree, as the wind does. Orange, high-visibility.
 */
export class Flags {
  readonly group = new THREE.Group();
  private readonly flags: Array<{ pivot: THREE.Group; cloth: THREE.Mesh; x: number; y: number; z: number; phase: number }> = [];

  constructor(private readonly terrain: Terrain, private readonly wind: WindField, ranges: readonly number[], laneX = 34) {
    const poleMat = new THREE.MeshLambertMaterial({ color: 0xd8d4c8 });
    const clothMat = new THREE.MeshLambertMaterial({ color: 0xff7a1a, emissive: 0x401800, side: THREE.DoubleSide });
    const cloth = new THREE.PlaneGeometry(1.8, 0.9, 6, 1).translate(0.9, -0.45, 0);
    ranges.forEach((r, i) => {
      const x = i % 2 === 0 ? -laneX : laneX;
      const z = -r;
      const ground = terrain.heightAt(x, z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 4.2, 6).translate(0, 2.1, 0), poleMat);
      pole.position.set(x, ground, z);
      const pivot = new THREE.Group();
      pivot.position.set(x, ground + 4.1, z);
      const c = new THREE.Mesh(cloth.clone(), clothMat);
      pivot.add(c);
      this.group.add(pole, pivot);
      this.flags.push({ pivot, cloth: c, x, y: ground + 3.9, z, phase: i * 1.7 });
    });
  }

  update(t: number): void {
    for (const f of this.flags) {
      const v = this.wind.at({ x: f.x, y: f.y, z: f.z }, t);
      const pose = flagPose(v);
      f.pivot.rotation.set(0, pose.heading, 0);
      // Lift: hanging (cloth tipped down) to straight out; a flutter that quickens with the wind.
      f.cloth.rotation.z = -(1 - pose.lift) * 1.35 + Math.sin(t * (4 + pose.lift * 8) + f.phase) * 0.06 * pose.lift;
    }
  }
}
