/**
 * Evidence, the way wardens work (plan part 4.3; PRD "Evidence"; RW-40).
 *
 * A photograph through the scope or binoculars records what is in the middle of the view, scored on:
 * - **identifiability:** how large the subject is in the frame. A plate needs more pixels than a truck; a
 *   person's *action* (setting or checking a snare, a handover) counts, never a face (faces are hidden);
 * - **logged time and position:** the scope's rangefinder logs both; binoculars give only an estimate;
 * - **a scale reference** in the frame: a scale card placed beside a small subject (a truck is its own scale);
 * - **an undisturbed scene:** a subject moved, freed or shot before it was recorded is worth much less.
 * **Chain of custody:** items are logged in order. A camera trap watching a snare catches whoever comes back
 * to check it: the strongest evidence, unless the snare was disturbed, which tips the poacher off.
 * Pure.
 */
import { PROP_SIZE, type CaseScene, type Person, type Prop } from './scene';
import type { Vec3 } from './terrain';

export type SubjectKind = 'prop' | 'plate' | 'action';

export interface EvidenceItem {
  seq: number;
  t: number;
  /** What it shows, in words. */
  what: string;
  /** Prop or person id. */
  subject: string;
  kind: SubjectKind;
  source: 'scope' | 'binoculars' | 'camera trap';
  parts: { identifiable: number; logged: number; scale: number; undisturbed: number };
  quality: number;
  notes: string[];
}

export interface View {
  eye: Vec3;
  /** Unit direction of the view. */
  dir: Vec3;
  /** Vertical field of view of what is seen (scope or binoculars), degrees. */
  fovDeg: number;
  /** Pixel height of the view (for "how big is it in the frame"). */
  px: number;
  source: 'scope' | 'binoculars';
}

/** Identifiability and an undisturbed scene multiply; logging and scale add to the base. */
const quality = (p: EvidenceItem['parts']): number => Math.round(100 * p.identifiable * (0.5 + 0.25 * p.logged + 0.25 * p.scale) * p.undisturbed) / 100;

/** How many pixels a size (m) at a distance (m) covers in a view. */
export const pixels = (size: number, dist: number, v: Pick<View, 'fovDeg' | 'px'>): number => (size / Math.max(0.1, dist) / ((v.fovDeg * Math.PI) / 180)) * v.px;

/** Angle (rad) between the view and the direction to a point. */
function offAxis(v: View, p: Vec3): { ang: number; dist: number } {
  const dx = p.x - v.eye.x;
  const dy = p.y - v.eye.y;
  const dz = p.z - v.eye.z;
  const dist = Math.hypot(dx, dy, dz);
  const cos = (dx * v.dir.x + dy * v.dir.y + dz * v.dir.z) / (dist || 1);
  return { ang: Math.acos(Math.max(-1, Math.min(1, cos))), dist };
}

export interface Photo {
  items: EvidenceItem[];
}

/**
 * Takes a photograph: everything in the frame is recorded (identifiability then depends on its size).
 * `ground(x, z)` gives the terrain height. `seq` is the next sequence number in the case log.
 */
