import * as THREE from 'three';
import { raycastTerrain, type Terrain, type Vec3 } from '../sim/terrain';
import { eyeBox, type PadSnapshot } from '../ui/xrpad';

/**
 * Quest mode (plan part 6.4; RW-16) through WebXR in the headset's browser. The player stands in the valley
 * and holds the rifle with both hands:
 *
 * - The headset drives the camera, under a rig group that sits on the ground where the player is (reference
 *   space `local-floor`, so the head's own height is real: kneel or go prone for real). Snap turns and
 *   teleports move the rig; nothing ever moves the head (comfort).
 * - The rifle is in the right hand. With the left hand on the fore-end it points from the right hand to the
 *   left; otherwise it follows the right controller's pointing ray.
 * - The scope is lift-to-eye: its lens shows the magnified view, rendered into a texture once per frame
 *   (512² on Quest 2, 768² on Quest 3), only when the eye is behind the ocular. Off the eye box it darkens.
 *   The simulated sway shakes what the lens sees, never the head.
 * - The screen HUD is DOM, which a headset cannot show: a wrist panel on the left hand carries it instead.
 */

const RIFLE_OCULAR = new THREE.Vector3(0, 0.065, 0.07);
const LENS_R = 0.024;
const TELEPORT_M = 30;

export class XrRig {
  readonly rig = new THREE.Group();
  onEnd: () => void = () => {};
  /** 0–1: how much of the sight picture the eye gets (0 when the rifle is not at the eye). */
  live = 0;
  private session: XRSession | null = null;
  private floor = true;
  private readonly rifle = new THREE.Group();
  private readonly leftHand = new THREE.Group();
  private readonly lensMat: THREE.MeshBasicMaterial;
  private readonly target: THREE.WebGLRenderTarget;
  readonly lensCam = new THREE.PerspectiveCamera(5, 1, 0.3, 4000);
  private readonly panelCanvas = document.createElement('canvas');
  private readonly panelTex: THREE.CanvasTexture;
  private panel!: THREE.Mesh;
  private readonly marker: THREE.Mesh;
  private readonly fade: THREE.Mesh;
  private readonly retMat: THREE.MeshBasicMaterial;
  /** The fixed comfort vignette (plan part 7.4): a soft dark edge on the view, on when the setting is. */
  private readonly vignette: THREE.Mesh;
  private fadeT = 0;
  private panelAt = 0;
  private panelLines: string[] = [];
  private readonly aimWorld = new THREE.Vector3(0, 0, -1);
  private readonly lastAim = new THREE.Vector3(0, 0, -1);
  private aimDelta = { x: 0, y: 0 };
  private teleportTo: THREE.Vector3 | null = null;
  private readonly tmp = new THREE.Vector3();
  private readonly m = new THREE.Matrix4();
  readonly head = new THREE.Vector3();
  /** Where the eye is against the ocular, in the rifle's frame (m; tests and tuning). */
  readonly eyeLocal = new THREE.Vector3();

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.PerspectiveCamera,
    private readonly terrain: Terrain,
    readonly lensSize: number,
  ) {
    this.target = new THREE.WebGLRenderTarget(lensSize, lensSize, { samples: 0 });
    // The rifle, in its own frame: forward is −Z, the right hand on the grip at the origin.
    const wood = new THREE.MeshLambertMaterial({ color: 0x5b3f28 });
    const metal = new THREE.MeshLambertMaterial({ color: 0x24272a });
    const part = (g: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
      const mesh = new THREE.Mesh(g, mat);
      mesh.position.set(x, y, z);
      this.rifle.add(mesh);
      return mesh;
    };
    part(new THREE.BoxGeometry(0.05, 0.1, 0.42), wood, 0, -0.03, 0.2); // stock
    part(new THREE.BoxGeometry(0.045, 0.06, 0.45), wood, 0, -0.005, -0.22); // fore-end
    const barrel = part(new THREE.CylinderGeometry(0.009, 0.011, 0.75, 10), metal, 0, 0.012, -0.38);
    barrel.rotation.x = Math.PI / 2;
    const tube = part(new THREE.CylinderGeometry(0.017, 0.017, 0.3, 14), metal, 0, RIFLE_OCULAR.y, -0.08);
    tube.rotation.x = Math.PI / 2;
    const bell = part(new THREE.CylinderGeometry(0.026, 0.019, 0.08, 14), metal, 0, RIFLE_OCULAR.y, -0.25);
    bell.rotation.x = Math.PI / 2;
    const eyepiece = part(new THREE.CylinderGeometry(LENS_R + 0.003, 0.018, 0.06, 14, 1, true), metal, 0, RIFLE_OCULAR.y, RIFLE_OCULAR.z - 0.03);
    eyepiece.rotation.x = Math.PI / 2;
    // The eyepiece is open at the eye's end (a cap there would hide the lens).
    eyepiece.material = new THREE.MeshLambertMaterial({ color: 0x24272a, side: THREE.DoubleSide });
    // The ocular lens: the magnified view, facing the eye.
    this.lensMat = new THREE.MeshBasicMaterial({ map: this.target.texture, color: 0x000000 });
    const lens = part(new THREE.CircleGeometry(LENS_R, 40), this.lensMat, 0, RIFLE_OCULAR.y, RIFLE_OCULAR.z + 0.001);
    lens.renderOrder = 5;
    this.retMat = new THREE.MeshBasicMaterial({ map: reticleTexture(false), transparent: true, depthWrite: false });
    const ret = part(new THREE.CircleGeometry(LENS_R, 40), this.retMat, 0, RIFLE_OCULAR.y, RIFLE_OCULAR.z + 0.002);
    ret.renderOrder = 6;
    this.rig.add(this.rifle);
    // The support hand: a glove, and the wrist panel on it (the HUD).
    const glove = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.1), new THREE.MeshLambertMaterial({ color: 0x3b4a33 }));
    this.leftHand.add(glove);
    this.panelCanvas.width = 512;
    this.panelCanvas.height = 256;
    this.panelTex = new THREE.CanvasTexture(this.panelCanvas);
    this.panelTex.colorSpace = THREE.SRGBColorSpace;
    const panel = (this.panel = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.1), new THREE.MeshBasicMaterial({ map: this.panelTex, transparent: true, depthTest: false })));
    panel.position.set(0, 0.06, 0.06);
    panel.rotation.x = -1.0;
    panel.renderOrder = 10;
    this.leftHand.add(panel);
    this.rig.add(this.leftHand);
    this.marker = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.5, 32), new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
    this.marker.rotation.x = -Math.PI / 2;
    this.marker.visible = false;
    scene.add(this.marker);
    // Teleports and snap turns fade briefly through dark (comfort).
    this.fade = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 8), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, side: THREE.BackSide, depthTest: false }));
    this.fade.renderOrder = 30;
    camera.add(this.fade);
    this.vignette = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6), new THREE.MeshBasicMaterial({ map: vignetteTexture(), transparent: true, depthTest: false, depthWrite: false }));
    this.vignette.position.z = -0.2;
    this.vignette.renderOrder = 29;
    this.vignette.visible = false;
    camera.add(this.vignette);
  }

  /** Comfort (plan part 7.4): the fixed vignette on or off. */
  setVignette(on: boolean): void {
    this.vignette.visible = on;
  }

  /** A high-contrast reticle on the lens. */
  setContrast(on: boolean): void {
    this.retMat.map?.dispose();
    this.retMat.map = reticleTexture(on);
    this.retMat.needsUpdate = true;
  }

  /** True when this browser can show the game in a headset. */
  static async supported(): Promise<boolean> {
    try {
      return !!(await navigator.xr?.isSessionSupported('immersive-vr'));
    } catch {
      return false;
    }
  }

  get presenting(): boolean {
    return this.session !== null;
  }

  /** Takes a session started from the player's click, and places the player at `at` facing `yaw`. */
  async start(session: XRSession, at: { x: number; z: number }, yaw: number, hw: { framebufferScale: number; foveation: number } = { framebufferScale: 1, foveation: 0.5 }): Promise<void> {
    const r = this.renderer;
    r.xr.enabled = true;
    r.xr.setFramebufferScaleFactor(hw.framebufferScale);
    try {
      await session.requestReferenceSpace('local-floor');
      this.floor = true;
    } catch {
      this.floor = false;
    }
    r.xr.setReferenceSpaceType(this.floor ? 'local-floor' : 'local');
    await r.xr.setSession(session);
    r.xr.setFoveation(hw.foveation);
    this.session = session;
    // The eyepiece sits a few centimetres from the eye: the near plane comes in while presenting.
    const near = this.camera.near;
    this.camera.near = 0.03;
    this.camera.updateProjectionMatrix();
    this.scene.add(this.rig);
    this.rig.add(this.camera);
    this.camera.position.set(0, 0, 0);
    this.camera.rotation.set(0, 0, 0);
    this.rig.rotation.y = yaw;
    this.rig.position.set(at.x, this.ground(at.x, at.z), at.z);
    session.addEventListener('end', () => {
      this.session = null;
      r.xr.enabled = false;
      this.camera.near = near;
      this.camera.updateProjectionMatrix();
      this.rig.remove(this.camera);
      this.scene.remove(this.rig);
      this.marker.visible = false;
      this.onEnd();
    });
  }

  end(): void {
    void this.session?.end().catch(() => {});
  }

  /** The rig's floor height: the ground, or the ground plus a standing eye on a seated `local` space. */
  private ground(x: number, z: number): number {
    return this.terrain.heightAt(x, z) + (this.floor ? 0 : 1.62);
  }

  /** The two controllers' buttons and sticks. */
  pads(): { left: PadSnapshot | null; right: PadSnapshot | null } {
    let left: PadSnapshot | null = null;
    let right: PadSnapshot | null = null;
    for (const src of this.session?.inputSources ?? []) {
      if (!src.gamepad) continue;
      const snap = { axes: src.gamepad.axes, buttons: src.gamepad.buttons };
      if (src.handedness === 'left') left = snap;
      else if (src.handedness === 'right') right = snap;
    }
    return { left, right };
  }

  pulse(hand: 'left' | 'right', strength: number, ms: number): void {
    for (const src of this.session?.inputSources ?? []) {
      if (src.handedness !== hand || !src.gamepad) continue;
      const act = (src.gamepad as Gamepad & { hapticActuators?: { pulse?: (v: number, d: number) => Promise<boolean> }[] }).hapticActuators?.[0];
      void act?.pulse?.(strength, ms)?.catch?.(() => {});
    }
  }

  /** Where the head is above the ground (m): the player's own stance. */
  get headAboveGround(): number {
    return this.head.y - this.terrain.heightAt(this.head.x, this.head.z);
  }

  /** Where the fore-end is (world) and how high above the ground. */
  forend(): { p: Vec3; above: number } {
    const p = this.tmp.set(0, -0.02, -0.4).applyMatrix4(this.rifle.matrixWorld);
    return { p: { x: p.x, y: p.y, z: p.z }, above: p.y - this.terrain.heightAt(p.x, p.z) };
  }

  /** The rifle's pointing direction (world), with the simulated sway (rad) added. */
  aimDir(sway: { yaw: number; pitch: number }): Vec3 {
    const d = this.aimWorld;
    const yaw = Math.atan2(-d.x, -d.z) + sway.yaw;
    const pitch = Math.asin(THREE.MathUtils.clamp(d.y, -1, 1)) + sway.pitch;
    return { x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) };
  }

  /** How far the rifle turned since the last call (mrad, + right, + up): the hunt's aim motion. */
  takeAimDelta(): { x: number; y: number } {
    const d = { ...this.aimDelta };
    this.aimDelta = { x: 0, y: 0 };
    return d;
  }

  /** The head's heading (rad, the valley's yaw convention). */
  get headYaw(): number {
    const f = this.tmp.set(0, 0, -1).applyQuaternion(this.camera.getWorldQuaternion(new THREE.Quaternion()));
    return Math.atan2(-f.x, -f.z);
  }

  /** Moves the player (debug, tests): the head lands over the point. */
  moveTo(x: number, z: number): void {
    const hx = this.head.x - this.rig.position.x;
    const hz = this.head.z - this.rig.position.z;
    this.rig.position.set(x - hx, this.ground(x, z), z - hz);
  }

  /** Lines for the wrist panel (redrawn four times a second). */
  setPanel(lines: string[]): void {
    this.panelLines = lines;
  }

  /**
   * Per frame, before rendering: places the hands and the rifle from the controllers, handles teleport and
   * snap turns, and works out the eye box.
   */
  update(dt: number, c: { teleportAim: boolean; teleport: boolean; turn: number }): void {
    const frame = this.renderer.xr.getFrame() as XRFrame | null;
    const space = this.renderer.xr.getReferenceSpace();
    this.camera.getWorldPosition(this.head);
    let right: { p: THREE.Vector3; q: THREE.Quaternion; ray: THREE.Quaternion } | null = null;
    let left: { p: THREE.Vector3; q: THREE.Quaternion; ray: THREE.Quaternion; rayP: THREE.Vector3 } | null = null;
    for (const src of this.session?.inputSources ?? []) {
      const grip = frame && space && src.gripSpace ? frame.getPose(src.gripSpace, space) : null;
      const ray = frame && space ? frame.getPose(src.targetRaySpace, space) : null;
      if (!grip) continue;
      const o = grip.transform;
      const p = new THREE.Vector3(o.position.x, o.position.y, o.position.z);
      const q = new THREE.Quaternion(o.orientation.x, o.orientation.y, o.orientation.z, o.orientation.w);
      const rq = ray ? new THREE.Quaternion(ray.transform.orientation.x, ray.transform.orientation.y, ray.transform.orientation.z, ray.transform.orientation.w) : q.clone();
      const rp = ray ? new THREE.Vector3(ray.transform.position.x, ray.transform.position.y, ray.transform.position.z) : p.clone();
      if (src.handedness === 'right') right = { p, q, ray: rq };
      else if (src.handedness === 'left') left = { p, q, ray: rq, rayP: rp };
    }
    if (left) {
      this.leftHand.position.copy(left.p);
      this.leftHand.quaternion.copy(left.q);
    }
    this.leftHand.visible = !!left;
    this.rifle.visible = !!right;
    if (right) {
      // Two hands: from the trigger hand toward the support hand, if it is ahead on the fore-end.
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(right.ray);
      let dir = fwd;
      if (left) {
        const toLeft = left.p.clone().sub(right.p);
        const len = toLeft.length();
        if (len > 0.15 && len < 0.8 && toLeft.clone().normalize().dot(fwd) > 0.5) dir = toLeft.normalize();
      }
      const up = new THREE.Vector3(0, 1, 0);
      this.m.lookAt(right.p, right.p.clone().add(dir), up);
      this.rifle.position.copy(right.p);
      this.rifle.quaternion.setFromRotationMatrix(this.m);
    }
    this.rig.updateMatrixWorld(true);
    // The rifle's world direction, and how far it turned since the last frame (the hunt's aim motion).
    this.lastAim.copy(this.aimWorld);
    this.aimWorld.set(0, 0, -1).transformDirection(this.rifle.matrixWorld);
    const dYaw = Math.atan2(-this.aimWorld.x, -this.aimWorld.z) - Math.atan2(-this.lastAim.x, -this.lastAim.z);
    const wrap = Math.atan2(Math.sin(dYaw), Math.cos(dYaw));
    this.aimDelta.x += -wrap * 1000;
    this.aimDelta.y += (Math.asin(THREE.MathUtils.clamp(this.aimWorld.y, -1, 1)) - Math.asin(THREE.MathUtils.clamp(this.lastAim.y, -1, 1))) * 1000;
    // The eye box: where the eye sits against the ocular, in the rifle's frame.
    const local = this.rifle.worldToLocal(this.head.clone()).sub(RIFLE_OCULAR);
    this.eyeLocal.copy(local);
    this.live = this.rifle.visible ? eyeBox(local.z, Math.hypot(local.x, local.y)) : 0;
    this.lensMat.color.setScalar(this.live);
    // The wrist panel would sit in front of the face while aiming: it shows only with the rifle down.
    this.panel.visible = this.live < 0.3;

    // Teleport: aim with the left hand's ray at the ground within 30 m, release to go there.
    this.marker.visible = false;
    if (c.teleportAim && left) {
      const o = left.rayP.clone().applyMatrix4(this.rig.matrixWorld);
      const d = new THREE.Vector3(0, 0, -1).applyQuaternion(left.ray).transformDirection(this.rig.matrixWorld);
      const hit = raycastTerrain(this.terrain, o, { x: d.x, y: Math.min(d.y, -0.05), z: d.z }, TELEPORT_M, 0.5);
      this.teleportTo = hit ? new THREE.Vector3(hit.x, hit.y, hit.z) : null;
      if (this.teleportTo) {
        this.marker.position.set(this.teleportTo.x, this.teleportTo.y + 0.05, this.teleportTo.z);
        this.marker.visible = true;
      }
    }
    if (c.teleport && this.teleportTo) {
      this.moveTo(this.teleportTo.x, this.teleportTo.z);
      this.teleportTo = null;
      this.fadeT = 0.25;
    }
    if (c.turn) {
      // A snap turn of 30°, around the head (not the rig's origin), through a brief fade.
      const before = this.head.clone();
      this.rig.rotation.y -= (c.turn * Math.PI) / 6;
      this.rig.updateMatrixWorld(true);
      const after = this.camera.getWorldPosition(new THREE.Vector3());
      this.rig.position.x += before.x - after.x;
      this.rig.position.z += before.z - after.z;
      this.fadeT = 0.2;
    }
    // The floor follows the ground under the head.
    const g = this.ground(this.head.x, this.head.z);
    this.rig.position.y += (g - this.rig.position.y) * Math.min(1, dt * 8);
    this.fadeT = Math.max(0, this.fadeT - dt);
    (this.fade.material as THREE.MeshBasicMaterial).opacity = Math.min(1, this.fadeT * 5);
    this.fade.visible = this.fadeT > 0;
    this.panelAt += dt;
    if (this.panelAt >= 0.25) {
      this.panelAt = 0;
      this.drawPanel();
    }
  }

  /** Renders the scope's view into the lens (only while the eye is behind it). */
  renderLens(fovDeg: number, sway: { yaw: number; pitch: number }, draw: (cam: THREE.Camera) => void): boolean {
    if (this.live <= 0.02) return false;
    const r = this.renderer;
    const o = RIFLE_OCULAR.clone().applyMatrix4(this.rifle.matrixWorld);
    const d = this.aimDir(sway);
    this.lensCam.position.copy(o);
    this.lensCam.up.set(0, 1, 0);
    this.lensCam.lookAt(o.x + d.x, o.y + d.y, o.z + d.z);
    this.lensCam.fov = fovDeg;
    this.lensCam.far = this.camera.far;
    this.lensCam.updateProjectionMatrix();
    this.lensCam.updateMatrixWorld();
    // The lens pass renders flat (not per eye): the XR manager steps aside for it.
    const xr = r.xr.enabled;
    r.xr.enabled = false;
    const prev = r.getRenderTarget();
    r.setRenderTarget(this.target);
    // The rifle and the hands would block the lens's own view.
    this.rifle.visible = this.leftHand.visible = false;
    draw(this.lensCam);
    this.rifle.visible = this.leftHand.visible = true;
    r.setRenderTarget(prev);
    r.xr.enabled = xr;
    return true;
  }

  private drawPanel(): void {
    const c = this.panelCanvas.getContext('2d');
    if (!c) return;
    c.clearRect(0, 0, 512, 256);
    c.fillStyle = 'rgba(0,0,0,0.72)';
    c.beginPath();
    c.roundRect(0, 0, 512, 256, 24);
    c.fill();
    c.fillStyle = '#ffffff';
    c.textBaseline = 'top';
    this.panelLines.slice(0, 6).forEach((l, i) => {
      c.font = i === 0 ? 'bold 30px system-ui, sans-serif' : '24px system-ui, sans-serif';
      c.fillStyle = i === 0 ? '#e8d9a0' : '#ffffff';
      c.fillText(l.length > 40 ? `${l.slice(0, 39)}…` : l, 18, 14 + i * 38);
    });
    this.panelTex.needsUpdate = true;
  }

  dispose(): void {
    this.end();
    this.target.dispose();
    this.scene.remove(this.marker);
    this.camera.remove(this.fade);
    this.camera.remove(this.vignette);
    this.panelTex.dispose();
  }
}

