import * as THREE from 'three';
import { animalDetail } from './animals';
import { lookout, makeTerrain, raycastTerrain, type Terrain, type Vec3 } from '../sim/terrain';
import { makeWind, windGrid, type WindField } from '../sim/wind';
import { reticleSvg, unitsPerMrad } from './reticle';
import { insideLens, pinOffset } from '../sim/calls';
import type { XrRig } from './xr';
import { makeSky, makeWater, Mist } from './sky';
import type { DistrictLook } from '../sim/district';
import { markSpacing } from '../sim/optics';
import { Grass, Trees } from './foliage';
import { DEFAULT_GOVERNOR, FrameGovernor } from './governor';
import { MAG_MAX, MAG_MIN, Scope } from './scope';
import { TerrainView } from './terrain';
import { TIERS, XR_SETTINGS, type ScopeBackend, type Tier } from './tiers';

/**
 * Spike A (docs/DEVELOPMENT-PLAN.md, part 0.2): a greybox 2×2 km valley to measure, on real phones and PCs,
 * whether terrain, trees, grass and the scope fit the frame-rate and draw-call budgets at 1× and 20×.
 * Not the game: no animals, no rifle, no wind simulation. The stats overlay is the point.
 */
export interface ValleyOptions {
  tier: Tier;
  seed: number;
  onExit: () => void;
  /** Dawn: low warm sun behind the animals' side, warm haze (the readability test's light). */
  lighting?: 'day' | 'dawn' | 'night';
  /** The day's sky (plan part 5.7): rain streaks, snow on the ground, fog. Clear when absent. */
  sky?: 'clear' | 'rain' | 'snow' | 'fog';
  /** Zoom fixed (readability test: 12×); walking off. */
  locked?: boolean;
  /** Walking off (the range: you shoot from the firing point). */
  noWalk?: boolean;
  /** Ground to use instead of the seeded greybox district (the range). */
  terrain?: Terrain;
  /** Where to stand and look at the start, instead of the highest lookout. */
  start?: { x: number; z: number; eye: number; yaw: number; pitch?: number };
  /** No trees here, and grass mown (firing point, lane). */
  keepOut?: (x: number, z: number) => boolean;
  /** Primary action (fire): pressed and released. Shown as a FIRE button on touch screens. */
  onPrimary?: (down: boolean) => void;
  /** Called every frame before rendering. */
  onFrame?: (dt: number, now: number) => void;
  /** Help line at the bottom on PC. */
  hint?: string;
  /** Start with the stats overlay hidden (F3 shows it). */
  statsHidden?: boolean;
  /** The wind; a gentle default when absent. Grass reads it through a texture. */
  wind?: WindField;
  /** The district's look (colours, trees, grass, sky, water): Pine Ridge's when absent. */
  look?: DistrictLook;
  /** Key held for the scope (remappable; default Z). */
  scopeKey?: string;
  /** The scope key toggles the scope (press to raise, press again to lower) instead of holding it. */
  scopeToggle?: boolean;
  /** Lake level (m), or none. */
  water?: number | null;
}

export interface ValleyStats {
  frameMs: number;
  calls: number;
  triangles: number;
  pixelRatio: number;
  renderScale: number;
  tier: Tier;
  scoped: boolean;
  /** The scope shows the thermal image (night work). */
  thermal: boolean;
  backend: ScopeBackend;
  mag: number;
  levels: number[];
}

const BASE_FOV = 60;

/** A grey matcap for the thermal image: the cold world shaded by its shape alone, no lights needed. */
function thermalMatcap(): THREE.DataTexture {
  const n = 64;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = (x / (n - 1)) * 2 - 1;
      const v = (y / (n - 1)) * 2 - 1;
      // Faces toward the viewer and the sky read a little warmer (lighter) than the ones turned away.
      const g = Math.round(28 + 52 * Math.max(0, 1 - Math.hypot(u, v)) + 18 * Math.max(0, v));
      data.set([g, g, g, 255], (y * n + x) * 4);
    }
  const t = new THREE.DataTexture(data, n, n);
  t.needsUpdate = true;
  return t;
}
const EYE_M = 1.7;
const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;

declare global {
  interface Window {
    __ridgewatchStats?: () => ValleyStats | null;
    __ridgewatchDebug?: { setScope(on: boolean, mag?: number): void; setBackend(b: ScopeBackend): void; aimAt(x: number, y: number, z: number): void; moveTo(x: number, z: number): void; eye(): { x: number; y: number; z: number }; view(): { yaw: number; pitch: number; steady: boolean } };
  }
}

/** Heading of a view yaw, degrees clockwise from north: forward is (−sin yaw, −cos yaw), north is −z. */
export const headingDeg = (yaw: number): number => ((((-yaw * 180) / Math.PI) % 360) + 360) % 360;
/** The 8-point name of a heading. */
export const compassPoint = (deg: number): string => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round((((deg % 360) + 360) % 360) / 45) % 8] ?? 'N';

