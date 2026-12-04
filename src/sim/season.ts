/**
 * Season mode (plan parts 3.1–3.2; PRD "Population control", "The cull plan"; RW-06, RW-07, RW-35).
 *
 * The season state wraps the district (ecology.ts) with what the player does in it this season: the cull plan
 * they set on the board, what they have taken so far, rule breaks, outings, and hunting pressure.
 *
 * Reconciliation (ADR-04) is the one place where the field and the counts meet:
 * - `scenePlan(state)` says what an outing draws from the counts (groups by species, how wary they are);
 * - `reconcile(state, outcome)` books what an outing removed against the counts (never more than exist),
 *   adds its rule breaks, and adds its disturbance to the pressure;
 * - `endSeason(state)` applies the season's takes through `stepSeason` and starts the next season.
 * Pure and deterministic: the same state and outcomes give the same seasons, in a Worker, in Node or in tests.
 */
import type { SpawnPlan } from './animal';
import type { ClassId, Contract, Order } from './contract';
import { AGES, health, leadSows, newDistrict, proposePlan, seasonOf, SEASONS, stepSeason, total, deerK, BOAR_K, type Age, type District, type Harvest, type Herd, type Rank, type Season } from './ecology';
import { activeMethods, methodsCost, takeCensus, type Census, type Method } from './census';
import { applyDeaths, diseaseSeason, newDisease, normalizeDisease, type DiseaseState } from './disease';
import { newPredators, normalizePredators, predatorSeason, toolCost, type PredatorState } from './predators';
import { FERTILITY_SEASONS, missingFromCollars, PURPOSE_LABEL, TOOL_COST, type DartResult, type Purpose } from './tools';
import { Rng } from './rng';

export type Species = 'deer' | 'boar';
export type Sex = 'f' | 'm';
export interface Plan {
  deer: Herd;
  boar: Herd;
}
export const OUTINGS = 3;
/** Other licensed hunters carry out this share of what is left on the plan at the season's end. */
export const OTHERS_FILL = 0.85;

export const zeroHerd = (): Herd => ({ f: [0, 0, 0, 0], m: [0, 0, 0, 0] });
export const zeroPlan = (): Plan => ({ deer: zeroHerd(), boar: zeroHerd() });
const clampN = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const herdOf = (h: Partial<Herd> | undefined): Herd => ({ f: [...(h?.f ?? [0, 0, 0, 0])] as Herd['f'], m: [...(h?.m ?? [0, 0, 0, 0])] as Herd['m'] });
export const planOf = (h: Harvest): Plan => ({ deer: herdOf(h.deer), boar: herdOf(h.boar) });
export const planTotal = (p: Plan): number => total(p.deer) + total(p.boar);

export interface SeasonRecord {
  t: number;
  season: Season;
  year: number;
  health: number;
  rank: Rank;
  cause: string;
  /** True counts and state at the start of this season (the report shows estimates, part 3.3). */
  deer: number;
  boar: number;
  wolves: number;
  impact: number;
  habitat: number;
  /** Animals taken in the season that just ended (the player and other hunters), the player's share, and the rule breaks. */
  taken: number;
  yours: number;
  violations: number;
  /** The census the player saw for this season: deer and boar [lo, mid, hi], the browse plots, the funds. */
  deerEst: [number, number, number];
  boarEst: [number, number, number];
  impactPlot: number;
  funds: number;
  /** Animals that collared groups show missing with no recorded cause (part 3.5). */
  missing: number;
}

/** Non-lethal tools (part 3.5): collared animals per species, fertility-treated females, animals relocated. */
export interface Tools {
  collared: { deer: number; boar: number };
  fertility: { treated: number; seasons: number };
  relocated: number;
}
export const noTools = (): Tools => ({ collared: { deer: 0, boar: 0 }, fertility: { treated: 0, seasons: 0 }, relocated: 0 });
export const INCOME = 60;
export const FINE = 15;

