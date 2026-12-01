/**
 * The non-lethal toolbox (plan part 3.5; PRD "The toolbox"; RW-10), with the Wren dart rifle:
 * - relocate a native animal to another district (a vet attends; costly; risky on warm days; dose by weight).
 *   **Invasive species are never relocated.**
 * - fertility control: fewer births from treated breeding females for a few seasons; credible only for a
 *   small, contained group, because one dart treats one female.
 * - tag and collar: the animal's group is tracked. It narrows the census band and reveals animals that go
 *   missing with no recorded cause.
 * Pure: the field asks `dartOutcome` what happened, the season books it.
 */
import type { Age } from './ecology';

export type Purpose = 'relocate' | 'fertility' | 'collar';
export type Dose = 'S' | 'M' | 'L';
export const DOSES: Dose[] = ['S', 'M', 'L'];
export const DART_RANGE = 40;
/** Cost per animal worked (the vet and transport, the drug, the collar). */
export const TOOL_COST: Record<Purpose, number> = { relocate: 25, fertility: 8, collar: 12 };
export const PURPOSE_LABEL: Record<Purpose, string> = { relocate: 'Relocate', fertility: 'Fertility control', collar: 'Tag and collar' };
/** Seasons a fertility dart lasts. */
export const FERTILITY_SEASONS = 4;

export interface Target {
  species: 'deer' | 'boar';
  sex: 'f' | 'm';
  age: Age;
}

/** The dose for an animal's estimated weight: young small, yearlings and adult hinds medium, big adults large. */
export function rightDose(a: Target): Dose {
  if (a.age === 'young') return 'S';
  if (a.species === 'boar' && a.age !== 'yearling') return 'L';
  if (a.species === 'deer' && a.sex === 'm' && (a.age === 'adult' || a.age === 'old')) return 'L';
  return 'M';
}

/** A warm day: summer, or late in the day in spring and autumn. Moving a sedated animal then risks overheating. */
export const isWarm = (season: string, hour: number): boolean => season === 'summer' || (season !== 'winter' && hour > 11);

export type DartResult = 'relocated' | 'treated' | 'collared' | 'released' | 'refused' | 'ran off';

export interface DartOutcome {
  result: DartResult;
  /** What the player reads. */
  text: string;
  /** Conduct points for this dart. */
  points: number;
}

/**
 * What happens when a darted animal is reached. `roll` (0–1) comes from the seeded field stream and decides
 * the overheating risk.
 */
export function dartOutcome(i: { purpose: Purpose; animal: Target; dose: Dose; warm: boolean; roll: number }): DartOutcome {
  const a = i.animal;
  const want = DOSES.indexOf(rightDose(a));
  const got = DOSES.indexOf(i.dose);
  if (got < want) return { result: 'ran off', text: 'Under-dosed: it shook off the dart and ran. Judge the weight before you dose.', points: -6 };
  if (got > want) return { result: 'released', text: 'Over-dosed: its breathing slowed and the vet had to reverse the drug and release it. Too much is dangerous.', points: -15 };
  if (i.purpose === 'relocate') {
    if (a.species === 'boar') return { result: 'refused', text: 'Invasive boar are never relocated: that only moves the problem. The vet reversed the drug and released it.', points: -5 };
    if (i.warm && i.roll < 0.35) return { result: 'released', text: 'Too warm to move it safely: the vet cooled it and released it here.', points: 2 };
    return { result: 'relocated', text: 'Loaded with the vet and moved to a district with room for it.', points: 10 };
  }
  if (i.purpose === 'fertility') {
    if (a.sex !== 'f' || a.age === 'young') return { result: 'released', text: 'Fertility darts are for breeding females: the vet released it.', points: -4 };
    return { result: 'treated', text: `Treated: fewer young from her for about ${FERTILITY_SEASONS / 4} year. One dart, one female: it only counts in a small group.`, points: 8 };
  }
  return { result: 'collared', text: 'Collared: her group is tracked now. The census narrows, and any animal that goes missing will show.', points: 8 };
}

/**
 * Collars reveal missing animals: of the animals lost with no recorded cause (no cull, no predator, no
 * disease, no habitat loss), the share living in collared groups shows up as missing.
 */
export function missingFromCollars(unrecorded: number, collared: number, population: number): number {
  if (unrecorded <= 0 || collared <= 0 || population <= 0) return 0;
  return Math.max(1, Math.round(unrecorded * Math.min(1, collared / population)));
}
