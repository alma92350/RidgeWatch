/**
 * The census as an estimate (plan part 3.3; PRD "The census is an estimate"; RW-33).
 * Each method gives a noisy count with its own spread (a log-normal error). The board combines the methods
 * in use, weighting each by how precise it is, and shows a 95% band: better methods narrow it. Collared
 * groups (part 3.5) narrow it further. Browse-impact plots measure the impact directly, with a small error,
 * and lead the Health Index: they move before the counts do. Pure and seeded ('census' stream).
 */
import { total, type District } from './ecology';
import { Rng } from './rng';

export type Method = 'transect' | 'dung' | 'camera' | 'returns';

export interface MethodInfo {
  label: string;
  /** Cost per season (always-on methods cost nothing). */
  cost: number;
  /** Spread of the log error, per species. */
  sd: { deer: number; boar: number };
  note: string;
}

export const METHODS: Record<Method, MethodInfo> = {
  transect: { label: 'Dawn and night transects', cost: 0, sd: { deer: 0.3, boar: 0.45 }, note: 'Always run. Boar hide in cover, so their count is rough.' },
  returns: { label: "Last season's cull returns", cost: 0, sd: { deer: 0.35, boar: 0.35 }, note: 'Free when animals were taken last season.' },
  dung: { label: 'Dung counts', cost: 10, sd: { deer: 0.2, boar: 0.32 }, note: 'Slow and steady: good for deer.' },
  camera: { label: 'Camera traps', cost: 20, sd: { deer: 0.26, boar: 0.2 }, note: 'Night cameras: the best count of boar.' },
};

/** 95% band. */
export const Z = 1.96;

export interface Estimate {
  mid: number;
  lo: number;
  hi: number;
  /** Methods that went into it. */
  methods: Method[];
}

export interface Census {
  t: number;
  deer: Estimate;
  boar: Estimate;
  /** Browse and rooting impact from the plots (1 = at the habitat's limit). */
  impact: number;
  impactBand: [number, number];
  wolves: number;
}

const gauss = (r: Rng): number => {
  const u = Math.max(1e-12, r.next());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r.next());
};

/**
 * Combines methods for one species. `collared` is the share of the population in collared groups
 * (0–1): those animals are known, which shrinks the spread of the rest.
 */
export function estimate(truth: number, methods: Method[], species: 'deer' | 'boar', r: Rng, collared = 0): Estimate {
  let wSum = 0;
  let lSum = 0;
  for (const m of methods) {
    const sd = METHODS[m].sd[species] * Math.sqrt(Math.max(0.05, 1 - collared));
    const w = 1 / (sd * sd);
    const obs = Math.log(Math.max(1, truth)) + gauss(r) * sd;
    wSum += w;
    lSum += w * obs;
  }
  if (wSum === 0) return { mid: 0, lo: 0, hi: 0, methods };
  const mean = lSum / wSum;
  const sd = 1 / Math.sqrt(wSum);
  return { mid: Math.round(Math.exp(mean)), lo: Math.floor(Math.exp(mean - Z * sd)), hi: Math.ceil(Math.exp(mean + Z * sd)), methods };
}

/** The methods that run this season: transects always, returns when animals were taken, plus those paid for. */
export function activeMethods(chosen: Method[], takenLastSeason: number): Method[] {
  const out: Method[] = ['transect'];
  if (takenLastSeason > 10) out.push('returns');
  for (const m of chosen) if ((m === 'dung' || m === 'camera') && !out.includes(m)) out.push(m);
  return out;
}

export const methodsCost = (chosen: Method[]): number => chosen.reduce((t, m) => t + (m === 'dung' || m === 'camera' ? METHODS[m].cost : 0), 0);

export function takeCensus(d: District, methods: Method[], collared: { deer: number; boar: number } = { deer: 0, boar: 0 }): Census {
  const r = Rng.stream(d.seed * 977 + d.t * 13, 'census');
  const nD = total(d.deer);
  const nB = total(d.boar);
  const deer = estimate(nD, methods, 'deer', r, nD > 0 ? Math.min(0.9, collared.deer / nD) : 0);
  const boar = nB === 0 ? { mid: 0, lo: 0, hi: methods.includes('camera') ? 0 : 3, methods } : estimate(nB, methods, 'boar', r, Math.min(0.9, collared.boar / nB));
  const plot = d.impact * Math.exp(gauss(r) * 0.06);
  return { t: d.t, deer, boar, impact: Math.round(plot * 100) / 100, impactBand: [Math.round(plot * Math.exp(-Z * 0.06) * 100) / 100, Math.round(plot * Math.exp(Z * 0.06) * 100) / 100], wolves: d.wolves };
}