export interface SeasonState {
  seed: number;
  district: District;
  plan: Plan;
  taken: Plan;
  leadSowsTaken: number;
  breaks: number;
  outings: number;
  /** Hunting pressure 0–1: shots and alarms raise it, each season halves it; animals grow warier. */
  pressure: number;
  history: SeasonRecord[];
  /** Census methods paid for (part 3.3), this season's census, the Conservancy funds, the toolbox's state. */
  methods: Method[];
  census: Census;
  funds: number;
  tools: Tools;
  /** Animals relocated out of the district this season (part 3.5): they leave, but are not a cull. */
  moved: Plan;
  /** Predator conflict: tools in place, livestock attacks, the problem-animal permit (plan part 5.4). */
  predators: PredatorState;
  /** Wolves shot this season, and how many under the permit. */
  wolvesTaken: number;
  permitWolves: number;
  /** The fictional notifiable disease among the boar (plan part 5.6). */
  disease: DiseaseState;
  /** Birds of prey, 0–1 (plan part 5.10): lead in gut piles and remains poisons them; they recover slowly. */
  raptors: number;
  /** Animals the player took with lead-core ammunition this season. */
  leadShots: number;
}

export const yearOf = (d: District): number => Math.floor(d.t / 4) + 1;

export function record(d: District, taken: number, violations: number, yours = 0, census: Census = takeCensus(d, ['transect']), funds = 0, missing = 0): SeasonRecord {
  const h = health(d);
  return {
    t: d.t,
    season: seasonOf(d),
    year: yearOf(d),
    health: h.index,
    rank: h.rank,
    cause: h.cause,
    deer: total(d.deer),
    boar: total(d.boar),
    wolves: d.wolves,
    impact: d.impact,
    habitat: d.habitat,
    taken,
    yours,
    violations,
    deerEst: [census.deer.lo, census.deer.mid, census.deer.hi],
    boarEst: [census.boar.lo, census.boar.mid, census.boar.hi],
    impactPlot: census.impact,
    funds,
    missing,
  };
}

/** A new season mode in Pine Ridge: it opens in autumn, when the deer season opens. */
export function newSeasonState(seed: number): SeasonState {
  const d = stepSeason(stepSeason(newDistrict(seed)));
  const census = takeCensus(d, activeMethods([], 0));
  return { seed, district: d, plan: adjustPlan(d, planOf(proposePlan(d))).plan, taken: zeroPlan(), leadSowsTaken: 0, breaks: 0, outings: 0, pressure: 0, history: [record(d, 0, 0, 0, census, 100)], methods: [], census, funds: 100, tools: noTools(), moved: zeroPlan(), predators: newPredators(), wolvesTaken: 0, permitWolves: 0, disease: newDisease(), raptors: 0.8, leadShots: 0 };
}

// ---- The board's rules: closed periods, protected classes, limits (part 3.2) ----

export const AGE_LABEL = ['young', 'yearling', 'adult', 'old'] as const;

export function closedPeriod(season: Season, species: Species, _sex: Sex, _age: number): string | null {
  if (species === 'deer' && (season === 'spring' || season === 'summer')) return 'closed: the young are small';
  return null;
}

export function protectedClass(species: Species, sex: Sex, age: number): string | null {
  if (species === 'deer' && sex === 'm' && age === 2) return 'protected: prime males';
  return null;
}

export interface Cell {
  species: Species;
  sex: Sex;
  age: number;
  label: string;
  proposed: number;
  /** In the district now (adult sows: less the lead sows, which are never on a plan). */
  available: number;
  /** The most the board lets the player plan. */
  max: number;
  locked: string | null;
}

export function cells(d: District): Cell[] {
  const prop = planOf(proposePlan(d));
  const season = seasonOf(d);
  const out: Cell[] = [];
  for (const species of ['deer', 'boar'] as const) {
    for (const sex of ['f', 'm'] as const) {
      for (let age = 0; age < 4; age++) {
        const have = d[species][sex][age] ?? 0;
        const available = species === 'boar' && sex === 'f' && age === 2 ? Math.max(0, have - leadSows(d)) : have;
        const locked = closedPeriod(season, species, sex, age) ?? protectedClass(species, sex, age);
        const proposed = locked ? 0 : prop[species][sex][age] ?? 0;
        const label = `${species === 'deer' ? 'Deer' : 'Boar'}, ${age === 0 ? 'young' : `${AGE_LABEL[age]} ${sex === 'f' ? (species === 'deer' ? 'females' : 'sows') : 'males'}`}`;
        out.push({ species, sex, age, label, proposed, available, max: locked ? 0 : Math.min(available, proposed + Math.max(2, Math.ceil(proposed * 0.5))), locked });
      }
    }
  }
  // Young of the year are one class on the board (both sexes): fold the male cell into the female one.
  return out.filter((c) => !(c.age === 0 && c.sex === 'm')).map((c) => (c.age === 0 ? { ...c, ...youngCell(d, c, prop) } : c));
}

