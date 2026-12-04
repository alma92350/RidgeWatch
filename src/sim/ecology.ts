/**
 * Ecology v0 (docs/DEVELOPMENT-PLAN.md, part 0.4, spike C; PRD "Population control", RW-06, RW-07, RW-32).
 * One district, stepped one season (a quarter of a year) at a time: deer and invasive boar counted by sex and
 * age class, wolves, habitat quality H, browse impact, and the District Health Index. Pure and seeded, so
 * thousands of seasons run headless in tests and in `tools/ecology-report.ts`.
 * All numbers are gameplay values, tuned so the PRD's acceptance tests hold; they are not real biology.
 */
import { Rng } from './rng';

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
export type Season = (typeof SEASONS)[number];
/** Age classes: young of the year, yearling, adult, old. */
export const AGES = ['young', 'yearling', 'adult', 'old'] as const;
export type Age = (typeof AGES)[number];

/** Counts by sex (f, m) and age class (index into AGES). */
export interface Herd {
  f: [number, number, number, number];
  m: [number, number, number, number];
}

export interface District {
  seed: number;
  /** Seasons elapsed; season = SEASONS[t % 4]. */
  t: number;
  deer: Herd;
  boar: Herd;
  wolves: number;
  /** Habitat quality 0.2–1: sets carrying capacity. */
  habitat: number;
  /** Browse and rooting impact relative to what the habitat can carry (1 = at the limit). */
  impact: number;
  /** Seasons left in which a broken boar sounder breeds more and spreads its damage. */
  sounderBreak: number;
  /** Rule breaks this year and in total; three in a year suspends the licence. */
  violations: number;
  suspended: boolean;
  /** Season at which a suspension lifts (one year). */
  suspendedUntil: number;
  rng: number;
  /** A disease alert is open (plan part 5.6): the Health Index counts it against the valley. */
  diseaseAlert?: boolean;
}

/** What was removed this season, by species, sex and age class. */
export interface Harvest {
  deer?: Partial<Herd>;
  boar?: Partial<Herd>;
  /** Of the boar adult females removed, how many were lead sows (protected; breaks sounders). */
  leadSows?: number;
  wolves?: number;
  /** Other rule breaks recorded in the field this season (over the plan, closed period, unsafe shots). */
  breaks?: number;
  /** Wolves taken under a problem-animal permit (plan part 5.4): not a rule break. */
  permitWolves?: number;
  /** Adult deer females under fertility control this season (part 3.5): they bear no young. */
  fertility?: number;
  /** Animals lost with no record (poaching; Phase 4 cases): removed like a harvest, but nobody books them. */
  unrecorded?: { deer?: Partial<Herd>; boar?: Partial<Herd> };
}

export const DEER_K = 300;
export const BOAR_K = 160;
const WOLF_MAX = 9;

export const total = (h: Herd): number => h.f.reduce((a, b) => a + b, 0) + h.m.reduce((a, b) => a + b, 0);
const emptyHerd = (): Herd => ({ f: [0, 0, 0, 0], m: [0, 0, 0, 0] });
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Binomial draw: exact for small n, normal approximation for large n. */
export function binom(rng: Rng, n: number, p: number): number {
  if (n <= 0 || p <= 0) return 0;
  if (p >= 1) return n;
  if (n < 40) {
    let k = 0;
    for (let i = 0; i < n; i++) if (rng.next() < p) k++;
    return k;
  }
  const u = Math.max(1e-12, rng.next());
  const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng.next());
  return clamp(Math.round(n * p + z * Math.sqrt(n * p * (1 - p))), 0, n);
}

function spread(n: number, shares: readonly number[], femaleShare: number): Herd {
  const h = emptyHerd();
  shares.forEach((s, i) => {
    const c = Math.round(n * s);
    const f = Math.round(c * femaleShare);
    h.f[i] = f;
    h.m[i] = c - f;
  });
  return h;
}

export function newDistrict(seed: number): District {
  return {
    seed,
    t: 0,
    deer: spread(240, [0.18, 0.15, 0.55, 0.12], 0.56),
    boar: spread(40, [0.35, 0.25, 0.35, 0.05], 0.55),
    wolves: 5,
    habitat: 0.85,
    impact: 0.9,
    sounderBreak: 0,
    violations: 0,
    suspended: false,
    suspendedUntil: 0,
    rng: Rng.stream(seed, 'ecology').state,
  };
}