export class Valley {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(BASE_FOV, 1, 0.3, 3000);
  private readonly terrain;
  private readonly terrainView: TerrainView;
  private readonly grass: Grass;
  private readonly trees: Trees;
  private readonly scope: Scope;
  private readonly governor: FrameGovernor;
  private readonly spec;
  private yaw = 0;
  private pitch = -0.05;
  private readonly keys = new Set<string>();
  private walkTouch = false;
  /** Whether the arrow keys turn the rifle's dial while the scope is up (false with the binoculars up: they walk). */
  arrowsDial = true;
  private compassDeg = NaN;
  private pin: Vec3 | null = null;
  /** Quest mode (plan part 6.4): the headset rig, while presenting. */
  private xr: XrRig | null = null;
  /** Set by the VR controls each frame: teleport and snap turn go to the rig on the next frame. */
  xrInput: { teleportAim: boolean; teleport: boolean; turn: number; move?: { x: number; y: number } } = { teleportAim: false, teleport: false, turn: 0 };
  /** Comfort: how much of the simulated sway shakes the scope's view in VR (the head never moves). */
  xrSwayK = 0.5;
  /**
   * Steady view (plan part 7.4, the "reduced motion" setting): the sway and recoil move the reticle across a
   * still picture instead of moving the picture. The bullet goes where the reticle is, as before.
   */
  steadyView = false;
  /** VR comfort: a fixed vignette on the headset's view. */
  vrVignette = false;
  private contrast = false;
  private lensMrad = 100;
  private raf = 0;
  private last = 0;
  private frameMs = 16.7;
  private statsShown = true;
  /** Transient view offsets in radians (recoil, sway), added on top of where the player looks. */
  readonly viewOffset = { yaw: 0, pitch: 0 };
  /** How far the player has turned the view since the last `takeLookDelta` (radians, + right, + up). */
  private lookDelta = { x: 0, y: 0 };
  private eyeHeight = EYE_M;
  private optic = { plane: 'ffp' as 'ffp' | 'sfp', refMag: 10, weight: 1 };
  private reticleShift = { x: 0, y: 0 };
  private unitsPerTrueMrad = 1;
  readonly wind: WindField;
  private mist: Mist | null = null;
  /** Drawn only in the scope's lens pass, not in the dimmed world behind it (keeps High within budget). */
  readonly lensOnly: THREE.Object3D[] = [];
  /** Warm bodies (animals): white-hot in the thermal optic. */
  readonly warm: THREE.Object3D[] = [];
  /** Night: the scope is a thermal optic (RW-51), drawn as a shader mode, not with night lights. */
  readonly night: boolean;
  private readonly coldMat = new THREE.MeshMatcapMaterial({ matcap: thermalMatcap(), color: 0xffffff });
  private readonly hotMat = new THREE.MeshBasicMaterial({ color: 0xf6f4ee, fog: false });
  private readonly thermalBg = new THREE.Color(0x0c0c0c);
  private readonly thermalFog = new THREE.Fog(0x0c0c0c, 150, 900);
  /** An extra line for the stats overlay (e.g. the herd). */
  extraStats = '';
  private readonly sunDir = new THREE.Vector3();
  /** Seconds since the scene started: the clock the wind (and shots) run on. */
  windTime = 0;
  private windAt = -1;
  private statsAt = 0;
  private stats: ValleyStats | null = null;
  private readonly cleanup: Array<() => void> = [];