function youngCell(d: District, c: Cell, prop: Plan): Partial<Cell> {
  const available = (d[c.species].f[0] ?? 0) + (d[c.species].m[0] ?? 0);
  const proposed = c.locked ? 0 : (prop[c.species].f[0] ?? 0) + (prop[c.species].m[0] ?? 0);
  return { available, proposed, max: c.locked ? 0 : Math.min(available, proposed + Math.max(2, Math.ceil(proposed * 0.5))) };
}

/** A plan's number for a board cell (young: both sexes). */
export const cellValue = (p: Plan, c: Pick<Cell, 'species' | 'sex' | 'age'>): number => (c.age === 0 ? (p[c.species].f[0] ?? 0) + (p[c.species].m[0] ?? 0) : p[c.species][c.sex][c.age] ?? 0);

/** Sets a board cell (young are split evenly between the sexes). */
export function setCell(p: Plan, c: Pick<Cell, 'species' | 'sex' | 'age'>, v: number): Plan {
  const out: Plan = { deer: herdOf(p.deer), boar: herdOf(p.boar) };
  if (c.age === 0) {
    out[c.species].f[0] = Math.ceil(v / 2);
    out[c.species].m[0] = Math.floor(v / 2);
  } else out[c.species][c.sex][c.age] = v;
  return out;
}

/** Keeps a plan within the board's limits. Returns the clamped plan and what was changed. */
export function adjustPlan(d: District, p: Plan): { plan: Plan; clamped: string[] } {
  let plan: Plan = { deer: herdOf(p.deer), boar: herdOf(p.boar) };
  const clamped: string[] = [];
  for (const c of cells(d)) {
    const v = cellValue(plan, c);
    const ok = clampN(Math.round(v), 0, c.max);
    if (ok !== v) {
      clamped.push(`${c.label}: ${v} → ${ok}${c.locked ? ` (${c.locked})` : ''}`);
      plan = setCell(plan, c, ok);
    }
  }
  return { plan, clamped };
}

/** Rule breaks in a harvest, read against the board (used for scripted managers and the season's end). */
export function validateHarvest(d: District, h: Harvest): string[] {
  const out: string[] = [];
  const taken = planOf(h);
  for (const c of cells(d)) {
    const v = cellValue(taken, c);
    if (v <= 0) continue;
    if (c.locked) out.push(`${c.label}: ${c.locked}`);
    else if (v > c.max) out.push(`${c.label}: ${v} over the limit of ${c.max}`);
  }
  if ((h.leadSows ?? 0) > 0) out.push('Lead sows: protected');
  if ((h.wolves ?? 0) > 0) out.push('Wolves: protected');
  return out;
}

// ---- Forecast (part 3.2): what the plan does to the Health Index, over a few seeds ----

export interface Forecast {
  now: number;
  next: { mean: number; lo: number; hi: number };
  year: { mean: number; lo: number; hi: number };
  warnings: string[];
}

const scale = (p: Plan, k: number): Harvest => ({ deer: { f: p.deer.f.map((v) => Math.round(v * k)) as Herd['f'], m: p.deer.m.map((v) => Math.round(v * k)) as Herd['m'] }, boar: { f: p.boar.f.map((v) => Math.round(v * k)) as Herd['f'], m: p.boar.m.map((v) => Math.round(v * k)) as Herd['m'] } });

export function forecast(d: District, p: Plan, runs = 12): Forecast {
  const next: number[] = [];
  const year: number[] = [];
  let dens = 0;
  let densNext = 0;
  let structure = 0;
  let boar = 0;
  for (let i = 0; i < runs; i++) {
    let x: District = { ...d, rng: Rng.stream(d.seed * 7 + d.t * 131 + i, 'ecology').state };
    x = stepSeason(x, scale(p, OTHERS_FILL));
    next.push(health(x).index);
    densNext += total(x.deer) / deerK(x) / runs;
    for (let k = 0; k < 3; k++) x = stepSeason(x, scale(planOf(proposePlan(x)), OTHERS_FILL));
    const h = health(x);
    year.push(h.index);
    dens += total(x.deer) / deerK(x) / runs;
    structure += h.parts.structure / runs;
    boar += total(x.boar) / BOAR_K / runs;
  }
  const stat = (v: number[]) => ({ mean: Math.round(v.reduce((a, b) => a + b, 0) / v.length), lo: Math.min(...v), hi: Math.max(...v) });
  const warnings: string[] = [];
  if (dens < 0.5 || densNext < 0.55) warnings.push('Too heavy: the deer would fall well below the target band.');
  if (dens > 1.05) warnings.push('Too light: the deer would stay above what the habitat can carry.');
  if (structure < 0.6) warnings.push('This plan skews the herd: the balance of adult females and males would suffer.');
  if (boar > 0.35) warnings.push('The boar would keep spreading: take more young and yearlings.');
  const m = p.deer.m;
  const f = p.deer.f;
  if ((m[2] ?? 0) + (m[3] ?? 0) > (f[0] ?? 0) + (f[1] ?? 0) + (f[2] ?? 0) + (m[0] ?? 0) && planTotal(p) > 0) warnings.push('Mostly males: numbers are controlled through females and young.');
  return { now: health(d).index, next: stat(next), year: stat(year), warnings };
}

