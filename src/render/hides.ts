import * as THREE from 'three';
import type { Hide } from '../sim/hide';

/**
 * Hides (plan part 5.10, RW-31): a high seat (a ladder stand on four legs with a rail) and a brush hide (a
 * low ring of cut branches). Greybox shapes, rebuilt when the list changes.
 */
const wood = new THREE.MeshLambertMaterial({ color: 0x6b5236 });
const brush = new THREE.MeshLambertMaterial({ color: 0x3e4a2c });

function seat(): THREE.Group {
  const g = new THREE.Group();
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z);
    g.add(b);
  };
  for (const [x, z] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]] as const) box(0.12, 3.6, 0.12, wood, x, 1.8, z);
  box(1.7, 0.1, 1.7, wood, 0, 3.5, 0);
  box(1.7, 0.08, 0.08, wood, 0, 4.4, -0.85);
  box(1.7, 0.08, 0.08, wood, 0, 4.4, 0.85);
  box(0.08, 0.08, 1.7, wood, -0.85, 4.4, 0);
  box(0.5, 0.08, 0.08, wood, 0, 4.4, 0.85);
  for (let y = 0.4; y < 3.5; y += 0.5) box(0.6, 0.06, 0.06, wood, 0, y, 1.2); // the ladder
  return g;
}

function brushRing(): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    if (i === 4) continue; // a gap to shoot through
    const a = (i / 9) * Math.PI * 2;
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.3, 5), brush);
    m.position.set(Math.cos(a) * 1.6, 0.6, Math.sin(a) * 1.6);
    m.rotation.z = Math.cos(a) * 0.25;
    m.rotation.x = -Math.sin(a) * 0.25;
    g.add(m);
  }
  return g;
}

export class HideView {
  readonly group = new THREE.Group();
  constructor(private readonly heightAt: (x: number, z: number) => number) {}

  show(hides: Hide[]): void {
    this.clear();
    for (const h of hides) {
      const g = h.kind === 'high-seat' ? seat() : brushRing();
      g.position.set(h.x, this.heightAt(h.x, h.z), h.z);
      this.group.add(g);
    }
  }

  private clear(): void {
    for (const c of [...this.group.children]) {
      c.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
      this.group.remove(c);
    }
  }

  dispose(): void {
    this.clear();
  }
}
