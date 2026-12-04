/**
 * Hides and fieldcraft (plan part 5.10; PRD "Hides and fieldcraft", RW-31). A brush hide is built from local
 * cover (it needs trees close by); a high seat stands at a field edge. Both break up the player's outline, and
 * how well depends on the light: in deep shadow at dawn and dusk a brush hide works best, at midday the sun
 * shows the outline through it. A high seat lifts the player above the animals' line of sight and their
 * scent. The effect is a pair of multipliers the shared detection model already reads. Pure.
 */
export type HideKind = 'brush' | 'high-seat';

export interface Hide {
  kind: HideKind;
  x: number;
  z: number;
}

/** How far from a hide the player still counts as in it, m. */
export const HIDE_R = 3;
/** Seconds to build a brush hide. */
export const BUILD_S = 20;
/** Height a high seat lifts the eye, m. */
export const SEAT_LIFT = 3.5;

/** A brush hide needs at least two trees within 12 m to build from. */
export const canBuildBrush = (treesNear: number): boolean => treesNear >= 2;

/** Shade from the hour: deep at dawn and dusk, thin at midday; the night has its own darkness. */
export function shade(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  if (h < 5 || h > 21) return 0.6;
  const fromNoon = Math.abs(h - 13) / 8; // 0 at 13:00, 1 at 05:00 and 21:00
  return 0.35 + 0.65 * Math.min(1, fromNoon);
}

/** Cover from a hide: how much less the player is seen and smelled (0 = no help, 1 = invisible). */
export function cover(h: Hide | null, eye: { x: number; z: number }, speed: number, hour: number): { sight: number; scent: number } {
  if (!h || Math.hypot(eye.x - h.x, eye.z - h.z) > HIDE_R) return { sight: 0, scent: 0 };
  const still = speed < 0.3 ? 1 : 0.25; // moving inside a hide gives most of it away
  if (h.kind === 'high-seat') return { sight: 0.55 * still, scent: 0.6 };
  return { sight: (0.35 + 0.45 * shade(hour)) * still, scent: 0 };
}

/** High seats at the field edges: one beside each of the first meadows, a little toward the start. */
export function highSeats(homes: Array<{ x: number; z: number }>, from: { x: number; z: number }, n = 2): Hide[] {
  return homes.slice(0, n).map((g) => {
    const dx = from.x - g.x;
    const dz = from.z - g.z;
    const d = Math.hypot(dx, dz) || 1;
    return { kind: 'high-seat', x: g.x + (dx / d) * 90, z: g.z + (dz / d) * 90 };
  });
}