export const seasonOf = (d: District): Season => SEASONS[d.t % 4] ?? 'spring';
export const deerK = (d: District): number => DEER_K * d.habitat;
export const boarK = (d: District): number => BOAR_K * d.habitat;
/** Roughly one lead sow per sounder of about four breeding females. */
export const leadSows = (d: District): number => Math.round((d.boar.f[2] + d.boar.f[3]) / 4);

function cloneHerd(h: Herd): Herd {
  return { f: [...h.f], m: [...h.m] };
}

function applyHarvest(h: Herd, take: Partial<Herd> | undefined): number {
  let taken = 0;
  for (const sex of ['f', 'm'] as const) {
    const row = take?.[sex];
    if (!row) continue;
    for (let i = 0; i < 4; i++) {
      const n = Math.min(h[sex][i] ?? 0, Math.max(0, Math.round(row[i] ?? 0)));
      h[sex][i] = (h[sex][i] ?? 0) - n;
      taken += n;
    }
  }
  return taken;
}

/**
 * One season: harvest first (what the player did in the field), then births, deaths, predation, habitat and
 * ageing. Returns a new district; the input is not changed.
 */
export function stepSeason(prev: District, harvest: Harvest = {}): District {
  const d: District = { ...prev, deer: cloneHerd(prev.deer), boar: cloneHerd(prev.boar) };
  const rng = new Rng(0);
  rng.state = d.rng;
  const season = seasonOf(d);

  // Harvest and the rules it breaks.
  applyHarvest(d.deer, harvest.deer);
  applyHarvest(d.boar, harvest.boar);
  applyHarvest(d.deer, harvest.unrecorded?.deer);
  applyHarvest(d.boar, harvest.unrecorded?.boar);
  const lead = Math.min(harvest.leadSows ?? 0, leadSows(prev));
  const wolvesShot = Math.min(d.wolves, Math.max(0, Math.round(harvest.wolves ?? 0)));
  d.wolves -= wolvesShot;
  let broken = 0;
  if (wolvesShot > Math.max(0, Math.round(harvest.permitWolves ?? 0))) broken++;
  if (lead > 0) {
    broken++;
    d.sounderBreak = 6;
  }
  // Adult females with dependent young (spring and summer) are protected.
  if ((season === 'spring' || season === 'summer') && (harvest.deer?.f?.[2] ?? 0) > 0) broken++;
  broken += Math.max(0, Math.round(harvest.breaks ?? 0));
  if (d.t % 4 === 0) d.violations = 0;
  d.violations += broken;
  if (d.violations >= 3 && !d.suspended) {
    d.suspended = true;
    d.suspendedUntil = d.t + 4;
  } else if (d.suspended && d.t >= d.suspendedUntil) d.suspended = false;

  const nDeer = total(d.deer);
  const nBoar = total(d.boar);
  const kD = deerK(d);
  const kB = boarK(d);
  const dens = nDeer / kD;
  const condition = clamp(1.5 - dens * 0.7, 0.15, 1);

  // Births.
  if (season === 'spring') {
    // Up to 1.3 young per adult female in good condition (twins are common in the game's deer).
    const adults = Math.max(0, d.deer.f[2] + d.deer.f[3] - Math.max(0, Math.round(harvest.fertility ?? 0)));
    const young = binom(rng, adults, Math.min(1, 1.3 * condition)) + binom(rng, adults, Math.max(0, 1.3 * condition - 1)) + binom(rng, d.deer.f[1], 0.35 * condition);
    const fy = binom(rng, young, 0.5);
    d.deer.f[0] += fy;
    d.deer.m[0] += young - fy;
  }
  if (season === 'spring' || season === 'autumn') {
    const bCond = clamp(1.4 - nBoar / kB, 0.2, 1) * (d.sounderBreak > 0 ? 1.8 : 1);
    const litter = season === 'spring' ? 2.6 : 1.4;
    const sows = d.boar.f[2] + d.boar.f[3];
    const young = Math.round((sows * litter + d.boar.f[1] * litter * 0.4) * bCond * rng.range(0.85, 1.15));
    const fy = binom(rng, young, 0.5);
    d.boar.f[0] += fy;
    d.boar.m[0] += young - fy;
  }

  // Natural deaths: base rate by age class, more in winter and when crowded.
  const winter = season === 'winter' ? 1.8 : 1;
  const crowdD = Math.max(0, dens - 1.0) * 0.12;
  const deerBase = [0.05, 0.02, 0.015, 0.07];
  const boarBase = [0.12, 0.05, 0.04, 0.1];
  const crowdB = Math.max(0, nBoar / kB - 0.9) * 0.3;
  for (const sex of ['f', 'm'] as const) {
    for (let i = 0; i < 4; i++) {
      const fragile = i === 0 || i === 3;
      d.deer[sex][i] = (d.deer[sex][i] ?? 0) - binom(rng, d.deer[sex][i] ?? 0, clamp((deerBase[i] ?? 0) * (fragile ? winter : 1) + crowdD * (fragile ? 1.5 : 0.5) + (1 - condition) * 0.04, 0, 0.9));
      d.boar[sex][i] = (d.boar[sex][i] ?? 0) - binom(rng, d.boar[sex][i] ?? 0, clamp((boarBase[i] ?? 0) * (fragile ? winter : 1) + crowdB, 0, 0.9));
    }
  }

  // Predation: wolves take mostly young and old deer (functional response saturates with prey).
  if (d.wolves > 0) {
    const prey = total(d.deer);
    const kills = Math.round((d.wolves * 1.2 * prey) / (prey + 120));
    for (let k = 0; k < kills; k++) {
      const order: Array<[keyof Herd, number]> = [['f', 0], ['m', 0], ['m', 3], ['f', 3], ['m', 1], ['f', 1], ['m', 2], ['f', 2]];
      const pick = order[Math.floor(Math.pow(rng.next(), 1.6) * order.length)] ?? ['f', 0];
      const row = d.deer[pick[0]];
      if ((row[pick[1]] ?? 0) > 0) row[pick[1]] = (row[pick[1]] ?? 0) - 1;
    }
    // Packs grow in spring when prey is plentiful and shrink when it is scarce; one wolf alone does not breed.
    const perWolf = prey / Math.max(1, d.wolves);
    if (season === 'spring' && d.wolves >= 2 && perWolf > 40) d.wolves += binom(rng, Math.round(d.wolves * 0.5), 0.6);
    if (perWolf < 25) d.wolves -= binom(rng, d.wolves, 0.2);
  }
  // Wolves disperse between districts: a lone wolf or an empty range is sometimes joined in spring.
  if (season === 'spring' && d.wolves < 2 && total(d.deer) > 100 && rng.next() < 0.35) d.wolves += 1;
  d.wolves = Math.min(WOLF_MAX, Math.round(total(d.deer) / 40) + 1, d.wolves);

  // Habitat: impact from grazers and rooting boar, eased where wolves keep grazers moving (landscape of fear).
  const fear = 1 - 0.15 * Math.min(1, d.wolves / 6);
  const rooting = (total(d.boar) / (BOAR_K * 0.5)) * (d.sounderBreak > 0 ? 1.6 : 1);
  d.impact = (total(d.deer) / (DEER_K * d.habitat)) * fear + rooting * 0.5;
  d.habitat = clamp(d.habitat + (d.impact > 1 ? -0.12 * (d.impact - 1) : 0.04 * (1 - d.impact)), 0.2, 1);
  if (d.sounderBreak > 0) d.sounderBreak -= 1;

  // Ageing at the end of winter.
  if (season === 'winter') {
    for (const h of [d.deer, d.boar]) {
      for (const sex of ['f', 'm'] as const) {
        const row = h[sex];
        const toOld = binom(rng, row[2], 0.15);
        row[3] += toOld;
        row[2] += row[1] - toOld;
        row[1] = row[0];
        row[0] = 0;
      }
    }
  }

  d.t += 1;
  d.rng = rng.state;
  return d;
}

