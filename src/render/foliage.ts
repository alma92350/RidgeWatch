import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Rng } from '../sim/rng';
import { slopeAt, type Terrain } from '../sim/terrain';

/**
 * Placeholder trees and grass for spike A. Trees are one instanced mesh (one draw call for the whole
 * district). Grass is a second instanced mesh laid in a disc around a focus point, which follows the
 * camera, or the scope's aim point while scoped, so detail is spent where the player is looking (RW-46).
 * Grass sways with a wind uniform; from Phase 1 it reads the simulated wind field (RW-03).
 */
function coloured(geo: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = new THREE.Color(hex);
  const n = g.getAttribute('position').count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.deleteAttribute('uv');
  return g;
}

/**
 * Trees in 512 m cells, one instanced mesh (one draw call) per cell. Cells outside the drawing camera's view
 * or beyond the view distance are hidden by a box test, so a narrow scope view draws only the few cells it
 * crosses instead of every tree in the district (found by the perf probe in spike A).
 */
export class Trees {
  readonly group = new THREE.Group();
  private readonly cells: Array<{ mesh: THREE.InstancedMesh; far: THREE.InstancedMesh; box: THREE.Box3; items: Array<{ x: number; y: number; z: number; s: number; hidden?: boolean }> }> = [];
  /** Beyond this, a cell draws crossed-quad impostors instead of cones (part 2.1). */
  farDistance = 500;
  private readonly frustum = new THREE.Frustum();
  private readonly viewProj = new THREE.Matrix4();
  drawn = 0;