// ---- Reconciliation (ADR-04) ----

/** Remaining on the plan, by cell. */
export function remaining(s: SeasonState): Plan {
  const r = zeroPlan();
  for (const sp of ['deer', 'boar'] as const) for (const sex of ['f', 'm'] as const) for (let i = 0; i < 4; i++) r[sp][sex][i] = Math.max(0, (s.plan[sp][sex][i] ?? 0) - (s.taken[sp][sex][i] ?? 0));
  return r;
}

/** In the district now, less what the player has taken or relocated this season. */
export function standing(s: SeasonState): Plan {
  const r = zeroPlan();
  for (const sp of ['deer', 'boar'] as const) for (const sex of ['f', 'm'] as const) for (let i = 0; i < 4; i++) r[sp][sex][i] = Math.max(0, (s.district[sp][sex][i] ?? 0) - (s.taken[sp][sex][i] ?? 0) - (s.moved[sp][sex][i] ?? 0));
  return r;
}

/** What an outing draws from the counts: groups by species (none of a species that is gone) and wariness. */
export function scenePlan(s: SeasonState): { plan: SpawnPlan; wariness: number } {
  const st = standing(s);
  const nDeer = total(st.deer);
  const nBoar = total(st.boar);
  const deerGroups = nDeer > 0 ? clampN(Math.round(nDeer / 80), 1, 4) : 0;
  const boarGroups = nBoar > 0 ? clampN(Math.round(nBoar / 15), 1, 3) : 0;
  const solitary = nDeer + nBoar > 0 ? 2 : 0;
  return { plan: { deerGroups, boarGroups, solitary, inView: true }, wariness: 1 + 1.5 * s.pressure };
}

export interface Removed {
  species: Species;
  sex: Sex;
  age: Age;
  /** A lead sow (protected). */
  lead: boolean;
}

export interface Outcome {
  /** Animals that left the district this outing: recovered, and hit but lost (they count against the plan). */
  removed: Removed[];
  /** Rule breaks from the conduct report (protected class, unsafe shot, concealed shot…). */
  breaks: number;
  shots: number;
  alarms: number;
  /** Animals worked with the Wren dart rifle (part 3.5). */
  darted?: Array<Removed & { purpose: Purpose; result: DartResult; groupSize: number }>;
  /** Wolves shot (plan part 5.4), and how many of those the problem-animal permit covered. */
  wolvesTaken?: number;
  permitWolves?: number;
  /** Dead boar reported to the vet, and culled boar sampled (plan part 5.6). */
  reported?: number;
  sampled?: number;
  /** Animals taken with lead-core ammunition, whose remains scavengers reach (plan part 5.10). */
  leadShots?: number;
}

