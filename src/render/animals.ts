import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AnimalSpec } from '../sim/readability';

/**
 * Deer and boar, built from smooth shapes and merged into one mesh per class (one draw call per class in the
 * herd). The main body keeps the proportions the hit model uses (`bodyOf` in sim/hunt.ts): the barrel's
 * half-length, height and width and its centre height are the same, so the bullet meets what the eye sees.
 * Around it: a deep chest and rounded haunches, jointed legs with hocks and dark hooves, a head with a muzzle,
 * nose, eyes and cupped ears, and a coat shaded dark along the back and pale under the belly.
 * Identification cues stay slightly exaggerated beyond nature, as the PRD asks: antlers and tine count, neck
 * mass, the deer's pale rump and throat, a fawn's spots, a male boar's pale shoulder crest and tusks, striped
 * piglets, body size by age. A rim light outlines the animal against the land.
 * Generic invented shapes, not copies of any real model. Faces +X; feet at y = 0.
 */
type Paint = number | THREE.Color | ((p: THREE.Vector3) => THREE.Color);

let material: THREE.MeshLambertMaterial | null = null;

/** Shared material: vertex colours, a warm rim light that outlines the animal, and a little fill on the shadow side. */
export function animalMaterial(): THREE.MeshLambertMaterial {
  if (material) return material;
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uRim = { value: new THREE.Color(0.55, 0.42, 0.28) };
    shader.fragmentShader = `uniform vec3 uRim;\n${shader.fragmentShader}`.replace(
      '#include <opaque_fragment>',
      `float rimF = pow(1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0), 2.2);
      outgoingLight += uRim * rimF;
      // Fur scatters light: a backlit animal is a dark shape, never a black hole.
      outgoingLight += diffuseColor.rgb * 0.1;
      #include <opaque_fragment>`,
    );
  };
  material = m;
  return m;
}

/** A small, stable hash of a point (coat mottling, fawn spots). */
const hash = (x: number, y: number, z: number): number => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

class Builder {
  readonly parts: THREE.BufferGeometry[] = [];
  private readonly c = new THREE.Color();
  /** Segment share: 1 full detail; less on the low phone and Quest 2 tiers (the same shapes, fewer triangles). */
  constructor(private readonly detail = 1) {}
  private seg(n: number): number {
    return Math.max(4, Math.round(n * this.detail));
  }

  add(geo: THREE.BufferGeometry, paint: Paint, m: THREE.Matrix4): void {
    // applyMatrix4 carries the primitive's smooth normals through the transform (no faceting).
    const g = geo.applyMatrix4(m);
    g.deleteAttribute('uv');
    if (!g.index) g.setIndex([...Array(g.getAttribute('position').count).keys()]);
    const pos = g.getAttribute('position');
    const col = new Float32Array(pos.count * 3);
    const p = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      const c = typeof paint === 'number' ? this.c.setHex(paint) : paint instanceof THREE.Color ? paint : paint(p);
      col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.parts.push(g);
  }

