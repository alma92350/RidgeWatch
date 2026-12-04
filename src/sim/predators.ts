/**
 * Predator conflict (plan part 5.4; PRD "Predators", "Predator tools"; RW-36). Wolves sometimes take
 * livestock on the farms at the valley's edge: more when wild prey is scarce, and more when a pack has been
 * broken (a lone or paired wolf turns to easy prey). The Conservancy's tools resolve conflict without breaking
 * packs: guard dogs, electric fencing, removing attractants. Lethal action is allowed only on a named
 * problem-animal permit, granted when attacks stay high for two seasons although tools are in place.
 * Pure.
 */
import { total, type District } from './ecology';

export type PredatorTool = 'guard' | 'fence' | 'attractants';

export const PREDATOR_TOOLS: Record<PredatorTool, { label: string; cost: number; cut: number; note: string }> = {
  guard: { label: 'Guard dogs with the flocks', cost: 15, cut: 0.4, note: 'Dogs stay with the sheep; wolves learn to avoid them.' },
  fence: { label: 'Electric fencing at the farms', cost: 25, cut: 0.45, note: 'Keeps wolves out of the night pens.' },
  attractants: { label: 'Remove carcasses and stored feed', cost: 5, cut: 0.2, note: 'Nothing left out that draws wolves to the farms.' },
};

export interface PredatorState {
  tools: Record<PredatorTool, boolean>;
  /** Livestock attacks reported, newest last (up to eight seasons). */
  attacks: number[];
  /** A problem-animal permit for one named wolf, and whether it has been used. */
  permit: boolean;
  permitUsed: boolean;
}

export const newPredators = (): PredatorState => ({ tools: { guard: false, fence: false, attractants: false }, attacks: [], permit: false, permitUsed: false });

/** Livestock attacks this season: from the pack's size, the wild prey, a broken pack, and the tools in place. */
export function livestockAttacks(d: District, tools: Record<PredatorTool, boolean>, packBroken = false): number {
  if (d.wolves <= 0) return 0;
  const prey = total(d.deer);
  const hungry = Math.max(0, 8 - prey / 25); // scarce wild prey sends wolves to the farms
  let raw = d.wolves * 0.5 + hungry + (packBroken || d.wolves <= 2 ? 3 : 0);
  for (const t of Object.keys(tools) as PredatorTool[]) if (tools[t]) raw *= 1 - PREDATOR_TOOLS[t].cut;
  return Math.round(raw);
}

export const toolCost = (tools: Record<PredatorTool, boolean>): number => (Object.keys(tools) as PredatorTool[]).reduce((t, k) => t + (tools[k] ? PREDATOR_TOOLS[k].cost : 0), 0);

/** A permit is due when attacks stayed at 4 or more for the last two seasons with at least one tool in place. */
export function permitDue(p: PredatorState): boolean {
  const last = p.attacks.slice(-2);
  return last.length === 2 && last.every((a) => a >= 4) && Object.values(p.tools).some(Boolean);
}

/** The season's end for predators: record the attacks and decide the permit. */
export function predatorSeason(p: PredatorState, d: District, packBroken: boolean): PredatorState {
  const attacks = [...p.attacks, livestockAttacks(d, p.tools, packBroken)].slice(-8);
  const next = { ...p, tools: { ...p.tools }, attacks };
  const due = permitDue(next);
  return { ...next, permit: due && !p.permitUsed ? true : p.permit && !p.permitUsed, permitUsed: due ? p.permitUsed : false };
}

export function normalizePredators(v: unknown): PredatorState {
  const r = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  const t = r.tools && typeof r.tools === 'object' ? (r.tools as Record<string, unknown>) : {};
  return {
    tools: { guard: t.guard === true, fence: t.fence === true, attractants: t.attractants === true },
    attacks: (Array.isArray(r.attacks) ? r.attacks : []).filter((a): a is number => typeof a === 'number' && Number.isFinite(a)).map((a) => Math.max(0, Math.min(99, Math.round(a)))).slice(-8),
    permit: r.permit === true,
    permitUsed: r.permitUsed === true,
  };
}

/**
 * Indicator species (plan part 5.5): hares, foxes and waterfowl are never targets, but they show how the
 * valley is doing. Hares follow the ground cover, foxes follow the hares, waterfowl follow the wetland edge.
 */
export function indicators(d: District): Array<{ label: string; word: string; good: boolean }> {
  const cover = Math.max(0, Math.min(1, d.habitat * (1.4 - Math.min(1.4, d.impact) * 0.6)));
  const word = (v: number) => (v > 0.7 ? 'thriving' : v > 0.5 ? 'steady' : v > 0.3 ? 'thin' : 'scarce');
  const fox = cover * 0.9 + 0.08;
  const fowl = Math.max(0, Math.min(1, d.habitat * 0.9 + 0.1 - Math.max(0, d.impact - 1) * 0.5));
  return [
    { label: 'Hares', word: word(cover), good: cover > 0.5 },
    { label: 'Foxes', word: word(fox), good: fox > 0.5 },
    { label: 'Waterfowl', word: word(fowl), good: fowl > 0.5 },
  ];
}