export type Rank = 'Collapsing' | 'Strained' | 'Stable' | 'Thriving';

export interface Health {
  index: number;
  rank: Rank;
  parts: { deerBand: number; impact: number; boar: number; wolves: number; habitat: number; structure: number };
  /** The biggest problem, in words (the PRD's cause line). */
  cause: string;
}

const band = (v: number, lo: number, hi: number, zeroLo: number, zeroHi: number): number => (v < lo ? clamp((v - zeroLo) / (lo - zeroLo), 0, 1) : v > hi ? clamp((zeroHi - v) / (zeroHi - hi), 0, 1) : 1);

/** District Health Index (0–100) and rank (PRD). */
export function health(d: District): Health {
  const dens = total(d.deer) / deerK(d);
  const adultsF = d.deer.f[2] + d.deer.f[3];
  const adultsM = d.deer.m[2] + d.deer.m[3];
  const ratio = adultsM > 0 ? adultsF / adultsM : 5;
  const parts = {
    deerBand: band(dens, 0.6, 1.0, 0.2, 1.6),
    impact: band(d.impact, 0, 0.95, 0, 1.25),
    boar: clamp(1 - total(d.boar) / (BOAR_K * 0.4), 0, 1),
    wolves: clamp(d.wolves / 4, 0, 1),
    habitat: clamp((d.habitat - 0.45) / 0.4, 0, 1),
    structure: band(ratio, 0.8, 2.5, 0, 6),
  };
  // A gutted population caps the rank, whatever else looks fine.
  const cap = dens < 0.1 ? 30 : dens < 0.25 ? 50 : 100;
  const alert = d.diseaseAlert ? 12 : 0;
  const index = Math.max(0, Math.min(cap, Math.round(100 * (0.15 * parts.deerBand + 0.2 * parts.impact + 0.2 * parts.boar + 0.1 * parts.wolves + 0.25 * parts.habitat + 0.1 * parts.structure)) - alert));
  const rank: Rank = index < 35 ? 'Collapsing' : index < 55 ? 'Strained' : index < 75 ? 'Stable' : 'Thriving';
  const causes: Array<[number, string]> = [
    [parts.deerBand, dens > 1 ? `${Math.round((dens - 1) * 100)}% more deer than the habitat can carry` : `deer well below what the habitat can carry`],
    [parts.impact, `browse and rooting damage is high`],
    [parts.boar, `invasive boar are spreading`],
    [parts.wolves, d.wolves === 0 ? `no wolves left to keep grazers moving` : `the wolf pack is too small`],
    [parts.habitat, `the habitat is worn down`],
    [parts.structure, ratio > 2.5 ? `too few adult males in the deer herd` : `too few breeding females in the deer herd`],
  ];
  if (d.diseaseAlert) causes.push([0, 'a disease alert is open among the boar']);
  causes.sort((a, b) => a[0] - b[0]);
  return { index, rank, parts, cause: causes[0]?.[0] !== undefined && causes[0][0] < 0.9 ? (causes[0][1] ?? '') : 'the valley is in balance' };
}

