import * as THREE from 'three';
import { Rng } from '../sim/rng';
import type { Terrain } from '../sim/terrain';

/**
 * Sky, water and mist (plan part 2.1). A gradient dome with a sun glow (the fog colour matches its horizon,
 * so the land fades into the sky), a lake plane at the district's water level, and soft mist lying in the
 * low ground at dawn. Cheap: one draw call each, mist as a few sprites.
 */
export function makeSky(horizon: THREE.Color, zenith: THREE.Color, sunDir: THREE.Vector3, radius: number): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { uHorizon: { value: horizon }, uZenith: { value: zenith }, uSun: { value: sunDir.clone().normalize() } },
    vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }',
    fragmentShader: `uniform vec3 uHorizon; uniform vec3 uZenith; uniform vec3 uSun; varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 c = mix(uHorizon, uZenith, pow(h, 0.55));
        float s = max(dot(normalize(vDir), uSun), 0.0);
        c += vec3(1.0, 0.85, 0.6) * (pow(s, 600.0) * 1.2 + pow(s, 12.0) * 0.18);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(radius, 24, 12), mat);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  return sky;
}

export function makeWater(level: number, size: number, color = 0x3d5c63, frozen = false): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), new THREE.MeshPhongMaterial({ color, specular: frozen ? 0xffffff : 0x8899aa, shininess: frozen ? 30 : 90, transparent: !frozen, opacity: frozen ? 1 : 0.88 }));
  m.position.y = level;
  return m;
}

function softDot(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,0.9)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** Mist banks in the lowest ground (dawn), drifting slowly with the wind (`update`). */
export class Mist {
  readonly group = new THREE.Group();
  private readonly sprites: THREE.Sprite[] = [];

  constructor(terrain: Terrain, seed: number, count = 26) {
    const rng = Rng.stream(seed, 'terrain');
    const mat = new THREE.SpriteMaterial({ map: softDot(), color: 0xf2e8dc, transparent: true, opacity: 0.22, depthWrite: false, fog: true });
    const half = terrain.size / 2 - 100;
    let placed = 0;
    for (let tries = 0; placed < count && tries < 4000; tries++) {
      const x = rng.range(-half, half);
      const z = rng.range(-half, half);
      const h = terrain.heightAt(x, z);
      // Only in hollows: lower than the ground 120 m around.
      const around = (terrain.heightAt(x + 120, z) + terrain.heightAt(x - 120, z) + terrain.heightAt(x, z + 120) + terrain.heightAt(x, z - 120)) / 4;
      if (h > around - 6) continue;
      const s = new THREE.Sprite(mat);
      s.position.set(x, h + 6, z);
      s.scale.set(rng.range(110, 200), rng.range(16, 26), 1);
      this.group.add(s);
      this.sprites.push(s);
      placed++;
    }
  }

  update(dt: number, wind: { x: number; z: number }): void {
    for (const s of this.sprites) {
      s.position.x += wind.x * dt * 0.15;
      s.position.z += wind.z * dt * 0.15;
    }
  }
}
