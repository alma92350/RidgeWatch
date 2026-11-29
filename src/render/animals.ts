import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AnimalSpec } from '../sim/readability';

/**
 * Greybox deer and boar for the readability spike (part 0.3). Built from simple shapes and merged into one
 * mesh (one draw call). Identification cues are slightly exaggerated beyond nature, as the PRD asks:
 * antlers and tine count, neck mass, the deer's pale rump patch, a male boar's pale shoulder crest and
 * tusks, striped piglets, body size by age. A rim light outlines the animal at dawn.
 * Generic invented shapes, not copies of any real model. Faces +X; feet at y = 0.
 */
const DEER = 0x8b5a3a;
const DEER_YOUNG = 0xb3845a;
const DEER_BELLY = 0xc9b08e;
const RUMP = 0xf2ece0;
const ANTLER = 0xe6dcc3;
const BOAR = 0x3a322d;
const SNOUT = 0x8f7f73;
const CREST = 0xb5a894;
const TUSK = 0xf0ead8;

let material: THREE.MeshLambertMaterial | null = null;

/** Shared material: vertex colours plus a warm rim light that outlines the animal against the land. */
export function animalMaterial(): THREE.MeshLambertMaterial {
  if (material) return material;
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uRim = { value: new THREE.Color(0.55, 0.42, 0.28) };
    shader.fragmentShader = `uniform vec3 uRim;\n${shader.fragmentShader}`.replace(
      '#include <opaque_fragment>',
      `float rimF = pow(1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0), 2.2);
      outgoingLight += uRim * rimF;
      #include <opaque_fragment>`,
    );
  };
  material = m;
  return m;
}

class Builder {
  readonly parts: THREE.BufferGeometry[] = [];

  add(geo: THREE.BufferGeometry, hex: number | ((p: THREE.Vector3) => number), m: THREE.Matrix4): void {
    const g = (geo.index ? geo.toNonIndexed() : geo).applyMatrix4(m);
    g.deleteAttribute('uv');
    const pos = g.getAttribute('position');
    const col = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    const p = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      c.setHex(typeof hex === 'number' ? hex : hex(p));
      col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.parts.push(g);
  }

  /** An ellipsoid with radii (rx, ry, rz) at (x, y, z), tilted by `tilt` around Z. */
  blob(hex: number | ((p: THREE.Vector3) => number), x: number, y: number, z: number, rx: number, ry: number, rz: number, tilt = 0, seg = 10): void {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, tilt)), new THREE.Vector3(rx, ry, rz));
    this.add(new THREE.SphereGeometry(1, seg, Math.max(6, seg - 3)), hex, m);
  }

  /** A tapered rod from `a` to `b`. */
  rod(hex: number, a: THREE.Vector3, b: THREE.Vector3, r0: number, r1 = r0, seg = 5): void {
    const dir = b.clone().sub(a);
    const len = dir.length();
    const geo = new THREE.CylinderGeometry(r1, r0, len, seg).translate(0, len / 2, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    this.add(geo, hex, new THREE.Matrix4().compose(a, q, new THREE.Vector3(1, 1, 1)));
  }

  mesh(): THREE.Mesh {
    const geo = mergeGeometries(this.parts);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return new THREE.Mesh(geo, animalMaterial());
  }
}