export function photograph(scene: CaseScene, v: View, ground: (x: number, z: number) => number, seq: number): EvidenceItem[] {
  const half = ((v.fovDeg * Math.PI) / 180) * 0.5; // anything in the frame
  const out: EvidenceItem[] = [];
  const logged = v.source === 'scope' ? 1 : 0.5;
  const add = (subject: string, kind: SubjectKind, what: string, ident: number, scale: number, undisturbed: number, notes: string[]) => {
    const parts = { identifiable: Math.max(0, Math.min(1, ident)), logged, scale, undisturbed };
    out.push({ seq: seq + out.length, t: scene.t, what, subject, kind, source: v.source, parts, quality: quality(parts), notes });
  };
  for (const p of scene.props) {
    const size = PROP_SIZE[p.kind];
    const c = { x: p.x, y: ground(p.x, p.z) + size.y, z: p.z };
    const o = offAxis(v, c);
    if (o.ang > half) continue;
    const px = pixels(Math.max(size.w, size.h), o.dist, v);
    const notes: string[] = [];
    const undisturbed = p.disturbed ? 0.35 : 1;
    if (p.disturbed) notes.push('the scene was disturbed before it was recorded');
    const selfScale = p.kind === 'truck' || p.kind === 'tent' || p.kind === 'gate' || p.kind === 'mast' || p.kind === 'boat' || p.kind === 'plot';
    const scale = selfScale || p.scale ? 1 : 0.3;
    if (!selfScale && !p.scale) notes.push('no scale reference in the frame');
    add(p.id, 'prop', describe(p), px / 60, scale, undisturbed, notes);
    if (p.kind === 'truck' && p.plate) {
      // The plate is on the back: readable only from behind, within 60° of straight on.
      const back = { x: Math.cos(p.heading), z: Math.sin(p.heading) };
      const toEye = { x: v.eye.x - p.x, z: v.eye.z - p.z };
      const l = Math.hypot(toEye.x, toEye.z) || 1;
      const facing = -(back.x * toEye.x + back.z * toEye.z) / l;
      const ppx = pixels(0.5, o.dist, v);
      if (facing > 0.5 && ppx >= 20) add(`${p.id}-plate`, 'plate', `the plate of the truck: ${p.plate}`, ppx / 40, 1, undisturbed, notes.filter((n) => !n.includes('scale')));
    }
  }
  for (const h of scene.people) {
    if (h.gone) continue;
    const c = { x: h.x, y: ground(h.x, h.z) + 1, z: h.z };
    const o = offAxis(v, c);
    if (o.ang > half) continue;
    const px = pixels(1.8, o.dist, v);
    if (h.doing === 'walking' || h.doing === 'standing about') continue; // only actions are evidence
    add(h.id, 'action', `a ${h.role} ${h.doing}`, px / 90, 1, 1, ['faces are never recorded']);
  }
  return out;
}

function describe(p: Prop): string {
  switch (p.kind) {
    case 'snare':
      return p.caught === 'alive' ? 'a wire snare with a live animal caught' : p.caught === 'dead' ? 'a wire snare with a dead animal' : 'a wire snare set on a game trail';
    case 'truck':
      return `a truck parked on a closed track${p.tagged ? ' (tagged)' : ''}`;
    case 'carcass':
      return 'a carcass with only the head taken';
    case 'bait':
      return 'a poisoned bait container';
    case 'tent':
      return 'a hidden camp';
    case 'raptor':
      return 'a dead bird of prey near a bait';
    case 'boat':
      return `a boat with an outboard at the reeds${p.disabled ? ' (outboard out)' : ''}`;
    case 'crate':
      return 'crates of animal parts, packed for sale';
    case 'census-cam':
      return 'the official census camera trap';
    case 'plot':
      return 'a fenced browse plot used for the census';
    default:
      return `a ${p.kind} at the camp`;
  }
}

/** Camera traps: someone came to a watched prop. The strongest evidence, if the scene was left as found. */
export function cameraCapture(scene: CaseScene, who: Person, prop: Prop, seq: number): EvidenceItem | null {
  if (!prop.camera) return null;
  const parts = { identifiable: 1, logged: 1, scale: 1, undisturbed: prop.disturbed ? 0.35 : 1 };
  return { seq, t: scene.t, what: `camera trap: a ${who.role} ${who.doing}${who.doing.includes(prop.kind) ? '' : ` at the ${prop.kind}`}`, subject: who.id, kind: 'action', source: 'camera trap', parts, quality: quality(parts), notes: prop.disturbed ? ['the snare had been disturbed'] : [] };
}

/** Whether someone coming back to check a snare is put off: a disturbed or freed snare tips them off. */
export const tippedOff = (p: Prop): boolean => p.disturbed;

/**
 * The case's evidence score (0–100) against what the case needs: for each requirement, the best item that
 * meets it. `needs` lists subject ids (or kinds) with weights.
 */
export function evidenceScore(log: EvidenceItem[], needs: Array<{ subject: string; kind?: SubjectKind; weight: number; label: string }>): { score: number; lines: Array<{ label: string; quality: number; weight: number }> } {
  const lines = needs.map((n) => {
    const best = log.filter((i) => (i.subject === n.subject || i.subject.startsWith(`${n.subject}-`) || n.subject === '*') && (!n.kind || i.kind === n.kind)).reduce((m, i) => Math.max(m, i.quality), 0);
    return { label: n.label, quality: best, weight: n.weight };
  });
  const total = lines.reduce((t, l) => t + l.weight, 0) || 1;
  return { score: Math.round((100 * lines.reduce((t, l) => t + l.quality * l.weight, 0)) / total), lines };
}
