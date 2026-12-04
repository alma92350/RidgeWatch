/**
 * Invented gear (PRD "Fictionalization and content rules"): names live here and nowhere else. All numbers
 * are gameplay values tuned for feel, never real ballistics or real products.
 */
export interface RifleSpec {
  id: 'heron' | 'cairn';
  name: string;
  blurb: string;
  /** Muzzle speed, m/s. */
  muzzleVelocity: number;
  /** Quadratic drag factor: deceleration = k · |v| · v (1/m). */
  dragK: number;
  /** Scope above the bore, m. */
  sightHeight: number;
  /** Small rightward drift that grows with flight time (m/s³), folded into the range card. */
  spinK: number;
  /** Gameplay multiplier on how hard the wind pushes the bullet (so reading wind matters at game ranges). */
  windK: number;
  /** First shot from a cold barrel lands off by this much (mrad, right and up). */
  coldBore: { x: number; y: number };
  /** How far the view jumps at the shot (mrad) and how quickly it settles (s, from a steady position). */
  recoil: { kick: number; settle: number };
  /** Weight in kg: heavier is steadier and slower to carry. */
  weight: number;
}

/**
 * The Wren dart rifle (part 3.5): a slow, heavy dart for relocation, fertility control and collaring.
 * Never lethal; short range only (sim/tools.ts). Uses the same ballistics with its own spec.
 */
export const WREN: RifleSpec = {
  id: 'heron',
  name: 'Wren',
  blurb: 'Dart rifle: slow, short range, never lethal. For relocation, fertility control and collars.',
  muzzleVelocity: 75,
  dragK: 2.2e-3,
  sightHeight: 0.05,
  spinK: 0,
  windK: 1.2,
  coldBore: { x: 0, y: 0 },
  recoil: { kick: 2, settle: 0.3 },
  weight: 3.0,
};

export const RIFLES: Record<RifleSpec['id'], RifleSpec> = {
  heron: {
    id: 'heron',
    name: 'Heron',
    blurb: 'Light bolt rifle: easy to carry up a ridge, more jump at the shot.',
    muzzleVelocity: 800,
    dragK: 7.0e-4,
    sightHeight: 0.045,
    spinK: 0.45,
    windK: 2.4,
    coldBore: { x: 0.15, y: -0.25 },
    recoil: { kick: 9, settle: 0.6 },
    weight: 3.4,
  },
  cairn: {
    id: 'cairn',
    name: 'Cairn',
    blurb: 'Heavy long-range rifle: flatter and steadier, slow to move.',
    muzzleVelocity: 860,
    dragK: 5.2e-4,
    sightHeight: 0.05,
    spinK: 0.4,
    windK: 2.0,
    coldBore: { x: -0.1, y: 0.2 },
    recoil: { kick: 6, settle: 0.45 },
    weight: 6.2,
  },
};

export interface OpticSpec {
  id: 'lark' | 'thrush';
  name: string;
  blurb: string;
  /** First focal plane: marks true at every magnification. Second: marks true only at `refMag`. */
  plane: 'ffp' | 'sfp';
  refMag: number;
  /** Line weight of the reticle (SVG units). */
  weight: number;
}

export const OPTICS: Record<OpticSpec['id'], OpticSpec> = {
  lark: { id: 'lark', name: 'Lark', blurb: 'First focal plane: marks true at every magnification, thin at low power.', plane: 'ffp', refMag: 10, weight: 1 },
  thrush: { id: 'thrush', name: 'Thrush', blurb: 'Second focal plane: a bold reticle whose marks are true only at 10×.', plane: 'sfp', refMag: 10, weight: 1.8 },
};

/** Ammunition (plan part 5.10; RW-38): an optional lead-free sidegrade, not an upgrade. */
export type Ammo = 'standard' | 'lead-free';

export const AMMO: Record<Ammo, { label: string; note: string }> = {
  standard: { label: 'Standard (lead core)', note: 'The usual load. Lead fragments in remains left for scavengers can poison birds of prey.' },
  'lead-free': { label: 'Lead-free (copper)', note: 'Lighter and faster at the muzzle, but sheds speed sooner: a slightly different drop at long range. Nothing toxic left behind.' },
};

/**
 * The rifle with its load: lead-free is about 3% faster at the muzzle and about 8% draggier, so it shoots a
 * touch flatter out to the middle ranges and drops a little more at the far end. Zero again at 100 m.
 * Gameplay values, not load data.
 */
export function withAmmo(r: RifleSpec, ammo: Ammo): RifleSpec {
  return ammo === 'lead-free' ? { ...r, muzzleVelocity: r.muzzleVelocity * 1.03, dragK: r.dragK * 1.08 } : r;
}