  constructor(terrain: Terrain, count: number, seed: number, cellM = 512, keepOut: (x: number, z: number) => boolean = () => false) {
    const crown = coloured(new THREE.ConeGeometry(2.4, 8, 6).translate(0, 6, 0), 0x2f4a2c);
    const trunk = coloured(new THREE.CylinderGeometry(0.22, 0.3, 2.2, 5).translate(0, 1.1, 0), 0x4a3a2a);
    const geo = mergeGeometries([crown, trunk]);
    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    // Impostor: two crossed triangles in the crown's colour, a fraction of the cone's triangles.
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-2.4, 2, 0, 2.4, 2, 0, 0, 10, 0, 0, 2, -2.4, 0, 2, 2.4, 0, 10, 0, -0.25, 0, 0, 0.25, 0, 0, 0, 2.2, 0], 3));
    tri.computeVertexNormals();
    const farGeo = coloured(tri, 0x2c4529);
    const rng = Rng.stream(seed, 'terrain');
    const half = terrain.size / 2 - 20;
    const per = Math.ceil(terrain.size / cellM);
    const buckets: THREE.Matrix4[][] = Array.from({ length: per * per }, () => []);
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    let placed = 0;
    for (let tries = 0; placed < count && tries < count * 20; tries++) {
      const x = rng.range(-half, half);
      const z = rng.range(-half, half);
      const h = terrain.heightAt(x, z);
      // Woods grow on moderate slopes, in clumps (a second draw thins open meadows), and not on the high rim.
      if (slopeAt(terrain, x, z) > 0.7 || h > 290 || keepOut(x, z)) continue;
      if (Math.sin(x * 0.011) * Math.cos(z * 0.013) + rng.range(-0.6, 0.6) < 0.05) continue;
      const s = rng.range(0.7, 1.4);
      q.setFromAxisAngle(up, rng.range(0, Math.PI * 2));
      const cx = Math.min(per - 1, Math.floor((x + terrain.size / 2) / cellM));
      const cz = Math.min(per - 1, Math.floor((z + terrain.size / 2) / cellM));
      buckets[cz * per + cx]?.push(new THREE.Matrix4().compose(new THREE.Vector3(x, h - 0.3, z), q, new THREE.Vector3(s, s * rng.range(0.85, 1.25), s)));
      placed++;
    }
    for (const list of buckets) {
      if (!list.length) continue;
      const mesh = new THREE.InstancedMesh(geo, material, list.length);
      const box = new THREE.Box3();
      const items: Array<{ x: number; y: number; z: number; s: number }> = [];
      const p = new THREE.Vector3();
      const sc = new THREE.Vector3();
      list.forEach((m, i) => {
        mesh.setMatrixAt(i, m);
        p.setFromMatrixPosition(m);
        sc.setFromMatrixScale(m);
        items.push({ x: p.x, y: p.y, z: p.z, s: sc.x });
        box.expandByPoint(p);
      });
      box.expandByVector(new THREE.Vector3(4, 12, 4));
      box.min.y -= 2;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      const far = new THREE.InstancedMesh(farGeo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), list.length);
      list.forEach((m, i) => far.setMatrixAt(i, m));
      far.instanceMatrix.needsUpdate = true;
      far.computeBoundingSphere();
      far.visible = false;
      this.cells.push({ mesh, far, box, items });
      this.group.add(mesh, far);
    }
  }

  /**
   * True when a tree crown stands across the line from `a` to `b` (crowns: radius 2.4 m and 8 m tall at
   * scale 1, starting 2 m up). Used to place animals where they can be seen.
   */
  blocksLine(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): boolean {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len2 = dx * dx + dz * dz || 1;
    for (const c of this.cells) {
      for (const t of c.items) {
        if (t.hidden) continue;
        const f = ((t.x - a.x) * dx + (t.z - a.z) * dz) / len2;
        if (f <= 0.02 || f >= 1) continue;
        const r = 2.4 * t.s;
        if (Math.hypot(a.x + dx * f - t.x, a.z + dz * f - t.z) > r) continue;
        const lineY = a.y + (b.y - a.y) * f;
        if (lineY > t.y + 1.5 * t.s && lineY < t.y + 10.5 * t.s) return true;
      }
    }
    return false;
  }

  /** Trees standing within `r` metres of (x, z): cover to build a hide from (RW-31). */
  countNear(x: number, z: number, r: number): number {
    let n = 0;
    for (const c of this.cells) for (const t of c.items) if (!t.hidden && Math.abs(t.x - x) < r && Math.abs(t.z - z) < r && Math.hypot(t.x - x, t.z - z) < r) n++;
    return n;
  }

  /** Hides the trees within `r` metres of (x, z); returns a function that puts them back. */
  clearNear(x: number, z: number, r: number): () => void {
    const saved: Array<[THREE.InstancedMesh, number, THREE.Matrix4]> = [];
    const hiddenItems: Array<{ hidden?: boolean }> = [];
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const c of this.cells) {
      c.items.forEach((t, i) => {
        if (Math.hypot(t.x - x, t.z - z) > r) return;
        t.hidden = true;
        hiddenItems.push(t);
        const m = new THREE.Matrix4();
        c.mesh.getMatrixAt(i, m);
        saved.push([c.mesh, i, m]);
        c.mesh.setMatrixAt(i, zero);
        c.mesh.instanceMatrix.needsUpdate = true;
        c.far.setMatrixAt(i, zero);
        c.far.instanceMatrix.needsUpdate = true;
        saved.push([c.far, i, m.clone()]);
      });
    }
    return () => {
      for (const t of hiddenItems) t.hidden = false;
      for (const [mesh, i, m] of saved) {
        mesh.setMatrixAt(i, m);
        mesh.instanceMatrix.needsUpdate = true;
      }
    };
  }

  /** Shows only the cells inside the drawing camera's view and within `maxDist`. Call once per pass. */
  update(camera: THREE.PerspectiveCamera, maxDist: number): void {
    camera.updateMatrixWorld();
    this.viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.viewProj);
    this.drawn = 0;
    for (const c of this.cells) {
      const d = c.box.distanceToPoint(camera.position);
      const show = d < maxDist && this.frustum.intersectsBox(c.box);
      // Through a scope (narrow fov), keep full trees further out: they are big on screen.
      const far = d > this.farDistance * (60 / Math.max(1, camera.fov));
      c.mesh.visible = show && !far;
      c.far.visible = show && far;
      if (show) this.drawn++;
    }
  }
}