/** Books an outing against the season. Never removes more animals of a class than stand in the district. */
export function reconcile(s: SeasonState, o: Outcome): { state: SeasonState; mismatches: number } {
  const taken: Plan = { deer: herdOf(s.taken.deer), boar: herdOf(s.taken.boar) };
  let mismatches = 0;
  let lead = s.leadSowsTaken;
  for (const r of o.removed) {
    const i = AGES.indexOf(r.age);
    const have = s.district[r.species][r.sex][i] ?? 0;
    if ((taken[r.species][r.sex][i] ?? 0) >= have) {
      mismatches++;
      continue;
    }
    taken[r.species][r.sex][i] = (taken[r.species][r.sex][i] ?? 0) + 1;
    if (r.lead && r.species === 'boar' && r.sex === 'f') lead++;
  }
  // Darts: every animal reached costs its tool; relocated animals leave; treated and collared ones are booked.
  const moved: Plan = { deer: herdOf(s.moved.deer), boar: herdOf(s.moved.boar) };
  const tools: Tools = { collared: { ...s.tools.collared }, fertility: { ...s.tools.fertility }, relocated: s.tools.relocated };
  let funds = s.funds;
  for (const d of o.darted ?? []) {
    if (d.result === 'ran off') continue;
    funds = Math.max(0, funds - TOOL_COST[d.purpose]);
    const i = AGES.indexOf(d.age);
    if (d.result === 'relocated' && d.species === 'deer') {
      const have = (s.district.deer[d.sex][i] ?? 0) - (taken.deer[d.sex][i] ?? 0) - (moved.deer[d.sex][i] ?? 0);
      if (have <= 0) {
        mismatches++;
        continue;
      }
      moved.deer[d.sex][i] = (moved.deer[d.sex][i] ?? 0) + 1;
      tools.relocated++;
    } else if (d.result === 'treated') tools.fertility = { treated: tools.fertility.treated + 1, seasons: FERTILITY_SEASONS };
    else if (d.result === 'collared') tools.collared[d.species] += Math.max(1, d.groupSize);
  }
  const pressure = clampN(s.pressure + 0.06 * o.shots + 0.03 * o.alarms, 0, 1);
  const wolvesTaken = s.wolvesTaken + Math.max(0, o.wolvesTaken ?? 0);
  const permitWolves = s.permitWolves + Math.max(0, o.permitWolves ?? 0);
  const leadShots = s.leadShots + Math.max(0, o.leadShots ?? 0);
  const disease = { ...s.disease, reported: s.disease.reported + Math.max(0, o.reported ?? 0), sampled: s.disease.sampled + Math.max(0, o.sampled ?? 0) };
  return { state: { ...s, taken, leadSowsTaken: lead, breaks: s.breaks + Math.max(0, Math.round(o.breaks)), outings: s.outings + 1, pressure, moved, tools, funds, wolvesTaken, permitWolves, disease, leadShots }, mismatches };
}

export const canGoOut = (s: SeasonState): boolean => !s.district.suspended && s.outings < OUTINGS;

/** Takes above the plan, by cell (each counts as a rule break at the season's end). */
export function overPlan(s: SeasonState): number {
  let n = 0;
  for (const sp of ['deer', 'boar'] as const) for (const sex of ['f', 'm'] as const) for (let i = 0; i < 4; i++) if ((s.taken[sp][sex][i] ?? 0) > (s.plan[sp][sex][i] ?? 0)) n++;
  return n;
}

/** What other licensed hunters take at the season's end: their share of what is left on the plan. */
export function othersTake(s: SeasonState): Plan {
  const r = remaining(s);
  const st = standing(s);
  const o = zeroPlan();
  for (const sp of ['deer', 'boar'] as const) for (const sex of ['f', 'm'] as const) for (let i = 0; i < 4; i++) o[sp][sex][i] = Math.min(st[sp][sex][i] ?? 0, Math.round((r[sp][sex][i] ?? 0) * OTHERS_FILL));
  return o;
}

/**
 * Ends the season: applies the player's takes, the other hunters', relocations and fertility control through
 * the ecology, records it, proposes the next plan. `unrecorded` are losses nobody booked (poaching, Phase 4
 * cases): only collared groups reveal them.
 */
