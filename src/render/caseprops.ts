import * as THREE from 'three';
import type { CaseScene, Prop } from '../sim/scene';

/**
 * Draws a case scene (Phase 4): plain greybox props and people. People are neutral standing figures with
 * no face and no detail: they are never targets, and nothing about them invites aiming. Equipment that is
 * disabled goes dark; a tagged truck shows a small orange tag; a closed gate swings shut.
 */
const mat = (c: number) => new THREE.MeshLambertMaterial({ color: c });
const M = {
  wire: mat(0x9a9a92),
  stake: mat(0x5a4632),
  truck: mat(0x5d6a72),
  tyre: mat(0x1d1d1d),
  tent: mat(0x5f6b45),
  gear: mat(0x3f4a3f),
  lampOn: new THREE.MeshBasicMaterial({ color: 0xfff2c0 }),
  lampOff: mat(0x2a2a2a),
  mast: mat(0x8a8a8a),
  bait: mat(0x7a2f8f),
  gate: mat(0x8c7a55),
  person: mat(0x6c705f),
  head: mat(0x8a8670),
  ranger: mat(0x3d5a3a),
  tag: new THREE.MeshBasicMaterial({ color: 0xff7a1a }),
  deer: mat(0x8a6a48),
  bird: mat(0x4a3f33),
  boat: mat(0x56605a),
  crate: mat(0x7a6440),
  cam: mat(0x3b4a3b),
  plot: mat(0xb0a68a),
};

function build(p: Prop): THREE.Group {
  const g = new THREE.Group();
  const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z);
    g.add(b);
    return b;
  };
  switch (p.kind) {
    case 'snare': {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.012, 4, 12), M.wire);
      loop.position.set(0, 0.3, 0);
      g.add(loop);
      box(0.05, 0.6, 0.05, M.stake, 0.25, 0.3, 0);
      if (p.caught) {
        const a = box(1.1, 0.5, 0.4, M.deer, -0.5, 0.35, 0);
        a.name = 'caught';
      }
      break;
    }
    case 'truck': {
      box(5, 1.4, 2, M.truck, 0, 1.2, 0);
      box(1.8, 0.9, 1.9, M.truck, 1.4, 2.2, 0);
      for (const [x, z] of [[-1.6, -1], [-1.6, 1], [1.6, -1], [1.6, 1]] as const) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.3, 10).rotateX(Math.PI / 2), M.tyre);
        w.position.set(x, 0.45, z);
        g.add(w);
      }
      const tag = box(0.25, 0.25, 0.25, M.tag, -2.4, 1.9, 0);
      tag.name = 'tag';
      tag.visible = false;
      break;
    }
    case 'tent':
      g.add(Object.assign(new THREE.Mesh(new THREE.ConeGeometry(1.8, 2, 4), M.tent), { position: new THREE.Vector3(0, 1, 0) }));
      break;
    case 'generator':
      box(1, 0.8, 0.7, M.gear, 0, 0.4, 0);
      break;
    case 'floodlight': {
      box(0.08, 3, 0.08, M.mast, 0, 1.5, 0);
      const lamp = box(0.6, 0.5, 0.4, M.lampOn, 0, 3.2, 0);
      lamp.name = 'lamp';
      break;
    }
    case 'mast':
      box(0.2, 8, 0.2, M.mast, 0, 4, 0);
      break;
    case 'bait':
      g.add(Object.assign(new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.4, 8), M.bait), { position: new THREE.Vector3(0, 0.2, 0) }));
      break;
    case 'gate': {
      const bars = new THREE.Group();
      bars.name = 'bars';
      for (const y of [0.4, 0.9, 1.3]) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(4, 0.1, 0.1), M.gate);
        b.position.set(2, y, 0);
        bars.add(b);
      }
      bars.rotation.y = -Math.PI / 2; // open: swung back along the track
      g.add(bars);
      box(0.2, 1.6, 0.2, M.stake, 0, 0.8, 0);
      break;
    }
    case 'carcass':
      box(1.4, 0.5, 0.5, M.deer, 0, 0.25, 0);
      break;
    case 'raptor':
      box(0.5, 0.15, 0.3, M.bird, 0, 0.08, 0);
      box(1.2, 0.04, 0.35, M.bird, 0, 0.12, 0); // spread wings
      break;
    case 'boat':
      box(4.2, 0.6, 1.5, M.boat, 0, 0.3, 0);
      box(0.4, 0.7, 0.3, M.gear, -2.2, 0.7, 0);
      break;
    case 'crate':
      box(1, 0.7, 0.7, M.crate, 0, 0.35, 0);
      break;
    case 'census-cam':
      box(0.1, 1, 0.1, M.stake, 0, 0.5, 0);
      box(0.25, 0.25, 0.2, M.cam, 0, 1.05, 0);
      break;
    case 'plot':
      for (const [x, z] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]] as const) box(0.08, 1.2, 0.08, M.stake, x, 0.6, z);
      box(3, 0.05, 0.05, M.plot, 0, 1.1, -1.5);
      box(3, 0.05, 0.05, M.plot, 0, 1.1, 1.5);
      box(0.05, 0.05, 3, M.plot, -1.5, 1.1, 0);
      box(0.05, 0.05, 3, M.plot, 1.5, 1.1, 0);
      break;
  }
  return g;
}