  /** An ellipsoid with radii (rx, ry, rz) at (x, y, z), tilted by `tilt` around Z (and `yaw` around Y). */
  blob(paint: Paint, x: number, y: number, z: number, rx: number, ry: number, rz: number, tilt = 0, seg = 8, yaw = 0): void {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, tilt)), new THREE.Vector3(rx, ry, rz));
    const n = this.seg(seg);
    this.add(new THREE.SphereGeometry(1, n, Math.max(4, Math.round(n * 0.7))), paint, m);
  }

  /** A tapered rod from `a` (radius r0) to `b` (radius r1). */
  rod(paint: Paint, a: THREE.Vector3, b: THREE.Vector3, r0: number, r1 = r0, seg = 6): void {
    const dir = b.clone().sub(a);
    const len = dir.length();
    const geo = new THREE.CylinderGeometry(r1, r0, len, this.seg(seg), 1, true).translate(0, len / 2, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    this.add(geo, paint, new THREE.Matrix4().compose(a, q, new THREE.Vector3(1, 1, 1)));
  }

  /** A cone from a base centre `a` (radius r) to a point `b`. */
  cone(paint: Paint, a: THREE.Vector3, b: THREE.Vector3, r: number, seg = 6): void {
    const dir = b.clone().sub(a);
    const len = dir.length();
    const geo = new THREE.ConeGeometry(r, len, this.seg(seg)).translate(0, len / 2, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    this.add(geo, paint, new THREE.Matrix4().compose(a, q, new THREE.Vector3(1, 1, 1)));
  }

  mesh(): THREE.Mesh {
    const geo = mergeGeometries(this.parts);
    geo.computeBoundingSphere();
    return new THREE.Mesh(geo, animalMaterial());
  }
}

const AGE_SCALE = { young: 0.58, yearling: 0.84, adult: 1, old: 1.04 } as const;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const col = (hex: number) => new THREE.Color(hex);

/** A leg: upper part, a joint, the lower part and a dark hoof. `mid` is the knee (front) or hock (hind). */
function leg(b: Builder, paint: Paint, hoof: number, top: THREE.Vector3, mid: THREE.Vector3, foot: THREE.Vector3, rTop: number, rMid: number, rFoot: number): void {
  b.rod(paint, top, mid, rTop, rMid, 6);
  b.blob(paint, mid.x, mid.y, mid.z, rMid * 1.15, rMid * 1.3, rMid * 1.15, 0, 6);
  b.rod(paint, mid, foot.clone().add(V(0, rFoot * 2, 0)), rMid * 0.8, rFoot, 6);
  // A blunt hoof: a squat dark ellipsoid, a little forward of the leg.
  b.blob(hoof, foot.x + rFoot * 0.4, rFoot * 1.1, foot.z, rFoot * 1.5, rFoot * 1.3, rFoot * 1.15, 0, 6);
}

function deer(b: Builder, s: AnimalSpec): void {
  const male = s.sex === 'm' && s.age !== 'young';
  const young = s.age === 'young';
  const k = AGE_SCALE[s.age] * (male ? 1.1 : 1);
  const legH = 0.78 * k;
  const L = 0.78 * k; // half body length (the hit model's)
  const ry = 0.3 * k;
  const rz = 0.24 * k;
  const by = legH + ry * 0.8;
  const base = col(young ? 0xb07e52 : male ? 0x86552f : 0x8f5c38);
  const back = col(young ? 0x8a5c38 : 0x5f3b22);
  const belly = col(0xdcc8a6);
  const legC = col(young ? 0x9a7048 : 0x75503a);
  const white = col(0xf3eee2);
  const dark = 0x1d1714;
  const c = new THREE.Color();
  // Coat: dark along the spine, the body colour on the flanks, pale under the belly; faint mottling; fawn spots.
  const coat = (p: THREE.Vector3) => {
    const h = (p.y - by) / ry;
    if (h < -0.55) c.copy(base).lerp(belly, Math.min(1, (-0.55 - h) * 3));
    else c.copy(base).lerp(back, THREE.MathUtils.clamp((h - 0.35) * 1.6, 0, 1));
    const n = hash(Math.round(p.x * 14), Math.round(p.y * 14), Math.round(p.z * 14));
    c.multiplyScalar(0.95 + n * 0.1);
    return c;
  };
  const legPaint = (p: THREE.Vector3) => c.copy(legC).lerp(belly, p.y > legH * 0.75 && p.x < 0 ? 0.25 : 0);

  // Body: the barrel (the hit model), a deep chest, rounded haunches, a belly line.
  b.blob(coat, 0, by, 0, L * 0.92, ry, rz, 0, 14);
  b.blob(coat, L * 0.4, by + ry * 0.02, 0, L * 0.52, ry * 1.06, rz * 0.97, 0.06, 12);
  b.blob(coat, -L * 0.45, by + ry * 0.1, 0, L * 0.52, ry * 0.98, rz * 1.01, -0.05, 12);
  // A fawn's pale spots along the back and flanks.
  if (young)
    for (const side of [1, -1])
      for (let i = 0; i < 5; i++) {
        const x = L * (0.55 - i * 0.24) + (hash(i, side, 1) - 0.5) * 0.06;
        const h = 0.25 + (i % 2) * 0.3;
        const y = by + ry * h;
        const zz = side * rz * Math.sqrt(Math.max(0.05, 1 - h * h - (x / L) ** 2 * 0.3)) * 1.01;
        b.blob(white, x, y, zz, 0.026, 0.022, 0.008, 0, 4, 0);
      }
  // Pale rump patch and the tail, dark on top.
  b.blob(white, -L * 0.9, by + ry * 0.18, 0, 0.1 * k, 0.2 * k, rz * 0.78, 0, 8);
  b.blob((p) => c.set(p.y > by + ry * 0.5 ? 0x4a3020 : 0xf3eee2), -L * 1.0, by + ry * 0.5, 0, 0.05 * k, 0.11 * k, 0.045 * k, 0.25, 6);

  // Legs: forearm, knee and cannon in front; a long thigh to the hock behind; small dark hooves.
  for (const side of [1, -1]) {
    const z = side * rz * 0.55;
    leg(b, legPaint, dark, V(L * 0.55, by - ry * 0.25, z), V(L * 0.6, legH * 0.42, z), V(L * 0.6, 0, z), 0.075 * k, 0.04 * k, 0.025 * k);
    leg(b, legPaint, dark, V(-L * 0.52, by - ry * 0.1, z * 1.1), V(-L * 0.74, legH * 0.42, z), V(-L * 0.64, 0, z), 0.11 * k, 0.042 * k, 0.025 * k);
  }

  // Neck and head: up and forward, or down to the grass when grazing. Males carry a thick neck.
  const down = s.pose === 'grazing';
  const neckBase = V(L * 0.72, by + ry * 0.35, 0);
  const headPos = down ? V(L * 1.25, 0.28 * k, 0) : V(L * 1.15, by + 0.6 * k, 0);
  b.rod(coat, neckBase, headPos, (male ? 0.17 : 0.12) * k, (male ? 0.1 : 0.075) * k, 8);
  b.blob(coat, neckBase.x, neckBase.y, 0, (male ? 0.2 : 0.15) * k, (male ? 0.2 : 0.16) * k, rz * 0.8, down ? -0.5 : 0.6, 8);
  // A pale throat patch just under the jaw (the head-up silhouette's cue).
  const throat = headPos.clone().lerp(neckBase, 0.22);
  b.blob(white, throat.x + 0.02 * k, throat.y - 0.06 * k, 0, 0.06 * k, 0.05 * k, 0.07 * k, 0, 6);
  // Head: skull, a tapered muzzle, dark nose, pale muzzle band, eyes, cupped ears.
  const dir = down ? V(0.35, -1, 0).normalize() : V(1, -0.45, 0).normalize();
  const skull = headPos.clone().add(dir.clone().multiplyScalar(0.04 * k));
  b.blob(coat, skull.x, skull.y, 0, 0.12 * k, 0.09 * k, 0.08 * k, Math.atan2(dir.y, dir.x), 8);
  const tip = skull.clone().add(dir.clone().multiplyScalar(0.24 * k));
  b.rod(coat, skull, tip, 0.07 * k, 0.042 * k, 7);
  b.blob(col(0xb8a084), tip.x - dir.x * 0.04 * k, tip.y - dir.y * 0.04 * k, 0, 0.045 * k, 0.046 * k, 0.046 * k, 0, 6);
  b.blob(dark, tip.x, tip.y, 0, 0.03 * k, 0.03 * k, 0.034 * k, 0, 6);
  for (const side of [1, -1]) {
    const eye = skull.clone().add(V(0.02 * k, 0.03 * k, side * 0.07 * k));
    b.blob(dark, eye.x, eye.y, eye.z, 0.016 * k, 0.014 * k, 0.012 * k, 0, 5);
    const ear = skull.clone().add(V(-0.06 * k, 0.1 * k, side * 0.07 * k));
    b.blob((p) => c.copy(base).lerp(white, Math.abs(p.z) < Math.abs(ear.z) ? 0.5 : 0), ear.x, ear.y, ear.z + side * 0.03 * k, 0.04 * k, 0.11 * k, 0.022 * k, -0.2, 6, side * 0.5);
  }
  // Antlers by age: yearling spikes, adult three tines, old four tines and a wider spread. Curved main beams.
  if (male) {
    const tines = s.age === 'yearling' ? 0 : s.age === 'adult' ? 3 : 4;
    const spread = s.age === 'old' ? 0.42 : 0.3;
    const height = s.age === 'yearling' ? 0.26 : 0.62;
    const antler = (p: THREE.Vector3) => c.set(0x6d5a44).lerp(col(0xeee4cc), THREE.MathUtils.clamp(p.distanceTo(skull) / (height + 0.1), 0, 1));
    // Offsets in the head's frame: with the head down to graze, the antlers tip forward with it.
    const turn = Math.atan2(dir.y, dir.x) - Math.atan2(-0.45, 1);
    const rot = (dx: number, dy: number, z: number, from: THREE.Vector3) => V(from.x + dx * Math.cos(turn) - dy * Math.sin(turn), from.y + dx * Math.sin(turn) + dy * Math.cos(turn), z);
    for (const side of [1, -1]) {
      const root = rot(-0.05 * k, 0.08 * k, side * 0.05 * k, skull);
      const midP = rot(-0.1, height * 0.55, side * spread * 0.85, root);
      const top = rot(-0.02, height, side * spread, root);
      b.blob(col(0x5a4634), root.x, root.y, root.z, 0.032, 0.03, 0.032, 0, 6);
      b.rod(antler, root, midP, 0.034, 0.024, 6);
      b.rod(antler, midP, top, 0.024, 0.012, 6);
      for (let i = 1; i <= tines; i++) {
        const f = i / (tines + 1);
        const at = f < 0.55 ? root.clone().lerp(midP, f / 0.55) : midP.clone().lerp(top, (f - 0.55) / 0.45);
        b.rod(antler, at, rot(0.17, 0.15, at.z + side * 0.02, at), 0.02, 0.008, 5);
      }
    }
  }
}

function boar(b: Builder, s: AnimalSpec): void {
  const young = s.age === 'young';
  const male = s.sex === 'm' && !young;
  const k = (young ? 0.45 : AGE_SCALE[s.age]) * (male ? 1.15 : 1);
  const legH = 0.36 * k;
  const L = 0.66 * k;
  const ry = 0.34 * k;
  const rz = 0.27 * k;
  const by = legH + ry * 0.75;
  const c = new THREE.Color();
  const base = col(0x40362e);
  const back = col(0x2a231e);
  const grizzle = col(0x6a5c4e);
  const belly = col(0x4e443a);
  const dark = 0x161210;
  // Coat: darker spine, grizzled bristle tips, a little lighter under; piglets wear pale stripes along the body.
  const coat = (p: THREE.Vector3) => {
    const h = (p.y - by) / ry;
    if (young) return c.set(Math.sin(Math.atan2(p.y - by, p.z) * 7) > 0.2 ? 0xcaa97a : 0x7a5a3c).multiplyScalar(0.95 + hash(p.x * 9, p.y * 9, p.z * 9) * 0.1);
    c.copy(h < -0.5 ? belly : base).lerp(back, THREE.MathUtils.clamp((h - 0.3) * 1.5, 0, 1));
    const n = hash(Math.round(p.x * 20), Math.round(p.y * 20), Math.round(p.z * 20));
    if (n > 0.7) c.lerp(grizzle, 0.55);
    return c;
  };
  // Body: the barrel (the hit model), heavy forequarters, a lower rump: the back slopes down to the tail.
  b.blob(coat, 0, by, 0, L, ry, rz, 0, 14);
  b.blob(coat, L * 0.42, by + ry * 0.22, 0, L * 0.58, ry * 1.1, rz * 1.06, 0, 12);
  b.blob(coat, -L * 0.55, by - ry * 0.02, 0, L * 0.45, ry * 0.9, rz * 0.95, 0, 10);
  // A bristle ridge along the spine; a male's pale shoulder crest.
  if (male) b.blob(col(0xa89a86), L * 0.4, by + ry * 0.92, 0, L * 0.48, ry * 0.36, rz * 0.7, -0.08, 10);
  // Short legs with dark hooves.
  const legPaint = young ? 0x6a4a30 : 0x2c2520;
  for (const side of [1, -1]) {
    const z = side * rz * 0.5;
    leg(b, legPaint, dark, V(L * 0.55, by - ry * 0.3, z), V(L * 0.58, legH * 0.45, z), V(L * 0.6, 0, z), 0.11 * k, 0.055 * k, 0.04 * k);
    leg(b, legPaint, dark, V(-L * 0.55, by - ry * 0.3, z), V(-L * 0.66, legH * 0.48, z), V(-L * 0.6, 0, z), 0.12 * k, 0.055 * k, 0.04 * k);
  }
  // A long wedge head, low; lower still when rooting. Snout disc, small eyes, pointed ears, tusks on a male.
  const down = s.pose === 'grazing';
  const ang = down ? 0.6 : 0.15;
  const dir = V(Math.cos(ang), -Math.sin(ang), 0);
  const skull = V(L * 0.95, down ? by * 0.62 : by + ry * 0.08, 0);
  // Jowls join the head to the shoulders; the head is one long wedge to the snout.
  b.blob(coat, skull.x - 0.05 * k, skull.y - 0.02 * k, 0, 0.26 * k, 0.24 * k, 0.2 * k, -ang, 10);
  const snout = skull.clone().add(dir.clone().multiplyScalar(0.44 * k));
  b.rod(young ? 0x7a5a3c : 0x3a302a, skull.clone().add(dir.clone().multiplyScalar(0.08 * k)), snout, 0.19 * k, 0.07 * k, 8);
  b.rod(0x8f7f73, snout, snout.clone().add(dir.clone().multiplyScalar(0.035 * k)), 0.07 * k, 0.07 * k, 8);
  b.blob(0x6e5e54, snout.x + dir.x * 0.036 * k, snout.y + dir.y * 0.036 * k, 0, 0.012 * k, 0.065 * k, 0.065 * k, -ang, 8);
  for (const side of [1, -1]) {
    const eye = skull.clone().add(V(0.08 * k, 0.08 * k, side * 0.12 * k));
    b.blob(dark, eye.x, eye.y, eye.z, 0.016 * k, 0.012 * k, 0.012 * k, 0, 5);
    const ear = skull.clone().add(V(-0.12 * k, 0.2 * k, side * 0.11 * k));
    b.cone(young ? 0x7a5a3c : 0x2c2520, ear, ear.clone().add(V(-0.04 * k, 0.15 * k, side * 0.06 * k)), 0.06 * k, 5);
    if (male) {
      const t0 = snout.clone().add(V(-0.1 * k, -0.04 * k, side * 0.07 * k));
      b.rod(0xf0ead8, t0, t0.clone().add(V(0.05 * k, 0.11 * k, side * 0.03 * k)), 0.022 * k, 0.005, 5);
    }
  }
  // A thin tail with a tuft.
  const tailTop = V(-L * 0.98, by + ry * 0.2, 0);
  const tailEnd = tailTop.clone().add(V(-0.05 * k, -0.22 * k, 0));
  b.rod(0x2c2520, tailTop, tailEnd, 0.018 * k, 0.012 * k, 5);
  b.blob(dark, tailEnd.x, tailEnd.y, 0, 0.025 * k, 0.05 * k, 0.025 * k, 0, 5);
}

/** `detail`: 1 full; 0.6 for the low phone tier and Quest 2 (see `animalDetail`). */
export function buildAnimal(s: AnimalSpec, detail = 1): THREE.Mesh {
  const b = new Builder(detail);
  if (s.species === 'deer') deer(b, s);
  else boar(b, s);
  return b.mesh();
}

/** The model detail for a render tier: fewer triangles where the budget is tight. */
export const animalDetail = (tier: string): number => (tier === 'low' || tier === 'quest2' ? 0.6 : 1);