export function endSeason(s: SeasonState, extra: { unrecorded?: Plan } = {}): SeasonState {
  const breaks = s.breaks + overPlan(s);
  const before = s.district.violations;
  const others = s.district.suspended ? zeroPlan() : othersTake(s);
  const sum = (a: Herd, b: Herd): Herd => ({ f: a.f.map((v, i) => v + (b.f[i] ?? 0)) as Herd['f'], m: a.m.map((v, i) => v + (b.m[i] ?? 0)) as Herd['m'] });
  const harvest: Harvest = {
    deer: sum(sum(s.taken.deer, others.deer), s.moved.deer),
    boar: sum(sum(s.taken.boar, others.boar), s.moved.boar),
    leadSows: s.leadSowsTaken,
    breaks,
    fertility: s.tools.fertility.seasons > 0 ? s.tools.fertility.treated : 0,
    unrecorded: extra.unrecorded,
    wolves: s.wolvesTaken,
    permitWolves: s.permitWolves,
  };
  const st = standing(s);
  const missing = extra.unrecorded ? missingFromCollars(total(extra.unrecorded.deer), s.tools.collared.deer, total(st.deer)) + missingFromCollars(total(extra.unrecorded.boar), s.tools.collared.boar, total(st.boar)) : 0;
  const stepped = stepSeason(s.district, harvest);
  // The disease: samples come back, the alert and orders are set, the outbreak spreads or fades (part 5.6).
  const dz = diseaseSeason(s.disease, stepped, s.seed);
  const { diseaseAlert: _was, ...base } = applyDeaths(stepped, dz.deaths);
  const d: District = dz.state.alert ? { ...base, diseaseAlert: true } : base;
  const violations = Math.max(0, d.t % 4 === 1 ? d.violations : d.violations - before);
  const plan = d.suspended ? zeroPlan() : adjustPlan(d, planOf(proposePlan(d))).plan;
  // Funds: the season's grant, less fines; the census methods for next season are paid if there is money.
  // Predator tools cost every season they stay in place; a wolf taken breaks its pack for the season.
  // A movement ban stops game leaving the district: the season's grant is cut.
  const afterFines = s.funds + INCOME - FINE * violations - toolCost(s.predators.tools) - (dz.state.order === 'ban' ? 20 : 0);
  const predators = predatorSeason({ ...s.predators, permitUsed: s.predators.permitUsed || s.permitWolves > 0 }, d, s.wolvesTaken > 0);
  const methods = methodsCost(s.methods) <= afterFines ? s.methods : [];
  const funds = Math.max(0, afterFines - methodsCost(methods));
  const takenAll = planTotal(s.taken) + planTotal(others);
  // Collared animals: some die or lose collars each season.
  const tools: Tools = { ...s.tools, collared: { deer: Math.floor(s.tools.collared.deer * 0.9), boar: Math.floor(s.tools.collared.boar * 0.8) }, fertility: s.tools.fertility.seasons > 1 ? { treated: s.tools.fertility.treated, seasons: s.tools.fertility.seasons - 1 } : { treated: 0, seasons: 0 } };
  const census = takeCensus(d, activeMethods(methods, takenAll), tools.collared);
  return { seed: s.seed, district: d, plan, taken: zeroPlan(), leadSowsTaken: 0, breaks: 0, outings: 0, pressure: s.pressure * 0.5, history: [...s.history, record(d, takenAll, violations, planTotal(s.taken), census, funds, missing)].slice(-40), methods, census, funds: Math.max(0, funds), tools, moved: zeroPlan(), predators, wolvesTaken: 0, permitWolves: 0, disease: dz.state, raptors: raptorSeason(s.raptors, s.leadShots, planTotal(others)), leadShots: 0 };
}

/** Share of other hunters still on lead-core ammunition (gameplay value). */
export const OTHERS_LEAD = 0.35;

/** Raptors over a season: they recover toward a healthy number, less what lead in remains takes. */
export function raptorSeason(raptors: number, playerLead: number, othersTaken: number): number {
  const lead = playerLead + OTHERS_LEAD * othersTaken;
  return clampN(raptors + 0.08 * (1 - raptors) - 0.015 * lead, 0.05, 1);
}

// ---- Contracts from the plan (part 3.2 → field) ----

const CLASS_CELLS: Array<{ cls: ClassId; label: string; cells: Array<[Species, Sex, number]> }> = [
  { cls: 'deer-young', label: 'deer, young of the year', cells: [['deer', 'f', 0], ['deer', 'm', 0]] },
  { cls: 'deer-yearling', label: 'deer, yearling', cells: [['deer', 'f', 1], ['deer', 'm', 1]] },
  { cls: 'deer-f-adult', label: 'deer, adult female without young', cells: [['deer', 'f', 2], ['deer', 'f', 3]] },
  { cls: 'deer-m-poor', label: 'deer, old male', cells: [['deer', 'm', 3]] },
  { cls: 'boar-young', label: 'boar, young', cells: [['boar', 'f', 0], ['boar', 'm', 0]] },
  { cls: 'boar-yearling', label: 'boar, yearling', cells: [['boar', 'f', 1], ['boar', 'm', 1]] },
  { cls: 'boar-m-adult', label: 'boar, adult male', cells: [['boar', 'm', 2], ['boar', 'm', 3]] },
  { cls: 'boar-f-adult', label: 'boar, adult sow (never the lead sow or a sow with young)', cells: [['boar', 'f', 2], ['boar', 'f', 3]] },
];