const AGE_SCALE = { young: 0.58, yearling: 0.84, adult: 1, old: 1.04 } as const;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function deer(b: Builder, s: AnimalSpec): void {
  const male = s.sex === 'm' && s.age !== 'young';
  const k = AGE_SCALE[s.age] * (male ? 1.1 : 1);
  const coat = s.age === 'young' ? DEER_YOUNG : DEER;
  const leg = 0.78 * k;
  const L = 0.78 * k; // half body length
  const ry = 0.3 * k;
  const rz = 0.24 * k;
  const by = leg + ry * 0.8;
  // Body, paler belly, pale rump patch.
  b.blob((p) => (p.y < by - ry * 0.45 ? DEER_BELLY : coat), 0, by, 0, L, ry, rz);
  b.blob(RUMP, -L * 0.93, by + ry * 0.15, 0, 0.1 * k, 0.2 * k, rz * 0.85);
  b.blob(coat, -L * 1.0, by + ry * 0.55, 0, 0.05 * k, 0.1 * k, 0.04 * k); // tail
  // Legs.
  for (const [lx, lz] of [[L * 0.62, rz * 0.55], [L * 0.62, -rz * 0.55], [-L * 0.62, rz * 0.55], [-L * 0.62, -rz * 0.55]] as const) b.rod(coat, V(lx, 0, lz), V(lx, by - ry * 0.3, lz), 0.035 * k, 0.06 * k);
  // Neck and head: up and forward, or down to the grass when grazing. Males carry a thick neck.
  const neckBase = V(L * 0.75, by + ry * 0.35, 0);
  const headPos = s.pose === 'grazing' ? V(L * 1.25, 0.25 * k, 0) : V(L * 1.18, by + 0.62 * k, 0);
  b.rod(coat, neckBase, headPos, (male ? 0.17 : 0.11) * k, (male ? 0.1 : 0.07) * k, 7);
  const down = s.pose === 'grazing';
  b.blob(coat, headPos.x + 0.1 * k, headPos.y + (down ? -0.04 : 0.02) * k, 0, 0.17 * k, 0.09 * k, 0.08 * k, down ? -1.1 : -0.35, 8);
  for (const side of [1, -1]) b.blob(coat, headPos.x - 0.02 * k, headPos.y + 0.12 * k, side * 0.08 * k, 0.03 * k, 0.09 * k, 0.025 * k, 0, 6); // ears
  // Antlers by age: yearling spikes, adult three tines, old four tines and a wider spread.
  if (male) {
    const tines = s.age === 'yearling' ? 0 : s.age === 'adult' ? 3 : 4;
    const spread = s.age === 'old' ? 0.42 : 0.3;
    const height = s.age === 'yearling' ? 0.26 : 0.62;
    for (const side of [1, -1]) {
      const base = V(headPos.x - 0.02 * k, headPos.y + 0.1 * k, side * 0.05 * k);
      const top = V(base.x - 0.12, base.y + height, side * spread);
      b.rod(ANTLER, base, top, 0.035, 0.018, 5);
      for (let i = 1; i <= tines; i++) {
        const f = i / (tines + 1);
        const at = base.clone().lerp(top, f);
        b.rod(ANTLER, at, at.clone().add(V(0.18, 0.16, side * 0.02)), 0.022, 0.01, 4);
      }
    }
  }
}

function boar(b: Builder, s: AnimalSpec): void {
  const young = s.age === 'young';
  const male = s.sex === 'm' && !young;
  const k = (young ? 0.45 : AGE_SCALE[s.age]) * (male ? 1.15 : 1);
  const leg = 0.36 * k;
  const L = 0.66 * k;
  const ry = 0.34 * k;
  const rz = 0.27 * k;
  const by = leg + ry * 0.75;
  // Piglets wear pale stripes along the body.
  const coat = young ? (p: THREE.Vector3) => (Math.sin(Math.atan2(p.y - by, p.z) * 7) > 0.2 ? 0xc9a979 : 0x7a5a3c) : BOAR;
  b.blob(coat, 0, by, 0, L, ry, rz);
  b.blob(coat, L * 0.45, by + ry * 0.25, 0, L * 0.55, ry * 1.08, rz * 1.05); // heavy forequarters
  if (male) b.blob(CREST, L * 0.35, by + ry * 0.95, 0, L * 0.55, ry * 0.32, rz * 0.6); // pale shoulder crest
  for (const [lx, lz] of [[L * 0.55, rz * 0.5], [L * 0.55, -rz * 0.5], [-L * 0.6, rz * 0.5], [-L * 0.6, -rz * 0.5]] as const) b.rod(young ? 0x6a4a30 : BOAR, V(lx, 0, lz), V(lx, by - ry * 0.4, lz), 0.04 * k, 0.07 * k);
  // Big wedge head, low; lower still when rooting.
  const down = s.pose === 'grazing';
  const hx = L * 1.15;
  const hy = down ? by * 0.45 : by + ry * 0.05;
  const head = new THREE.ConeGeometry(0.2 * k, 0.6 * k, 8).rotateZ(-Math.PI / 2 - (down ? 0.6 : 0.15));
  b.add(head, young ? 0x7a5a3c : BOAR, new THREE.Matrix4().makeTranslation(hx, hy, 0));
  const tip = V(hx + 0.3 * k * Math.cos(down ? 0.6 : 0.15), hy - 0.3 * k * Math.sin(down ? 0.6 : 0.15), 0);
  b.blob(SNOUT, tip.x, tip.y, 0, 0.04 * k, 0.07 * k, 0.07 * k, 0, 6);
  if (male) for (const side of [1, -1]) b.rod(TUSK, V(tip.x - 0.08 * k, tip.y - 0.02, side * 0.06 * k), V(tip.x - 0.02 * k, tip.y + 0.1 * k, side * 0.09 * k), 0.025 * k, 0.006, 4);
  for (const side of [1, -1]) b.blob(BOAR, hx - 0.22 * k, hy + 0.17 * k, side * 0.09 * k, 0.04 * k, 0.08 * k, 0.03 * k, 0, 6); // ears
  b.blob(BOAR, -L * 1.0, by + ry * 0.2, 0, 0.12 * k, 0.025 * k, 0.025 * k, -0.6, 6); // tail
}

export function buildAnimal(s: AnimalSpec): THREE.Mesh {
  const b = new Builder();
  if (s.species === 'deer') deer(b, s);
  else boar(b, s);
  return b.mesh();
}
