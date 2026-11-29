/**
 * Optics as gameplay (PRD RW-28; plan part 1.5). Pure maths the scope drawing and the tests share.
 * - Focal plane: a first-focal-plane reticle grows with the image, so its marks are true at any
 *   magnification; a second-focal-plane reticle stays the same size, so its marks are true only at its
 *   reference magnification.
 * - Parallax: with the focus set off the target's distance, the reticle seems to move against the target as
 *   the eye moves behind the scope; set right, it does not.
 * - Mirage (heat shimmer) shows only with the focus near the target's distance.
 */
import type { OpticSpec } from '../content/gear';

/** SVG units (of −100…100 across the lens) per reticle mark of the reticle as drawn. */
export function markSpacing(optic: Pick<OpticSpec, 'plane' | 'refMag'>, lensMrad: number, mag: number): number {
  const unitsPerTrueMrad = 200 / lensMrad;
  // A second-focal-plane mark spans refMag/mag true mrad: wider apart than true below refMag, closer above.
  return unitsPerTrueMrad * markValue(optic, mag);
}

/** How many true mrad one reticle mark spans at this magnification (1 means the marks are true). */
export function markValue(optic: Pick<OpticSpec, 'plane' | 'refMag'>, mag: number): number {
  return optic.plane === 'ffp' ? 1 : optic.refMag / Math.max(0.1, mag);
}

/** Apparent reticle shift against the target (mrad) for an eye offset behind the scope (−1…1 of the eye box). */
export function parallaxError(focusM: number, rangeM: number, eye: { x: number; y: number }): { x: number; y: number } {
  const k = 0.6 * 100 * (1 / Math.max(1, rangeM) - 1 / Math.max(1, focusM));
  return { x: eye.x * k, y: eye.y * k };
}

/** Mirage shows when the focus is within 15% of the distance to what you look at. */
export const mirageVisible = (focusM: number, rangeM: number): boolean => Math.abs(rangeM / Math.max(1, focusM) - 1) < 0.15;

/** Mirage lean (degrees, + leaning right) and drift speed (relative) from the crosswind there (m/s, + to the right). */
export function mirage(crossMs: number): { lean: number; speed: number; boil: boolean } {
  return { lean: Math.max(-45, Math.min(45, crossMs * 7)), speed: crossMs, boil: Math.abs(crossMs) < 0.6 };
}
