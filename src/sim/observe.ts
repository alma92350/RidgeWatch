/**
 * Observation mode (plan part 5.10; PRD "Observation", RW-19): a camera instead of a rifle. Count and
 * photograph, no weapon. Each photograph of an animal names what it is (species, sex and age class for deer
 * and boar), and the field journal keeps the classes ever photographed and the best count of one outing.
 * Pure.
 */
export interface Journal {
  /** Photographs taken, all time. */
  photos: number;
  /** Classes ever photographed, e.g. "deer f adult", "wolf". */
  classes: string[];
  /** Most different animals photographed in one outing. */
  best: number;
}

export const newJournal = (): Journal => ({ photos: 0, classes: [], best: 0 });

/** Every class the journal can hold: deer and boar by sex and age, and the other wildlife. */
export const ALL_CLASSES: string[] = [
  ...(['deer', 'boar'] as const).flatMap((sp) => (['f', 'm'] as const).flatMap((sex) => ['young', 'yearling', 'adult', 'old'].map((age) => `${sp} ${sex} ${age}`))),
  'wolf',
  'bear',
  'fox',
  'hare',
  'duck',
];

export interface Shot {
  /** Animal id (herd `a:<id>`, wildlife `w:<id>`), so one animal counts once per outing. */
  id: string;
  cls: string;
}

/** The outing's photographs added to the journal. */
export function addOuting(j: Journal, shots: Shot[]): Journal {
  const unique = new Set(shots.map((s) => s.id)).size;
  const classes = [...new Set([...j.classes, ...shots.map((s) => s.cls).filter((c) => ALL_CLASSES.includes(c))])].sort();
  return { photos: j.photos + shots.length, classes, best: Math.max(j.best, unique) };
}

/** Words for a class: "deer f adult" → "Deer, adult female". */
export function classLabel(cls: string): string {
  const [sp, sex, age] = cls.split(' ');
  if (!sex) return cls === 'duck' ? 'Waterfowl' : `${cls[0]?.toUpperCase()}${cls.slice(1)}`;
  const who = age === 'young' ? 'young' : age === 'yearling' ? `yearling ${sex === 'f' ? 'female' : 'male'}` : `${age} ${sex === 'f' ? 'female' : 'male'}`;
  return `${sp === 'deer' ? 'Deer' : 'Boar'}, ${who}`;
}

export function normalizeJournal(v: unknown): Journal {
  const r = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(0, Math.min(1e6, Math.round(x))) : 0);
  return { photos: n(r.photos), classes: (Array.isArray(r.classes) ? r.classes : []).filter((c): c is string => typeof c === 'string' && ALL_CLASSES.includes(c)), best: n(r.best) };
}
