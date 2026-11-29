/**
 * Guided assist (PRD "Assist tiers", RW-44): where the bullet will land against the reticle, for the called
 * range and the zone-weighted crosswind. Information only: it never changes the shot. Pure.
 */
import type { CardRow } from './ballistics';

/** Linear read of the range card at any range. */
export function cardAt(card: readonly CardRow[], range: number): { elevation: number; windPerMs: number; spin: number } {
  const first = card[0] as CardRow;
  if (range <= first.range) return first;
  for (let i = 1; i < card.length; i++) {
    const a = card[i - 1] as CardRow;
    const b = card[i] as CardRow;
    if (range <= b.range) {
      const f = (range - a.range) / (b.range - a.range);
      return { elevation: a.elevation + (b.elevation - a.elevation) * f, windPerMs: a.windPerMs + (b.windPerMs - a.windPerMs) * f, spin: a.spin + (b.spin - a.spin) * f };
    }
  }
  return card[card.length - 1] as CardRow;
}

/**
 * The aim point: the spot on the reticle (mrad, + right, + up) that the bullet will hit, given the dial and a
 * crosswind call (m/s, + toward the right). Put the dot on the target.
 */
export function aimPoint(card: readonly CardRow[], range: number, crossMs: number, dial: { elev: number; wind: number }): { x: number; y: number } {
  const c = cardAt(card, range);
  return { x: c.windPerMs * crossMs + c.spin - dial.wind, y: -(c.elevation - dial.elev) };
}
