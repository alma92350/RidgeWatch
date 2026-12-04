import * as THREE from 'three';
import type { Terrain } from '../sim/terrain';
import { chooseLod } from './lod';

/**
 * Chunked terrain with zoom-aware level of detail (spike A, RW-46). The district is cut into square chunks;
 * each has four meshes (64, 32, 16, 8 cells a side) and shows the coarsest one whose error stays under
 * the tier's pixel limit, measured with the drawing camera's field of view (scope included).
 * Skirts hang from every chunk edge so neighbours at different levels never show cracks.
 * Normals come from the height function itself, so shading matches across chunk borders.
 */
export const CHUNK_M = 256;
const SEGMENTS = [64, 32, 16, 8] as const;
const SKIRT_M = 12;

interface Chunk {
  centre: THREE.Vector3;
  box: THREE.Box3;
  meshes: THREE.Mesh[];
  /** Approximate largest height error of each level, metres. */
  errors: number[];
  level: number;
}

/** Ground colours (a district's look, plan parts 5.1–5.3). Defaults are Pine Ridge's. */
export interface GroundPalette {
  grass: number;
  dry: number;
  rock: number;
  snow: number;
  snowLine: number;
  dryFrom: number;
}
const PINE: GroundPalette = { grass: 0x4f6b3a, dry: 0x8a8452, rock: 0x6f6a62, snow: 0xd9ddd6, snowLine: 300, dryFrom: 120 };

function palette(p: GroundPalette) {
  return { grass: new THREE.Color(p.grass), dry: new THREE.Color(p.dry), rock: new THREE.Color(p.rock), snow: new THREE.Color(p.snow), snowLine: p.snowLine, dryFrom: p.dryFrom };
}
let PAL = palette(PINE);

function colourAt(h: number, ny: number, out: THREE.Color): THREE.Color {
  out.copy(PAL.grass).lerp(PAL.dry, THREE.MathUtils.clamp((h - PAL.dryFrom) / 120, 0, 1));
  out.lerp(PAL.rock, THREE.MathUtils.clamp((0.86 - ny) / 0.16, 0, 1));
  return out.lerp(PAL.snow, THREE.MathUtils.clamp((h - PAL.snowLine) / 40, 0, 1) * THREE.MathUtils.clamp((ny - 0.7) / 0.2, 0, 1));
}

function chunkGeometry(t: Terrain, x0: number, z0: number, segs: number): { geo: THREE.BufferGeometry; error: number } {
  const n = segs + 1;
  const cell = CHUNK_M / segs;
  const ring: number[] = [];
  for (let i = 0; i < segs; i++) ring.push(i); // top edge, left → right
  for (let j = 0; j < segs; j++) ring.push(j * n + segs); // right edge, top → bottom
  for (let i = segs; i > 0; i--) ring.push(segs * n + i); // bottom edge, right → left
  for (let j = segs; j > 0; j--) ring.push(j * n); // left edge, bottom → top
  const count = n * n + ring.length;
  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const c = new THREE.Color();
  const e = 2;
  let error = 0;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = x0 + i * cell;
      const z = z0 + j * cell;
      const h = t.heightAt(x, z);
      const k = (j * n + i) * 3;
      pos[k] = x;
      pos[k + 1] = h;
      pos[k + 2] = z;
      const dx = t.heightAt(x + e, z) - t.heightAt(x - e, z);
      const dz = t.heightAt(x, z + e) - t.heightAt(x, z - e);
      const len = Math.hypot(dx, 2 * e, dz);
      nor[k] = -dx / len;
      nor[k + 1] = (2 * e) / len;
      nor[k + 2] = -dz / len;
      colourAt(h, nor[k + 1] ?? 1, c);
      col[k] = c.r;
      col[k + 1] = c.g;
      col[k + 2] = c.b;
      // Error estimate: how far the cell's middle sits from the flat interpolation of its corners.
      if (i < segs && j < segs) {
        const mid = t.heightAt(x + cell / 2, z + cell / 2);
        const corners = (h + t.heightAt(x + cell, z) + t.heightAt(x, z + cell) + t.heightAt(x + cell, z + cell)) / 4;
        error = Math.max(error, Math.abs(mid - corners));
      }
    }
  }
  ring.forEach((src, r) => {
    const k = (n * n + r) * 3;
    const s = src * 3;
    pos[k] = pos[s] ?? 0;
    pos[k + 1] = (pos[s + 1] ?? 0) - SKIRT_M;
    pos[k + 2] = pos[s + 2] ?? 0;
    for (let q = 0; q < 3; q++) {
      nor[k + q] = nor[s + q] ?? 0;
      col[k + q] = col[s + q] ?? 0;
    }
  });
  const idx: number[] = [];
  for (let j = 0; j < segs; j++) {
    for (let i = 0; i < segs; i++) {
      const a = j * n + i;
      const b = a + 1;
      const d = a + n;
      const f = d + 1;
      idx.push(a, d, b, b, d, f);
    }
  }
  for (let r = 0; r < ring.length; r++) {
    const a = ring[r] ?? 0;
    const b = ring[(r + 1) % ring.length] ?? 0;
    const a2 = n * n + r;
    const b2 = n * n + ((r + 1) % ring.length);
    idx.push(a, a2, b, b, a2, b2, a, b, a2, b, b2, a2); // both windings: skirts face either way
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return { geo, error };
}