export class Grass {
  readonly mesh: THREE.InstancedMesh;
  /** The wind texture (RG = wind x, z encoded as in src/sim/wind.ts) over a square around the focus. */
  readonly windTex = new THREE.DataTexture(new Uint8Array(32 * 32 * 4).fill(128), 32, 32, THREE.RGBAFormat);
  readonly uniforms = { uTime: { value: 0 }, uWindTex: { value: this.windTex }, uWindOrigin: { value: new THREE.Vector2() }, uWindSide: { value: 1 }, uWindMax: { value: 14 } };
  private readonly offsets: Float32Array;
  private readonly focus = new THREE.Vector2(Number.NaN, Number.NaN);

  constructor(private readonly terrain: Terrain, count: number, private readonly radius: number, seed: number, private readonly mown: (x: number, z: number) => boolean = () => false) {
    // A clump is three thin tapered blades (one triangle each), leaning slightly outward.
    const blade = new THREE.BufferGeometry();
    blade.setAttribute('position', new THREE.Float32BufferAttribute([-0.04, 0, 0, 0.04, 0, 0, 0.015, 0.38, 0.05], 3));
    blade.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0.3, 1, 0, 0.3, 1, 0, 0.6, 0.8], 3));
    const geo = mergeGeometries([0, 1, 2, 3, 4].map((i) => blade.clone().translate(0.12 * Math.cos(i * 2.4), 0, 0.12 * Math.sin(i * 2.4)).rotateY((i * Math.PI * 2) / 5)));
    const material = new THREE.MeshLambertMaterial({ color: 0x6d8a45, side: THREE.DoubleSide });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = `uniform float uTime;\nuniform sampler2D uWindTex;\nuniform vec2 uWindOrigin;\nuniform float uWindSide;\nuniform float uWindMax;\n${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float bend = position.y * 2.6;
        vec4 ip = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        // The same wind the bullet feels, read from the wind texture at this clump (RW-03).
        vec2 w = (texture2D(uWindTex, (ip.xz - uWindOrigin) / uWindSide).rg * 255.0 - 127.5) / 127.5 * uWindMax;
        float speed = length(w);
        float phase = uTime * (2.0 + speed * 0.5) - dot(ip.xz, w / (speed + 1e-4)) * 0.08;
        transformed.xz += w * 0.045 * bend * (0.7 + 0.3 * sin(phase));`,
      );
    };
    this.mesh = new THREE.InstancedMesh(geo, material, count);
    this.mesh.frustumCulled = false;
    const rng = Rng.stream(seed, 'terrain');
    this.offsets = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = radius * Math.sqrt(rng.next());
      const a = rng.range(0, Math.PI * 2);
      this.offsets.set([Math.cos(a) * r, Math.sin(a) * r, rng.range(0.65, 1.2)], i * 3);
    }
  }

  /** Re-lays the grass disc when the focus has moved more than 2 m. */
  setFocus(x: number, z: number): void {
    const fx = Math.round(x / 2) * 2;
    const fz = Math.round(z / 2) * 2;
    if (fx === this.focus.x && fz === this.focus.y) return;
    this.focus.set(fx, fz);
    const m = new THREE.Matrix4();
    const n = this.offsets.length / 3;
    for (let i = 0; i < n; i++) {
      const px = fx + (this.offsets[i * 3] ?? 0);
      const pz = fz + (this.offsets[i * 3 + 1] ?? 0);
      const s = this.offsets[i * 3 + 2] ?? 1;
      const steep = slopeAt(this.terrain, px, pz, 1) > 0.8 || this.mown(px, pz);
      m.makeScale(steep ? 0 : s, steep ? 0 : s, steep ? 0 : s).setPosition(px, this.terrain.heightAt(px, pz), pz);
      this.mesh.setMatrixAt(i, m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Uploads a wind grid (from windGrid) covering a square of `side` metres centred on (cx, cz). */
  setWind(grid: Uint8Array, cx: number, cz: number, side: number): void {
    (this.windTex.image.data as Uint8Array).set(grid);
    this.windTex.magFilter = this.windTex.minFilter = THREE.LinearFilter;
    this.windTex.needsUpdate = true;
    this.uniforms.uWindOrigin.value.set(cx - side / 2, cz - side / 2);
    this.uniforms.uWindSide.value = side;
  }

  get focusRadius(): number {
    return this.radius;
  }
}