function personMesh(ranger = false): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 1.0, 3, 8), ranger ? M.ranger : M.person);
  body.position.y = 0.8;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), M.head);
  head.position.y = 1.6;
  g.add(body, head);
  return g;
}

export class CaseView {
  readonly group = new THREE.Group();
  /** People, apart from the props so the thermal optic can show them warm. Add it to the scene too. */
  readonly peopleGroup = new THREE.Group();
  private readonly props = new Map<string, THREE.Group>();
  private readonly people = new Map<string, THREE.Group>();
  private readonly rangers: THREE.Group[] = [];

  constructor(private readonly heightAt: (x: number, z: number) => number) {}

  update(s: CaseScene): void {
    for (const p of s.props) {
      let g = this.props.get(p.id);
      if (!g) {
        g = build(p);
        g.rotation.y = -p.heading;
        this.props.set(p.id, g);
        this.group.add(g);
      }
      g.position.set(p.x, this.heightAt(p.x, p.z), p.z);
      const tag = g.getObjectByName('tag');
      if (tag) tag.visible = !!p.tagged;
      const lamp = g.getObjectByName('lamp') as THREE.Mesh | undefined;
      if (lamp) lamp.material = p.disabled ? M.lampOff : M.lampOn;
      const caught = g.getObjectByName('caught');
      if (caught) caught.visible = p.caught === 'alive' || p.caught === 'dead';
      const bars = g.getObjectByName('bars');
      if (bars) bars.rotation.y = p.closed ? 0 : -Math.PI / 2;
      if (p.kind === 'truck' && p.disabled) g.rotation.z = 0.04; // a flat tyre
    }
    for (const h of s.people) {
      let g = this.people.get(h.id);
      if (!g) {
        g = personMesh();
        this.people.set(h.id, g);
        this.peopleGroup.add(g);
      }
      g.visible = !h.gone;
      g.position.set(h.x, this.heightAt(h.x, h.z), h.z);
    }
  }

  /** The ranger team, walking in at a distance. */
  showRangers(points: Array<{ x: number; z: number }>): void {
    while (this.rangers.length < points.length) {
      const g = personMesh(true);
      this.rangers.push(g);
      this.group.add(g);
    }
    points.forEach((p, i) => this.rangers[i]?.position.set(p.x, this.heightAt(p.x, p.z), p.z));
  }

  dispose(): void {
    for (const g of [this.group, this.peopleGroup])
      g.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
  }
}