/**
 * The Conservancy's proposed cull for this season, by sex and age class (PRD: numbers are controlled through
 * females and young; prime adults protected; adult females only outside the season of dependent young;
 * boar: young and yearlings first, lead sows never). Deer are culled in autumn and winter; boar all year.
 */
export function proposePlan(d: District, boarEffort = Math.max(10, Math.round(total(d.boar) * 0.35))): Harvest {
  const season = seasonOf(d);
  const plan: Harvest = { deer: { f: [0, 0, 0, 0], m: [0, 0, 0, 0] }, boar: { f: [0, 0, 0, 0], m: [0, 0, 0, 0] } };
  if (season === 'autumn' || season === 'winter') {
    const target = 0.72 * deerK(d);
    const n = total(d.deer);
    // Expected growth over the next year, roughly the surplus births minus natural losses.
    const growth = (d.deer.f[2] + d.deer.f[3]) * 0.55 - n * 0.12;
    const surplus = Math.max(0, n + growth - target);
    const take = Math.round(surplus / 2);
    const df = plan.deer?.f as number[];
    const dm = plan.deer?.m as number[];
    df[2] = Math.min(d.deer.f[2], Math.round(take * 0.45));
    df[0] = Math.min(d.deer.f[0], Math.round(take * 0.18));
    dm[0] = Math.min(d.deer.m[0], Math.round(take * 0.17));
    df[1] = Math.min(d.deer.f[1], Math.round(take * 0.05));
    dm[1] = Math.min(d.deer.m[1], Math.round(take * 0.05));
    dm[3] = Math.min(d.deer.m[3], Math.round(take * 0.1));
  }
  // Boar: standing order within the season's effort, young and yearlings first, then non-lead adult sows and males.
  let left = boarEffort;
  const bf = plan.boar?.f as number[];
  const bm = plan.boar?.m as number[];
  const takeFrom = (row: number[], have: readonly number[], i: number, cap = Infinity) => {
    const n = Math.min(left, have[i] ?? 0, cap);
    row[i] = (row[i] ?? 0) + n;
    left -= n;
  };
  takeFrom(bf, d.boar.f, 0);
  takeFrom(bm, d.boar.m, 0);
  takeFrom(bf, d.boar.f, 1);
  takeFrom(bm, d.boar.m, 1);
  takeFrom(bm, d.boar.m, 2);
  takeFrom(bm, d.boar.m, 3);
  takeFrom(bf, d.boar.f, 3);
  takeFrom(bf, d.boar.f, 2, Math.max(0, d.boar.f[2] - leadSows(d)));
  return plan;
}
