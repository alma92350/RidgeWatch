import * as THREE from 'three';
import type { ScopeBackend } from './tiers';
import { scopeFov } from './lod';

/**
 * The scope (RW-47): one module, two backends sharing magnification, reticle and lens size.
 * - 'fov' narrows the main camera's field of view (phones: one render, nothing extra).
 * - 'rtt' renders a second camera into a square texture of capped size and draws it as a round lens over
 *   the normal view (PC, later Quest). While scoped, the world outside the lens is dimmed by the overlay.
 * The reticle and the dark surround are DOM elements (#scope-mask, #reticle) sized from `lensPx()`.
 */
export const MAG_MIN = 4;
export const MAG_MAX = 20;

export class Scope {
  active = false;
  mag = 8;
  readonly camera = new THREE.PerspectiveCamera(10, 1, 0.5, 4000);
  private target: THREE.WebGLRenderTarget | null = null;
  private readonly overlayScene = new THREE.Scene();
  private readonly overlayCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly lens: THREE.Mesh;

  constructor(public backend: ScopeBackend, private lensSize: number, private samples = 0) {
    this.lens = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    this.overlayScene.add(this.lens);
  }

  setBackend(backend: ScopeBackend, lensSize: number): void {
    this.backend = backend;
    if (lensSize !== this.lensSize) {
      this.lensSize = lensSize;
      this.target?.dispose();
      this.target = null;
    }
  }

  zoom(steps: number): void {
    this.mag = THREE.MathUtils.clamp(Math.round(this.mag * Math.pow(1.15, steps) * 10) / 10, MAG_MIN, MAG_MAX);
  }

  /** Lens diameter on screen in CSS pixels. */
  lensPx(w: number, h: number): number {
    return Math.round(Math.min(w, h) * 0.86);
  }

  fov(baseFov: number): number {
    return scopeFov(baseFov, this.mag);
  }

  /** True when this frame has a separate lens pass. */
  get lensPass(): boolean {
    return this.active && this.backend === 'rtt';
  }

  /** Before the frame: sets fields of view and the lens camera's pose. */
  prepare(main: THREE.PerspectiveCamera, baseFov: number): void {
    const want = this.active && this.backend === 'fov' ? this.fov(baseFov) : baseFov;
    if (main.fov !== want) {
      main.fov = want;
      main.updateProjectionMatrix();
    }
    if (this.active && this.backend === 'rtt') {
      this.camera.position.copy(main.position);
      this.camera.quaternion.copy(main.quaternion);
      // Square lens: its vertical fov is the scope's field of view.
      this.camera.fov = this.fov(baseFov);
      this.camera.far = main.far;
      this.camera.updateProjectionMatrix();
      this.camera.updateMatrixWorld();
    }
  }

  /** Renders the lens into its texture (rtt only). Call before the main render. */
  renderLens(renderer: THREE.WebGLRenderer, scene: THREE.Scene, draw?: (cam: THREE.Camera) => void): void {
    if (!this.active || this.backend !== 'rtt') return;
    if (!this.target) {
      // Multisampled on tiers that antialias: animals' edges stay clean at high magnification.
      this.target = new THREE.WebGLRenderTarget(this.lensSize, this.lensSize, { samples: this.samples });
      (this.lens.material as THREE.MeshBasicMaterial).map = this.target.texture;
      (this.lens.material as THREE.MeshBasicMaterial).needsUpdate = true;
    }
    renderer.setRenderTarget(this.target);
    if (draw) draw(this.camera);
    else renderer.render(scene, this.camera);
    renderer.setRenderTarget(null);
  }

  /** Draws the lens over the main view (rtt only). Call after the main render. */
  renderOverlay(renderer: THREE.WebGLRenderer, w: number, h: number): void {
    if (!this.active || this.backend !== 'rtt') return;
    const r = this.lensPx(w, h) / 2;
    this.overlayCam.left = -w / 2;
    this.overlayCam.right = w / 2;
    this.overlayCam.top = h / 2;
    this.overlayCam.bottom = -h / 2;
    this.overlayCam.updateProjectionMatrix();
    this.lens.scale.set(r, r, 1);
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.overlayScene, this.overlayCam);
    renderer.autoClear = auto;
  }

  get lensResolution(): number {
    return this.lensSize;
  }
}