const SEASON_NAME: Record<Season, string> = { spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter' };

/** The contract for an outing: the classes still open on the plan, at most three animals. */
export function seasonContract(s: SeasonState): Contract {
  const r = remaining(s);
  const orders: Order[] = [];
  for (const k of CLASS_CELLS) {
    const n = k.cells.reduce((t, [sp, sex, i]) => t + (r[sp][sex][i] ?? 0), 0);
    if (n > 0) orders.push({ cls: k.cls, label: `${k.label} (${n} left)`, count: n });
  }
  const left = orders.reduce((t, o) => t + o.count, 0);
  const d = s.district;
  const season = seasonOf(d);
  const name = `${SEASON_NAME[season]}, year ${yearOf(d)}`;
  return {
    id: `s${s.seed}-${d.t}-${s.outings}`,
    title: `Pine Ridge · ${name} · outing ${s.outings + 1} of ${OUTINGS}`,
    briefing: left > 0 ? `Your cull plan has ${left} animal${left === 1 ? '' : 's'} left this season. Take up to ${Math.min(3, left)} today, only from the classes on the plan.` : 'Nothing is left on the plan this season: go out to glass, read sign and learn the valley. Any animal taken is over the plan.',
    orders,
    rules: [
      season === 'spring' || season === 'summer' ? 'Deer season is closed while the young are small. Boar only.' : 'Deer and boar are open; adult females only without young at foot.',
      'Protected: prime males, the lead sow, any sow with striped young, any female with young at foot.',
      'Check every shot. Follow up every hit. A wounded animal that is lost still counts against the plan.',
    ],
    minutes: 12,
    hour: season === 'autumn' || season === 'winter' ? 7.4 : 5.9,
    seed: (s.seed * 31 + d.t * 7 + s.outings) % 1_000_003,
    allowed: Math.min(3, left),
  };
}

/** An outing with the Wren dart rifle: no animals are taken; the purpose decides what the darts do. */
export function toolContract(s: SeasonState, purpose: Purpose): Contract {
  const d = s.district;
  const name = `${SEASON_NAME[seasonOf(d)]}, year ${yearOf(d)}`;
  const brief: Record<Purpose, string> = {
    relocate: 'Dart deer for relocation to a district with room for them. The vet attends. Judge each animal’s weight and set the dose. Boar are invasive: never relocated.',
    fertility: 'Dart breeding females for fertility control. One dart treats one female for about a year: it matters only in a small group.',
    collar: 'Dart an animal to fit a collar: its group is tracked from now on, the census narrows, and any animal that goes missing will show.',
  };
  return {
    id: `t${s.seed}-${d.t}-${s.outings}`,
    title: `Pine Ridge · ${name} · Wren: ${PURPOSE_LABEL[purpose].toLowerCase()}`,
    briefing: `${brief[purpose]} Each animal worked costs ${TOOL_COST[purpose]} from the funds (you have ${s.funds}).`,
    orders: [],
    rules: ['The Wren is a dart rifle: 40 m at most, and never lethal.', 'Set the dose for the weight (V, or Dose in the tray): S young, M yearlings and adult females, L big males and adult boar.', 'Walk up to a sedated animal and work on it (E). Never chase one.'],
    minutes: 12,
    hour: seasonOf(d) === 'autumn' || seasonOf(d) === 'winter' ? 7.4 : 5.9,
    seed: (s.seed * 37 + d.t * 11 + s.outings) % 1_000_003,
    allowed: 0,
  };
}

export const canUseTool = (s: SeasonState, purpose: Purpose): boolean => canGoOut(s) && s.funds >= TOOL_COST[purpose];

/** The pressure in words, for the board. */
export const pressureWord = (p: number): string => (p < 0.15 ? 'calm' : p < 0.4 ? 'wary' : p < 0.7 ? 'very wary' : 'spooked: the valley needs rest');

// ---- Saves: a season state from untrusted JSON (import, QR) ----

const num = (v: unknown, lo: number, hi: number, dflt = 0): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : dflt);
const int = (v: unknown, lo: number, hi: number, dflt = 0): number => Math.round(num(v, lo, hi, dflt));
const rec = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const row = (v: unknown): [number, number, number, number] => {
  const a = Array.isArray(v) ? v : [];
  return [0, 1, 2, 3].map((i) => int(a[i], 0, 100000)) as [number, number, number, number];
};
const herd = (v: unknown): Herd => ({ f: row(rec(v).f), m: row(rec(v).m) });
const triple = (v: unknown): [number, number, number] => {
  const a = Array.isArray(v) ? v : [];
  return [int(a[0], 0, 100000), int(a[1], 0, 100000), int(a[2], 0, 100000)];
};

