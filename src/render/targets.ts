import * as THREE from 'three';
import { VITALS, type Target } from '../sim/range';

/**
 * Range targets and hit effects (plan part 1.1): a paper board with rings at 100 m, painted steel plates that
 * ring and swing when hit, a steel deer silhouette with its vital zone marked, range plaques, bullet holes on
 * paper and dust where a shot hits the ground. Generic shapes.
 */
function ringTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = '#f4f1e8';
  g.fillRect(0, 0, 256, 256);
  for (let i = 10; i >= 1; i--) {
    g.beginPath();
    g.arc(128, 128, i * 12.8, 0, Math.PI * 2);
    g.fillStyle = i <= 4 ? '#222' : '#f4f1e8';
    g.fill();
    g.strokeStyle = i <= 4 ? '#f4f1e8' : '#222';
    g.lineWidth = 1.5;
    g.stroke();
  }
  return new THREE.CanvasTexture(c);
}

function plaque(text: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = '#f2e6b8';
  g.fillRect(0, 0, 128, 64);
  g.fillStyle = '#1b1b1b';
  g.font = 'bold 40px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 64, 34);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), fog: true }));
  s.scale.set(1.6, 0.8, 1);
  return s;
}

interface Live {
  target: Target;
  face: THREE.Object3D;
  swing: number;
  flash: number;
  mat: THREE.MeshLambertMaterial | null;
  base: THREE.Color;
}

export class TargetField {
  readonly group = new THREE.Group();
  private readonly live = new Map<string, Live>();
  private readonly holes = new THREE.Group();
  private readonly puffs: Array<{ sprite: THREE.Sprite; age: number }> = [];
  private readonly puffMat = new THREE.SpriteMaterial({ color: 0x8c7a5e, transparent: true, opacity: 0.8, depthWrite: false });

  constructor(targets: readonly Target[]) {
    const post = new THREE.MeshLambertMaterial({ color: 0x4a3e30 });
    const paint = 0xf0e9dc;
    for (const t of targets) {
      const holder = new THREE.Group();
      holder.position.set(t.centre.x, t.centre.y, t.centre.z);
      let face: THREE.Object3D;
      let mat: THREE.MeshLambertMaterial | null = null;
      if (t.kind === 'paper') {
        face = new THREE.Mesh(new THREE.PlaneGeometry(t.size.w * 2, t.size.h * 2), new THREE.MeshLambertMaterial({ map: ringTexture() }));
        for (const s of [-1, 1]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.1, 0.05), post);
          leg.position.set(s * (t.size.w + 0.03), -t.size.h - 0.3, -0.02);
          holder.add(leg);
        }
      } else {
        mat = new THREE.MeshLambertMaterial({ color: paint, side: THREE.DoubleSide });
        let geo: THREE.BufferGeometry;
        if (t.kind === 'steel') geo = new THREE.CircleGeometry(t.size.w, 32);
        else {
          // A generic standing-deer outline: body ellipse, neck and head.
          const s = new THREE.Shape();
          s.absellipse(0, 0, t.size.w, t.size.h, 0, Math.PI * 2, false, 0);
          const body = new THREE.ShapeGeometry(s, 32);
          const neck = new THREE.PlaneGeometry(0.16, 0.5).rotateZ(-0.5).translate(t.size.w * 0.8, t.size.h + 0.12, 0);
          const head = new THREE.CircleGeometry(0.12, 16).scale(1.5, 1, 1).translate(t.size.w + 0.18, t.size.h + 0.36, 0);
          const legs = [-0.5, -0.3, 0.45, 0.62].map((x) => new THREE.PlaneGeometry(0.07, 0.6).translate(x * t.size.w, -t.size.h - 0.25, 0));
          geo = mergeFlat([body, neck, head, ...legs]);
          const ring = new THREE.Mesh(new THREE.RingGeometry(VITALS.r - 0.012, VITALS.r, 32), new THREE.MeshBasicMaterial({ color: 0x9a3b2c, fog: true }));
          ring.position.set(VITALS.x, VITALS.y, 0.004);
          holder.add(ring);
        }
        // Pivot at the top so the plate swings back when hit.
        const pivot = new THREE.Group();
        pivot.position.y = t.size.h;
        const m = new THREE.Mesh(geo, mat);
        m.position.y = -t.size.h;
        pivot.add(m);
        face = pivot;
        const stand = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.2, 0.06), post);
        stand.position.set(0, t.kind === 'silhouette' ? -t.size.h - 0.75 : -t.size.h - 0.55, -0.08);
        holder.add(stand);
      }
      holder.add(face);
      const label = plaque(String(t.range));
      label.position.set(t.kind === 'paper' ? 0 : 1.2, -1.05, 0.5);
      holder.add(label);
      this.group.add(holder);
      this.live.set(t.id, { target: t, face, swing: 0, flash: 0, mat, base: mat ? mat.color.clone() : new THREE.Color() });
    }
    this.group.add(this.holes);
  }

  /** Shows a hit: a hole on paper, a ring and swing on steel. `o` is the offset on the face (m). */
  hit(id: string, o: { x: number; y: number }): void {
    const l = this.live.get(id);
    if (!l) return;
    if (l.target.kind === 'paper') {
      const hole = new THREE.Mesh(new THREE.CircleGeometry(0.006, 8), new THREE.MeshBasicMaterial({ color: 0x111111 }));
      hole.position.set(l.target.centre.x + o.x, l.target.centre.y + o.y, l.target.centre.z + 0.003);
      this.holes.add(hole);
      return;
    }
    l.swing = 1;
    l.flash = 1;
    // A grey lead splash where it struck, on the plate itself (which hangs from a pivot at its top).
    const splash = new THREE.Mesh(new THREE.CircleGeometry(0.025, 10), new THREE.MeshBasicMaterial({ color: 0x9c9c98, fog: true }));
    splash.position.set(o.x, o.y + l.target.size.h, 0.004);
    (l.face.children[0] as THREE.Object3D).add(splash);
  }

  /** A puff of dust where a shot hits the ground. */
  dust(p: { x: number; y: number; z: number }): void {
    const s = new THREE.Sprite(this.puffMat.clone());
    s.position.set(p.x, p.y + 0.3, p.z);
    s.scale.setScalar(0.4);
    this.group.add(s);
    this.puffs.push({ sprite: s, age: 0 });
  }

  clearHoles(): void {
    this.holes.clear();
  }

  update(dt: number): void {
    for (const l of this.live.values()) {
      if (l.swing > 0) {
        l.swing = Math.max(0, l.swing - dt * 0.9);
        l.face.rotation.x = -Math.sin(l.swing * 18) * l.swing * 0.5;
      }
      if (l.flash > 0 && l.mat) {
        l.flash = Math.max(0, l.flash - dt * 2.5);
        l.mat.color.copy(l.base).lerp(new THREE.Color(0xffffff), l.flash).multiplyScalar(1 + l.flash * 0.6);
      }
    }
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i] as { sprite: THREE.Sprite; age: number };
      p.age += dt;
      p.sprite.scale.setScalar(0.4 + p.age * 1.6);
      (p.sprite.material as THREE.SpriteMaterial).opacity = Math.max(0, 0.8 - p.age * 0.6);
      if (p.age > 1.4) {
        this.group.remove(p.sprite);
        this.puffs.splice(i, 1);
      }
    }
  }
}

function mergeFlat(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [];
  for (const g of geos) {
    const n = g.index ? g.toNonIndexed() : g;
    pos.push(...Array.from(n.getAttribute('position').array as ArrayLike<number>));
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.computeVertexNormals();
  return out;
}