/** A soft dark edge around a clear middle: the fixed comfort vignette. */
function vignetteTexture(): THREE.CanvasTexture {
  const s = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = s;
  const c = cv.getContext('2d');
  if (c) {
    const g = c.createRadialGradient(s / 2, s / 2, s * 0.3, s / 2, s / 2, s * 0.5);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.85)');
    c.fillStyle = g;
    c.fillRect(0, 0, s, s);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** The reticle drawn over the lens: a duplex crosshair with mil dots (high contrast: a light halo). */
function reticleTexture(contrast: boolean): THREE.CanvasTexture {
  const s = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = s;
  const c = cv.getContext('2d');
  if (c) {
    if (contrast) {
      c.shadowColor = '#fff';
      c.shadowBlur = 6;
    }
    c.strokeStyle = '#000';
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(0, s / 2);
    c.lineTo(s * 0.38, s / 2);
    c.moveTo(s * 0.62, s / 2);
    c.lineTo(s, s / 2);
    c.moveTo(s / 2, s * 0.62);
    c.lineTo(s / 2, s);
    c.stroke();
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(s * 0.38, s / 2);
    c.lineTo(s * 0.62, s / 2);
    c.moveTo(s / 2, s * 0.38);
    c.lineTo(s / 2, s * 0.62);
    c.stroke();
    // A dark edge ring: the tube's shadow.
    const g = c.createRadialGradient(s / 2, s / 2, s * 0.42, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.95)');
    c.fillStyle = g;
    c.fillRect(0, 0, s, s);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