export class TerrainView {
  readonly group = new THREE.Group();
  private readonly chunks: Chunk[] = [];
  private readonly material = TerrainView.detailMaterial();

  /** Vertex colours broken up by two scales of world-space noise, so slopes read as ground, not flat paint. */
  private static detailMaterial(): THREE.MeshLambertMaterial {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = 'varying vec3 vWorldP;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWorldP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = `varying vec3 vWorldP;
        float hashP(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noiseP(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hashP(i), hashP(i + vec2(1.0, 0.0)), f.x), mix(hashP(i + vec2(0.0, 1.0)), hashP(i + vec2(1.0, 1.0)), f.x), f.y); }
        ${sh.fragmentShader}`.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.86 + 0.18 * noiseP(vWorldP.xz * 0.11) + 0.1 * noiseP(vWorldP.xz * 0.9) - 0.05;');
    };
    return m;
  }
  /** Number of chunks shown at each level in the last update (for the debug overlay). */
  readonly levels = [0, 0, 0, 0];

  constructor(private readonly terrain: Terrain, private readonly finest = 0, look: GroundPalette = PINE) {
    PAL = palette(look);
    const half = terrain.size / 2;
    const per = Math.round(terrain.size / CHUNK_M);
    for (let cz = 0; cz < per; cz++) {
      for (let cx = 0; cx < per; cx++) {
        const x0 = -half + cx * CHUNK_M;
        const z0 = -half + cz * CHUNK_M;
        const box = new THREE.Box3();
        const meshes: THREE.Mesh[] = [];
        const errors: number[] = [];
        for (const segs of SEGMENTS) {
          const { geo, error } = chunkGeometry(terrain, x0, z0, segs);
          const mesh = new THREE.Mesh(geo, this.material);
          mesh.visible = false;
          mesh.matrixAutoUpdate = false;
          meshes.push(mesh);
          errors.push(error);
          this.group.add(mesh);
          if (geo.boundingBox) box.union(geo.boundingBox);
        }
        // Errors must not shrink with coarser levels, whatever the sampling found.
        for (let i = 1; i < errors.length; i++) errors[i] = Math.max(errors[i] ?? 0, (errors[i - 1] ?? 0) * 1.5, 0.05);
        this.chunks.push({ centre: box.getCenter(new THREE.Vector3()), box, meshes, errors, level: -1 });
      }
    }
  }

  /**
   * Picks each chunk's level for the camera that is drawing (its fov and viewport height). Chunks whose box
   * is outside that camera's view are hidden outright: a tighter test than three.js's bounding spheres
   * (about 180 m across here), which matters through a narrow scope. Call once per render pass.
   */
  update(camera: THREE.PerspectiveCamera, viewportH: number, maxPx: number, maxDist = Infinity): void {
    this.levels.fill(0);
    this.culled = 0;
    camera.updateMatrixWorld();
    this.viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.viewProj);
    const p = camera.position;
    for (const c of this.chunks) {
      const dist = c.box.distanceToPoint(p);
      const level = dist < maxDist && this.frustum.intersectsBox(c.box) ? Math.max(this.finest, chooseLod(c.errors, dist, camera.fov, viewportH, maxPx)) : -1;
      if (level !== c.level) {
        c.meshes.forEach((m, i) => (m.visible = i === level));
        c.level = level;
      }
      if (level < 0) this.culled++;
      else this.levels[level] = (this.levels[level] ?? 0) + 1;
    }
  }

  /** Chunks outside the view in the last update. */
  culled = 0;
  private readonly frustum = new THREE.Frustum();
  private readonly viewProj = new THREE.Matrix4();

  get heightAt(): (x: number, z: number) => number {
    return (x, z) => this.terrain.heightAt(x, z);
  }
}