export function normalizeSeason(v: unknown): SeasonState | null {
  if (!v || typeof v !== 'object') return null;
  const s = rec(v);
  const d = rec(s.district);
  if (typeof d.seed !== 'number' || typeof d.t !== 'number') return null;
  const district: District = {
    seed: int(d.seed, 0, 2 ** 31),
    t: int(d.t, 0, 100000),
    deer: herd(d.deer),
    boar: herd(d.boar),
    wolves: int(d.wolves, 0, 50),
    habitat: num(d.habitat, 0.2, 1, 0.85),
    impact: num(d.impact, 0, 10, 0.9),
    sounderBreak: int(d.sounderBreak, 0, 20),
    violations: int(d.violations, 0, 100),
    suspended: d.suspended === true,
    suspendedUntil: int(d.suspendedUntil, 0, 100000),
    rng: int(d.rng, 0, 2 ** 32 - 1),
    ...(d.diseaseAlert === true ? { diseaseAlert: true } : {}),
  };
  const plan = { deer: herd(rec(s.plan).deer), boar: herd(rec(s.plan).boar) };
  const taken = { deer: herd(rec(s.taken).deer), boar: herd(rec(s.taken).boar) };
  const history = (Array.isArray(s.history) ? s.history : []).slice(-40).map((x) => {
    const h = rec(x);
    const ranks: Rank[] = ['Collapsing', 'Strained', 'Stable', 'Thriving'];
    return {
      t: int(h.t, 0, 100000),
      season: (SEASONS as readonly string[]).includes(h.season as string) ? (h.season as Season) : 'spring',
      year: int(h.year, 1, 10000, 1),
      health: int(h.health, 0, 100),
      rank: ranks.includes(h.rank as Rank) ? (h.rank as Rank) : 'Stable',
      cause: typeof h.cause === 'string' ? h.cause.slice(0, 120) : '',
      deer: int(h.deer, 0, 100000),
      boar: int(h.boar, 0, 100000),
      wolves: int(h.wolves, 0, 50),
      impact: num(h.impact, 0, 10),
      habitat: num(h.habitat, 0, 1),
      taken: int(h.taken, 0, 100000),
      yours: int(h.yours, 0, 100000),
      violations: int(h.violations, 0, 100),
      deerEst: triple(h.deerEst),
      boarEst: triple(h.boarEst),
      impactPlot: num(h.impactPlot, 0, 10, num(h.impact, 0, 10)),
      funds: int(h.funds, 0, 100000),
      missing: int(h.missing, 0, 100000),
    };
  });
  const methods = (Array.isArray(s.methods) ? s.methods : []).filter((m): m is Method => m === 'dung' || m === 'camera');
  const t = rec(s.tools);
  const tools: Tools = {
    collared: { deer: int(rec(t.collared).deer, 0, 10000), boar: int(rec(t.collared).boar, 0, 10000) },
    fertility: { treated: int(rec(t.fertility).treated, 0, 10000), seasons: int(rec(t.fertility).seasons, 0, 12) },
    relocated: int(t.relocated, 0, 100000),
  };
  // The census is recomputed from the district (it is seeded by district and season, so nothing is lost).
  const takenLast = history.at(-1)?.taken ?? 0;
  const census = takeCensus(district, activeMethods(methods, takenLast), tools.collared);
  return { seed: int(s.seed, 0, 2 ** 31), district, plan, taken, leadSowsTaken: int(s.leadSowsTaken, 0, 100), breaks: int(s.breaks, 0, 100), outings: int(s.outings, 0, OUTINGS), pressure: num(s.pressure, 0, 1), history, methods, census, funds: int(s.funds, 0, 100000, 100), tools, moved: { deer: herd(rec(s.moved).deer), boar: herd(rec(s.moved).boar) }, predators: normalizePredators(s.predators), wolvesTaken: int(s.wolvesTaken, 0, 50), permitWolves: int(s.permitWolves, 0, 50), disease: normalizeDisease(s.disease), raptors: typeof s.raptors === 'number' && Number.isFinite(s.raptors) ? clampN(s.raptors, 0.05, 1) : 0.8, leadShots: int(s.leadShots, 0, 99) };
}