  constructor(private readonly canvas: HTMLCanvasElement, private readonly opts: ValleyOptions) {
    this.spec = TIERS[opts.tier];
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.spec.antialias, powerPreference: 'high-performance' });
    this.renderer.info.autoReset = false;
    this.governor = new FrameGovernor({ ...DEFAULT_GOVERNOR, minScale: this.spec.minScale });
    this.scope = new Scope(this.spec.scopeBackend, this.spec.lensSize, this.spec.antialias ? 4 : 0);

    const night = opts.lighting === 'night';
    this.night = night;
    const dawn = opts.lighting === 'dawn';
    const weather = opts.sky ?? 'clear';
    // Snow on the ground: the district's snow line drops to the valley floor.
    const look = opts.look && weather === 'snow' ? { ...opts.look, snowLine: Math.min(opts.look.snowLine, -999) } : opts.look;
    const sky = new THREE.Color(night ? 0x141c28 : dawn ? 0xd8b996 : 0xa9c2cf);
    // Each district tints the sky: half its own colour over the light of the hour.
    if (look && !night) sky.lerp(new THREE.Color(look.sky), dawn ? 0.35 : 0.8);
    // Rain, snow and fog grey the sky and pull the fog in.
    if (!night && weather !== 'clear') sky.lerp(new THREE.Color(weather === 'snow' ? 0xc9cfd4 : 0x8d949a), weather === 'fog' ? 0.75 : 0.6);
    this.scene.background = sky;
    const fogNear = weather === 'fog' ? 40 : weather === 'clear' ? (night ? 120 : dawn ? 450 : 500) : 200;
    const fogFar = weather === 'fog' ? 420 : weather === 'clear' ? (night ? 900 : this.spec.viewDistance) : Math.min(this.spec.viewDistance, 1300);
    this.scene.fog = new THREE.Fog(sky, fogNear, fogFar);
    this.camera.far = this.spec.viewDistance + 200;
    const dim = night ? 0.22 : weather === 'clear' ? 1 : 0.8;
    this.scene.add(new THREE.HemisphereLight(night ? 0x5a6c8c : dawn ? 0xf0d6b8 : 0xc4d8e6, night ? 0x10141a : dawn ? 0x3e3830 : 0x4a4636, (dawn ? 0.9 : 1.1) * dim));
    const sun = new THREE.DirectionalLight(night ? 0x9fb4d8 : dawn ? 0xffc48a : 0xfff0d0, (dawn ? 1.7 : 1.8) * (night ? 0.18 : weather === 'clear' ? 1 : 0.55));
    sun.position.set(dawn ? -0.85 : -0.6, dawn ? 0.2 : 0.45, dawn ? -0.3 : -0.4);
    this.sunDir.copy(sun.position).normalize();
    this.scene.add(sun);
    this.scene.add(makeSky(sky.clone(), new THREE.Color(night ? 0x05070c : weather !== 'clear' ? sky.getHex() : dawn ? 0x7d93ad : 0x5f86b4), sun.position, this.spec.viewDistance + 100));
    // Rain streaks and falling snow are screen overlays (no particle storms, PRD).
    $('weather-fx').className = weather === 'rain' || weather === 'snow' ? weather : '';

    this.terrain = opts.terrain ?? makeTerrain(opts.seed);
    this.terrainView = new TerrainView(this.terrain, this.spec.terrainFinest, look);
    this.scene.add(this.terrainView.group);
    this.trees = new Trees(this.terrain, Math.round(this.spec.trees * (look?.trees ?? 1)), opts.seed, this.spec.treeCellM, opts.keepOut);
    this.scene.add(this.trees.group);
    this.grass = new Grass(this.terrain, Math.round(this.spec.grass * (look?.grass2 ?? 1)), this.spec.grassRadius, opts.seed, opts.keepOut);
    this.wind = opts.wind ?? makeWind(opts.seed, this.terrain, { speed: 3, toward: 1.2, gustiness: 0.5, hour: 14 });
    if (opts.water != null) this.scene.add(makeWater(opts.water, this.terrain.size, look?.water, look ? look.snowLine < 0 : false));
    if (dawn && weather === 'clear') {
      this.mist = new Mist(this.terrain, opts.seed);
      this.scene.add(this.mist.group);
    }
    this.scene.add(this.grass.mesh);

    if (opts.start) {
      this.eyeHeight = opts.start.eye;
      this.camera.position.set(opts.start.x, this.terrain.heightAt(opts.start.x, opts.start.z) + opts.start.eye, opts.start.z);
      this.yaw = opts.start.yaw;
      this.pitch = opts.start.pitch ?? 0;
    } else this.placeAtLookout();
    this.statsShown = !opts.statsHidden;
    $('stats').hidden = !this.statsShown;
    $('hint').textContent = opts.hint ?? 'Click to look · W A S D walk · hold right mouse or Z: scope · wheel: zoom · F3: stats · Esc: free the mouse';
    $('t-fire').hidden = !opts.onPrimary;
    $('t-walk').hidden = !!(opts.noWalk || opts.locked);
    // A menu control left focused would take the arrow keys (and the valley ignores keys aimed at controls).
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.bindInput();
    this.resize();
    window.__ridgewatchStats = () => this.stats;
    window.__ridgewatchDebug = {
      setScope: (on, mag) => {
        if (mag) this.scope.mag = THREE.MathUtils.clamp(mag, MAG_MIN, MAG_MAX);
        this.setScoped(on);
      },
      setBackend: (b) => this.scope.setBackend(b, this.spec.lensSize),
      aimAt: (x, y, z) => this.aimAt(x, y, z),
      moveTo: (x: number, z: number) => this.moveTo(x, z),
      eye: () => this.eye,
      view: () => ({ yaw: this.camera.rotation.y, pitch: this.camera.rotation.x, steady: this.steadyView }),
    };
  }

  /** The thermal optic is on: night, looking through the scope. */
  get thermalOn(): boolean {
    return this.night && this.scope.active;
  }

  /**
   * One thermal frame into the current render target: the cold world in flat greys, then only the warm bodies
   * in white over it (they keep the depth test, so a ridge still hides an animal behind it).
   */
  private drawThermal(cam: THREE.Camera): void {
    const r = this.renderer;
    const bg = this.scene.background;
    const fog = this.scene.fog;
    const auto = r.autoClear;
    this.scene.background = this.thermalBg;
    this.scene.fog = this.thermalFog;
    this.scene.overrideMaterial = this.coldMat;
    for (const o of this.warm) o.visible = false;
    this.grass.mesh.visible = false;
    // Instance colours would tint the greys: the thermal image has none.
    const tinted: Array<[THREE.InstancedMesh, THREE.InstancedBufferAttribute]> = [];
    this.scene.traverse((o) => {
      if (o instanceof THREE.InstancedMesh && o.instanceColor) {
        tinted.push([o, o.instanceColor]);
        o.instanceColor = null;
      }
    });
    r.render(this.scene, cam);
    const hidden = this.scene.children.filter((c) => c.visible && !(c instanceof THREE.Light));
    for (const c of hidden) c.visible = false;
    for (const o of this.warm) o.visible = true;
    this.scene.overrideMaterial = this.hotMat;
    this.scene.background = null;
    r.autoClear = false;
    r.render(this.scene, cam);
    r.autoClear = auto;
    for (const c of hidden) c.visible = true;
    for (const [m, c] of tinted) m.instanceColor = c;
    this.grass.mesh.visible = true;
    this.scene.overrideMaterial = null;
    this.scene.background = bg;
    this.scene.fog = fog;
  }

  start(): void {
    this.last = performance.now();
    // The renderer's loop: a headset drives it in VR, the page otherwise.
    this.renderer.setAnimationLoop((now) => this.frame(now));
  }

  /**
   * Quest mode (plan part 6.4): takes a VR session started from the player's click. The scope lens is
   * rendered once per frame at the Quest tier's size (512² Quest 2, 768² Quest 3; build the valley with that
   * tier). Ending the session leaves the valley.
   */
  /** The animals' model detail for this tier (render/animals.ts). */
  get animalDetail(): number {
    return animalDetail(this.opts.tier);
  }

  async enterVr(session: XRSession): Promise<boolean> {
    const { XrRig } = await import('./xr');
    const q = this.opts.tier === 'quest3' ? 'quest3' : 'quest2';
    const rig = new XrRig(this.renderer, this.scene, this.camera, this.terrain, TIERS[q].lensSize);
    rig.onEnd = () => {
      this.xr = null;
      rig.dispose();
      this.opts.onExit();
    };
    try {
      await rig.start(session, { x: this.camera.position.x, z: this.camera.position.z }, this.yaw, XR_SETTINGS[q]);
    } catch {
      rig.dispose();
      return false;
    }
    this.xr = rig;
    rig.setVignette(this.vrVignette);
    rig.setContrast(this.contrast);
    this.setScoped(false);
    return true;
  }

  /** The headset rig while presenting (VR glue and tests). */
  get vr(): XrRig | null {
    return this.xr;
  }

  /** Zoom the scope smoothly (VR thumbstick): `steps` of 15 %, fractions allowed. */
  zoomBy(steps: number): void {
    this.scope.mag = THREE.MathUtils.clamp(this.scope.mag * Math.pow(1.15, steps), MAG_MIN, MAG_MAX);
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.renderer.setAnimationLoop(null);
    const xr = this.xr;
    this.xr = null;
    if (xr) {
      xr.onEnd = () => {};
      xr.dispose();
    }
    this.cleanup.forEach((f) => f());
    $('t-tray').hidden = true;
    $('weather-fx').className = '';
    this.coldMat.matcap?.dispose();
    this.coldMat.dispose();
    this.hotMat.dispose();
    document.getElementById('valley')?.classList.remove('scoped');
    if (document.pointerLockElement) document.exitPointerLock();
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        const m = o.material as THREE.Material | THREE.Material[];
        (Array.isArray(m) ? m : [m]).forEach((x) => x.dispose());
      }
    });
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    // A canvas whose context was lost cannot give a new one: swap in a fresh canvas for the next visit.
    const fresh = this.canvas.cloneNode(false) as HTMLCanvasElement;
    this.canvas.replaceWith(fresh);
    window.__ridgewatchStats = undefined;
    window.__ridgewatchDebug = undefined;
  }

  // ---- API for the readability test (part 0.3) ----
  get terrainModel() {
    return this.terrain;
  }

  get eye(): { x: number; y: number; z: number } {
    if (this.xr) return { x: this.xr.head.x, y: this.xr.head.y, z: this.xr.head.z };
    const p = this.camera.position;
    return { x: p.x, y: p.y, z: p.z };
  }

  get yawAngle(): number {
    return this.xr ? this.xr.headYaw : this.yaw;
  }

  get pitchAngle(): number {
    return this.xr ? 0 : this.pitch;
  }

  /** Co-op (plan part 6.2): the partner's mark, a faint caret in the scope only while it is inside the lens. */
  setPin(p: Vec3 | null): void {
    this.pin = p;
    if (!p) document.getElementById('pin-caret')?.setAttribute('hidden', '');
  }

  /** Co-op: the spotter follows the host's wind clock, so both read the same gusts. */
  syncWindTime(t: number): void {
    if (Math.abs(t - this.windTime) > 0.25) this.windTime = t;
  }

  private updateCaret(): void {
    const el = document.getElementById('pin-caret');
    if (!el || !this.pin) return;
    const local = this.camera.worldToLocal(new THREE.Vector3(this.pin.x, this.pin.y, this.pin.z));
    const off = this.scope.active ? pinOffset(local) : null;
    if (!off || !insideLens(off, this.lensMrad)) {
      el.setAttribute('hidden', '');
      return;
    }
    el.removeAttribute('hidden');
    const px = (this.lensPx() / 200) * this.unitsPerTrueMrad;
    el.style.transform = `translate(calc(-50% + ${off.x * px}px), calc(-100% - ${off.y * px}px))`;
  }

  get treeField(): Trees {
    return this.trees;
  }

  add(o: THREE.Object3D): void {
    this.scene.add(o);
  }

  remove(o: THREE.Object3D): void {
    this.scene.remove(o);
  }

  /** Points the view at a world point, offset by small angles (radians). */
  aimAt(x: number, y: number, z: number, offYaw = 0, offPitch = 0): void {
    const p = this.camera.position;
    const dx = x - p.x;
    const dz = z - p.z;
    this.yaw = Math.atan2(-dx, -dz) + offYaw;
    this.pitch = Math.atan2(y - p.y, Math.hypot(dx, dz)) + offPitch;
  }

  /**
   * Raises or lowers the scope. `binocular`: the binoculars instead, a wide two-lens view: the whole screen
   * is magnified (one render, the 'fov' path) and masked to the binoculars' two overlapping circles.
   */
  setScope(on: boolean, mag?: number, binocular = false): void {
    if (mag) this.scope.mag = THREE.MathUtils.clamp(mag, MAG_MIN, MAG_MAX);
    if (this.xr) return; // VR: the scope is up when it is at the eye
    this.binocular = on && binocular;
    const backend = this.binocular ? 'fov' : this.spec.scopeBackend;
    if (this.scope.backend !== backend) this.scope.setBackend(backend, this.spec.lensSize);
    this.setScoped(on);
  }
  private binocular = false;

  /** Where the scope points now (unit vector), sway and recoil included. */
  aimDir(): Vec3 {
    // VR: the rifle in the player's hands points the shot; the sway shakes it, not the head.
    if (this.xr?.binocularsUp) return this.xr.binoDir();
    if (this.xr) return this.xr.aimDir({ yaw: this.viewOffset.yaw * this.xrSwayK, pitch: this.viewOffset.pitch * this.xrSwayK });
    // From the look angles, not the camera: the camera only takes them on at the next frame.
    const yaw = this.yaw + this.viewOffset.yaw;
    const pitch = this.pitch + this.viewOffset.pitch;
    return { x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) };
  }

  /** Scope glint: scoped with the sun behind the player, so the lens flashes toward what it looks at. */
  get glint(): boolean {
    if (!this.scoped) return false;
    const a = this.aimDir();
    return a.x * this.sunDir.x + a.z * this.sunDir.z < -0.25;
  }

  get scoped(): boolean {
    // VR: the scope is "up" while the eye is behind it.
    return this.xr ? this.xr.live > 0.3 || this.xr.binocularsUp : this.scope.active;
  }

  get magnification(): number {
    return this.scope.mag;
  }

  /** Turns the view by angles in radians (+ right, + up): gamepad sticks and gyro aim. */
  turn(x: number, y: number): void {
    this.yaw -= x;
    this.pitch = THREE.MathUtils.clamp(this.pitch + y, -1.3, 1.3);
    this.lookDelta.x += x;
    this.lookDelta.y += y;
  }

  zoom(steps: number): void {
    if (this.opts.locked) return;
    this.scope.zoom(steps);
    this.layoutScope();
  }

  /** Guided: a dot on the reticle where the bullet will land (mrad, + right, + up), or null to hide it. */
  setAimPoint(p: { x: number; y: number } | null): void {
    const dot = document.getElementById('aimdot');
    if (!dot) return;
    dot.toggleAttribute('hidden', !p || !this.scope.active);
    if (!p) return;
    const px = (this.lensPx() / 200) * this.unitsPerTrueMrad;
    const s = this.shiftNow();
    dot.style.transform = `translate(calc(-50% + ${(p.x + s.x) * px}px), calc(-50% - ${(p.y + s.y) * px}px))`;
  }

  /** Mrad the player turned the view since the last call (+ right, + up). */
  takeLookDelta(): { x: number; y: number } {
    if (this.xr) {
      this.lookDelta = { x: 0, y: 0 };
      return this.xr.takeAimDelta();
    }
    const d = { x: this.lookDelta.x * 1000, y: this.lookDelta.y * 1000 };
    this.lookDelta = { x: 0, y: 0 };
    return d;
  }

  private moved = 0;
  /** Counts the player's jumps (teleports, debug moves): a jump is not a sprint for the footstep sound. */
  get jumps(): number {
    return this.moved + (this.xr?.jumps ?? 0);
  }

  /** Moves the player to a point on the ground (debug, tests). */
  moveTo(x: number, z: number): void {
    this.moved++;
    if (this.xr) return this.xr.moveTo(x, z);
    this.camera.position.set(x, this.terrain.heightAt(x, z) + this.eyeHeight, z);
  }

  setEyeHeight(h: number): void {
    this.eyeHeight = h;
  }

  /** The scope's field of view at its current magnification (degrees, vertical). */
  get scopeFovDeg(): number {
    if (this.xr?.binocularsUp) return this.xr.binoFovDeg;
    return this.scope.fov(BASE_FOV);
  }

  /** Starts on a high point inside the district, looking toward its centre. */
  private placeAtLookout(): void {
    const best = lookout(this.terrain);
    this.camera.position.set(best.x, best.h + EYE_M, best.z);
    this.yaw = best.yaw;
  }

  private setScoped(on: boolean): void {
    this.scope.active = on;
    // toggleAttribute, not .hidden: the reticle is an SVG element, which has no `hidden` property.
    for (const id of ['reticle', 'scope-mask', 'mag']) document.getElementById(id)?.toggleAttribute('hidden', !on);
    document.getElementById('valley')?.classList.toggle('scoped', on);
    this.layoutScope();
  }

  private layoutScope(): void {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    const d = this.scope.lensPx(w, h);
    const ret = $('reticle');
    ret.style.width = ret.style.height = `${d}px`;
    const mask = $('scope-mask');
    if (this.binocular) {
      // Two overlapping round fields with soft edges, as through binoculars; dark around them.
      const r = d * 0.47;
      const off = d * 0.3;
      mask.style.background = '';
      mask.innerHTML = `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><defs><filter id="bino-soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${Math.max(2, d * 0.012)}"/></filter><mask id="bino-hole"><rect width="${w}" height="${h}" fill="#fff"/><g filter="url(#bino-soft)"><circle cx="${w / 2 - off}" cy="${h / 2}" r="${r}" fill="#000"/><circle cx="${w / 2 + off}" cy="${h / 2}" r="${r}" fill="#000"/></g></mask></defs><rect width="${w}" height="${h}" fill="rgb(4,6,5)" mask="url(#bino-hole)"/></svg>`;
    } else {
      // The lens: a soft vignette toward its edge, a dark rim, and the dimmed world around it.
      const surround = this.scope.backend === 'fov' ? 'rgba(4,6,5,1)' : 'rgba(4,6,5,0.6)';
      mask.innerHTML = '';
      mask.style.background = `radial-gradient(circle at center, transparent ${d * 0.36}px, rgba(0,0,0,0.22) ${d / 2 - 3}px, rgba(0,0,0,0.85) ${d / 2}px, ${surround} ${d / 2 + 6}px)`;
    }
    $('mag').textContent = `${this.scope.mag.toFixed(1)}×`;
    // True mil marks: the lens spans the scope's fov (render-to-texture), or a share of the narrowed view.
    const fovMrad = (this.scope.fov(BASE_FOV) * Math.PI * 1000) / 180;
    const lensMrad = this.scope.backend === 'rtt' ? fovMrad : (fovMrad * d) / Math.max(1, h);
    this.unitsPerTrueMrad = unitsPerMrad(lensMrad);
    this.lensMrad = lensMrad;
    ret.innerHTML = reticleSvg(markSpacing(this.optic, lensMrad, this.scope.mag), this.optic.weight);
    this.applyReticleShift();
  }

  /** First or second focal plane, and line weight (part 1.5). */
  setOptic(o: { plane: 'ffp' | 'sfp'; refMag: number; weight: number }): void {
    this.optic = { ...o };
    this.layoutScope();
  }

  /** Moves the drawn reticle against the image (parallax), in mrad (+ right, + up). */
  setReticleShift(x: number, y: number): void {
    this.reticleShift = { x, y };
    this.applyReticleShift();
  }

  /** The reticle's offset on the lens (mrad): parallax, plus the sway and recoil in the steady view. */
  private shiftNow(): { x: number; y: number } {
    if (!this.steadyView || this.xr) return this.reticleShift;
    return { x: this.reticleShift.x - this.viewOffset.yaw * 1000, y: this.reticleShift.y + this.viewOffset.pitch * 1000 };
  }

  private applyReticleShift(): void {
    const d = this.scope.lensPx(this.canvas.clientWidth, this.canvas.clientHeight);
    const px = (d / 200) * this.unitsPerTrueMrad;
    const s = this.shiftNow();
    $('reticle').style.transform = `translate(calc(-50% + ${s.x * px}px), calc(-50% - ${s.y * px}px))`;
  }

  /** A high-contrast reticle (plan part 7.4): a light outline around every line, readable on dark ground. */
  setContrast(on: boolean): void {
    this.contrast = on;
    document.getElementById('reticle')?.classList.toggle('contrast', on);
    document.getElementById('aimdot')?.classList.toggle('contrast', on);
    this.xr?.setContrast(on);
  }

  /** The lens diameter on screen, CSS px. */
  lensPx(): number {
    return this.scope.lensPx(this.canvas.clientWidth, this.canvas.clientHeight);
  }

  /** Where the view points, in degrees clockwise from north (north is −z, east is +x, as in the hints). */
  heading(): number {
    return headingDeg(this.yaw);
  }

  private updateCompass(): void {
    const deg = Math.round(this.heading());
    if (deg === this.compassDeg) return;
    this.compassDeg = deg;
    document.getElementById('compass-card')?.setAttribute('transform', `rotate(${-deg})`);
    const read = document.getElementById('compass-read');
    if (read) read.textContent = `${compassPoint(deg)} ${deg}°`;
    document.getElementById('compass')?.setAttribute('aria-label', `Compass: facing ${compassPoint(deg)}, ${deg} degrees`);
  }

  private bindInput(): void {
    const on = <K extends keyof WindowEventMap>(target: EventTarget, type: K | string, fn: (e: never) => void, opts?: AddEventListenerOptions) => {
      target.addEventListener(type, fn as EventListener, opts);
      this.cleanup.push(() => target.removeEventListener(type, fn as EventListener, opts));
    };
    const lookBy = (dx: number, dy: number, scale: number) => {
      const k = scale * (this.scope.active ? this.scope.fov(BASE_FOV) / BASE_FOV : 1);
      this.yaw -= dx * k;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * k, -1.3, 1.3);
      this.lookDelta.x += dx * k;
      this.lookDelta.y -= dy * k;
    };
    on(window, 'resize', () => this.resize());
    // A key whose release the page never sees stays "held" and walks the player on its own (owner report: ↑
    // sometimes walked sideways, a stuck ←/→). Releases are lost when the window loses focus, when the OS
    // takes the keyboard (Cmd on a Mac swallows other keys' keyup), or while a form control has focus.
    const release = () => this.keys.clear();
    on(window, 'blur', release);
    on(document, 'visibilitychange', release);
    on(document, 'pointerlockchange', release);
    on(window, 'keydown', (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'SELECT' || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      if (e.metaKey) return;
      if (e.code.startsWith('Arrow')) e.preventDefault(); // never scroll or move a focused control
      this.keys.add(e.code);
      if (e.code === (this.opts.scopeKey ?? 'KeyZ') && !this.opts.locked && !e.repeat) this.setScoped(this.opts.scopeToggle ? !this.scope.active : true);
      if (e.code === 'F3') {
        e.preventDefault();
        this.statsShown = !this.statsShown;
        $('stats').hidden = !this.statsShown;
      }
    });
    on(window, 'keyup', (e: KeyboardEvent) => {
      this.keys.delete(e.code);
      if (e.key === 'Meta' || e.key === 'OS') release();
      if (e.code === (this.opts.scopeKey ?? 'KeyZ') && !this.opts.locked && !this.opts.scopeToggle) this.setScoped(false);
    });
    on(this.canvas, 'contextmenu', (e: Event) => e.preventDefault());
    on(this.canvas, 'mousedown', (e: MouseEvent) => {
      if (document.pointerLockElement !== this.canvas) {
        this.canvas.requestPointerLock?.();
        return;
      }
      if (e.button === 0) this.opts.onPrimary?.(true);
      if (e.button === 2 && !this.opts.locked) this.setScoped(true);
    });
    on(window, 'mouseup', (e: MouseEvent) => {
      if (e.button === 0 && document.pointerLockElement === this.canvas) this.opts.onPrimary?.(false);
      if (e.button === 2 && !this.opts.locked) this.setScoped(false);
    });
    on(window, 'mousemove', (e: MouseEvent) => {
      if (document.pointerLockElement === this.canvas) lookBy(e.movementX, e.movementY, 0.0022);
    });
    on(this.canvas, 'wheel', (e: WheelEvent) => {
      e.preventDefault();
      if (this.opts.locked) return;
      this.scope.zoom(e.deltaY < 0 ? 1 : -1);
      this.layoutScope();
    }, { passive: false });
    // Touch: drag anywhere on the view to look.
    let drag: { id: number; x: number; y: number } | null = null;
    on(this.canvas, 'pointerdown', (e: PointerEvent) => {
      if (e.pointerType === 'mouse') return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    on(window, 'pointermove', (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      lookBy(e.clientX - drag.x, e.clientY - drag.y, 0.005);
      drag.x = e.clientX;
      drag.y = e.clientY;
    });
    on(window, 'pointerup', (e: PointerEvent) => {
      if (drag && e.pointerId === drag.id) drag = null;
    });
    const hold = (id: string, set: (v: boolean) => void) => {
      on($(id), 'pointerdown', (e: PointerEvent) => {
        e.preventDefault();
        set(true);
      });
      for (const t of ['pointerup', 'pointerleave', 'pointercancel']) on($(id), t, () => set(false));
    };
    hold('t-walk', (v) => (this.walkTouch = v));
    hold('t-fire', (v) => this.opts.onPrimary?.(v));
    on($('t-scope'), 'click', () => this.setScoped(!this.scope.active));
    on($('t-more'), 'click', () => {
      const tray = $('t-tray');
      tray.hidden = !tray.hidden;
      $('t-more').setAttribute('aria-expanded', String(!tray.hidden));
    });
    on($('t-zin'), 'click', () => {
      this.scope.zoom(2);
      this.layoutScope();
    });
    on($('t-zout'), 'click', () => {
      this.scope.zoom(-2);
      this.layoutScope();
    });
    on($('stats'), 'click', () => {
      this.statsShown = !this.statsShown;
      $('stats').classList.toggle('small', !this.statsShown);
    });
    on($('back'), 'click', () => this.opts.onExit());
  }

  private resize(): void {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    const pr = Math.min(window.devicePixelRatio || 1, this.spec.pixelRatioCap) * this.governor.scale;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.layoutScope();
  }

  private frame(now: number): void {
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.frameMs = this.frameMs * 0.9 + (now - this.last) * 0.1;
    // The headset sizes its own eye buffers: the governor rests while presenting.
    if (!this.xr && this.governor.sample(now - this.last) !== null) this.resize();
    this.last = now;

    // Walk (spike: no collision, follows the ground at eye height).
    // The arrow keys walk only while the scope is down; with the scope up they turn the dial (owner report:
    // walking with ↑ also clicked the elevation dial up, and the next shot flew over the target).
    const arrows = !this.scope.active || !this.arrowsDial;
    const fwd = (this.keys.has('KeyW') || (arrows && this.keys.has('ArrowUp')) || this.walkTouch ? 1 : 0) - (this.keys.has('KeyS') || (arrows && this.keys.has('ArrowDown')) ? 1 : 0);
    const side = (this.keys.has('KeyD') || (arrows && this.keys.has('ArrowRight')) ? 1 : 0) - (this.keys.has('KeyA') || (arrows && this.keys.has('ArrowLeft')) ? 1 : 0);
    const speed = this.opts.locked || this.opts.noWalk || this.xr ? 0 : (this.keys.has('ShiftLeft') ? 9 : 3) * dt;
    if (this.xr) {
      // VR: the headset places the head; teleports and snap turns move the rig.
      this.xr.update(dt, this.xrInput);
      this.xrInput = { teleportAim: this.xrInput.teleportAim, teleport: false, turn: 0, move: this.xrInput.move };
    }
    const p = this.xr ? new THREE.Vector3(this.xr.head.x, this.xr.head.y, this.xr.head.z) : this.camera.position;
    if (!this.xr) {
      const lim = this.terrain.size / 2 - 30;
      p.x = THREE.MathUtils.clamp(p.x + (-Math.sin(this.yaw) * fwd + Math.cos(this.yaw) * side) * speed, -lim, lim);
      p.z = THREE.MathUtils.clamp(p.z + (-Math.cos(this.yaw) * fwd - Math.sin(this.yaw) * side) * speed, -lim, lim);
      p.y = this.terrain.heightAt(p.x, p.z) + this.eyeHeight;
    }
    this.opts.onFrame?.(dt, now);
    if (!this.xr) {
      const k = this.steadyView ? 0 : 1;
      this.camera.rotation.set(this.pitch + this.viewOffset.pitch * k, this.yaw + this.viewOffset.yaw * k, 0, 'YXZ');
      if (this.steadyView && this.scope.active) this.applyReticleShift();
      this.camera.updateMatrixWorld();
      this.updateCaret();
    }
    this.updateCompass();

    const r = this.renderer;
    r.info.reset();
    this.scope.prepare(this.camera, BASE_FOV);

    // Grass goes where the player looks: around the feet, or around the scope's aim point.
    let focus = { x: p.x, z: p.z };
    if (this.scoped) {
      const dir = this.xr ? this.aimDir() : new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
      const hit = raycastTerrain(this.terrain, p, dir, this.spec.viewDistance);
      if (hit) focus = hit;
    }
    this.grass.setFocus(focus.x, focus.z);
    this.grass.uniforms.uTime.value += dt;
    this.windTime += dt;
    if (this.mist) {
      const w = this.wind.at({ x: p.x, y: p.y + 20, z: p.z }, this.windTime);
      this.mist.update(dt, w);
    }
    // The wind texture around the grass, refreshed 10 times a second from the same field the bullets read.
    if (this.windTime - this.windAt >= 0.1) {
      this.windAt = this.windTime;
      const side = this.grass.focusRadius * 2 + 8;
      this.grass.setWind(windGrid(this.wind, this.terrain, focus, side, 32, this.windTime, 0.4), focus.x, focus.z, side);
    }

    if (this.xr) {
      // VR: the lens (when it is at the eye) at full detail, then the stereo view.
      this.xr.renderLens(this.scope.fov(BASE_FOV), { yaw: this.viewOffset.yaw * this.xrSwayK, pitch: this.viewOffset.pitch * this.xrSwayK }, (cam) => {
        this.terrainView.update(cam as THREE.PerspectiveCamera, this.xr?.lensSize ?? 512, this.spec.terrainMaxPx, this.spec.viewDistance);
        this.trees.update(cam as THREE.PerspectiveCamera, this.spec.viewDistance);
        if (this.thermalOn) this.drawThermal(cam);
        else {
          r.setClearColor(0x000000);
          r.clear();
          r.render(this.scene, cam);
        }
      });
      // The binoculars (when they are at the eyes) at full detail too: never both, the rifle is down.
      this.xr.renderBinoculars(dt, (cam) => {
        this.terrainView.update(cam as THREE.PerspectiveCamera, this.xr?.lensSize ?? 512, this.spec.terrainMaxPx, this.spec.viewDistance);
        this.trees.update(cam as THREE.PerspectiveCamera, this.spec.viewDistance);
        if (this.thermalOn) this.drawThermal(cam);
        else {
          r.setClearColor(0x000000);
          r.clear();
          r.render(this.scene, cam);
        }
      });
      // The headset's eye buffer is about 1,800 px tall (Quest 2 and 3).
      this.terrainView.update(this.camera, 1800, this.spec.terrainMaxPx, this.spec.viewDistance);
      this.trees.update(this.camera, this.spec.viewDistance);
      r.render(this.scene, this.camera);
    } else if (this.scope.lensPass) {
      // Lens pass at full detail for the scope's narrow view, then the world behind the lens at the
      // lowest detail and without grass (PRD: the world outside the lens drops a tier while scoped).
      this.terrainView.update(this.scope.camera, this.scope.lensResolution, this.spec.terrainMaxPx, this.spec.viewDistance);
      this.trees.update(this.scope.camera, this.spec.viewDistance);
      this.scope.renderLens(r, this.scene, this.thermalOn ? (cam) => this.drawThermal(cam) : undefined);
      this.terrainView.update(this.camera, r.domElement.height, this.spec.terrainMaxPx * 8, this.spec.viewDistance);
      this.trees.update(this.camera, 300);
      this.grass.mesh.visible = false;
      for (const o of this.lensOnly) o.visible = false;
      r.render(this.scene, this.camera);
      this.grass.mesh.visible = true;
      for (const o of this.lensOnly) o.visible = true;
      this.scope.renderOverlay(r, this.canvas.clientWidth, this.canvas.clientHeight);
    } else {
      this.terrainView.update(this.camera, r.domElement.height, this.spec.terrainMaxPx, this.spec.viewDistance);
      this.trees.update(this.camera, this.spec.viewDistance);
      if (this.thermalOn) this.drawThermal(this.camera);
      else r.render(this.scene, this.camera);
    }

    this.stats = {
      frameMs: this.frameMs,
      calls: r.info.render.calls,
      triangles: r.info.render.triangles,
      pixelRatio: r.getPixelRatio(),
      renderScale: this.governor.scale,
      tier: this.opts.tier,
      scoped: this.scope.active,
      thermal: this.thermalOn,
      backend: this.scope.backend,
      mag: this.scope.mag,
      levels: [...this.terrainView.levels],
    };
    if (now - this.statsAt > 250) {
      this.statsAt = now;
      this.drawStats(this.stats);
    }
  }

  private drawStats(s: ValleyStats): void {
    const b = this.spec.budget;
    const over = (v: number, max: number) => (v > max ? ' OVER' : '');
    $('stats').textContent = this.statsShown
      ? [
          `${this.spec.label}`,
          `${(1000 / s.frameMs).toFixed(0)} fps · ${s.frameMs.toFixed(1)} ms · scale ${s.renderScale.toFixed(2)} · px ${s.pixelRatio.toFixed(2)}`,
          `draw calls ${s.calls} / ${b.drawCalls}${over(s.calls, b.drawCalls)}`,
          `triangles ${(s.triangles / 1000).toFixed(0)}k / ${(b.triangles / 1000).toFixed(0)}k${over(s.triangles, b.triangles)}`,
          `scope ${s.scoped ? `${s.mag.toFixed(1)}× ${s.backend}` : 'off'} · terrain levels ${s.levels.join('/')}`,
          ...(this.extraStats ? [this.extraStats] : []),
        ].join('\n')
      : `${(1000 / s.frameMs).toFixed(0)} fps`;
  }
}
