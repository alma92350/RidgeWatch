/**
 * Beta stats (plan part 7.1, 7.2): a small file the player may download and attach to a playtest issue, for
 * the balance pass. Nothing is ever sent by the game. It holds how the game went (grades, seasons, Daily
 * Contracts, cases) and the settings that shape it, never the player's name, the save's dates or anything
 * that identifies them. Pure.
 */
import type { SaveData } from './save';

export const STATS_TAG = 'ridgewatch-beta-stats';

export interface BetaStats {
  tag: typeof STATS_TAG;
  version: string;
  saveVersion: number;
  platform: 'pc' | 'phone' | 'vr';
  settings: { assist: string; quality: string; rifle: string; optic: string; ammo: string; spotter: string; instructor: boolean; lang: string; captions: boolean; scopeToggle: boolean; gyro: boolean; volume: number; steadyView: boolean; comfort: { sway: number; hold: number; vignette: boolean; contrast: boolean; touch: string } };
  sessions: number;
  academy: number;
  contracts: { n: number; grades: Record<string, number>; meanScore: number; filled: number; violations: Record<string, number> };
  daily: { days: number; meanScore: number; meanTries: number };
  season: { seasons: number; outings: number; health: number[]; ranks: string[]; causes: string[]; pressure: number | null; suspended: boolean } | null;
  bench: { exposure: number; cases: Record<string, { status: string; score: number; attempts: number }> };
  journal: { photos: number; classes: number; best: number };
  dataBook: number;
}

const mean = (xs: number[]): number => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : 0);

export function betaStats(save: SaveData, version: string, platform: BetaStats['platform']): BetaStats {
  const s = save.settings;
  const grades: Record<string, number> = {};
  const violations: Record<string, number> = {};
  for (const c of save.contracts) {
    grades[c.grade] = (grades[c.grade] ?? 0) + 1;
    for (const v of c.violations) violations[v] = (violations[v] ?? 0) + 1;
  }
  const season = save.season;
  return {
    tag: STATS_TAG,
    version,
    saveVersion: save.version,
    platform,
    settings: { assist: s.assist, quality: s.quality, rifle: s.rifle, optic: s.optic, ammo: s.ammo, spotter: s.spotter, instructor: s.instructor, lang: s.lang, captions: s.captions, scopeToggle: s.scopeToggle, gyro: s.gyro, volume: s.volume, steadyView: s.reducedMotion, comfort: { ...s.comfort } },
    sessions: save.stats.sessions,
    academy: save.academy.length,
    contracts: { n: save.contracts.length, grades, meanScore: mean(save.contracts.map((c) => c.score)), filled: save.contracts.reduce((t, c) => t + c.filled, 0), violations },
    daily: { days: save.daily.length, meanScore: mean(save.daily.map((d) => d.score)), meanTries: mean(save.daily.map((d) => d.attempts)) },
    season: season
      ? {
          seasons: season.history.length,
          outings: season.outings,
          health: season.history.map((h) => Math.round(h.health)),
          ranks: season.history.map((h) => h.rank),
          causes: season.history.map((h) => h.cause.slice(0, 80)),
          pressure: Math.round(season.pressure * 100) / 100,
          suspended: !!season.district.suspended,
        }
      : null,
    bench: { exposure: Math.round(save.bench.exposure), cases: Object.fromEntries(Object.entries(save.bench.cases).map(([k, c]) => [k, { status: c.status, score: c.score, attempts: c.attempts }])) },
    journal: { photos: save.journal.photos, classes: save.journal.classes.length, best: save.journal.best },
    dataBook: Object.values(save.dataBook).reduce((t, b) => t + Object.keys(b.rows).length, 0),
  };
}

/** A link to a new playtest issue, with the version and platform filled in (GitHub issue forms read them). */
export function feedbackUrl(repo: string, version: string, platform: BetaStats['platform'], tier: string): string {
  const q = new URLSearchParams({ template: 'playtest.yml', title: `Playtest: v${version}`, version, platform, tier });
  return `https://github.com/${repo}/issues/new?${q.toString()}`;
}

/** What the balance pass reads from many stats files (tools/beta-stats.ts). Pure. */
export interface BetaAggregate {
  files: number;
  versions: Record<string, number>;
  platforms: Record<string, number>;
  tiers: Record<string, { contracts: number; meanScore: number; grades: Record<string, number> }>;
  /** Violations, most common first. */
  violations: Array<[string, number]>;
  seasons: number;
  meanHealth: number;
  suspended: number;
  dailyDays: number;
  dailyMeanScore: number;
  dailyMeanTries: number;
}

export function aggregate(all: readonly BetaStats[]): BetaAggregate {
  const bump = (o: Record<string, number>, k: string, n = 1) => (o[k] = (o[k] ?? 0) + n);
  const versions: Record<string, number> = {};
  const platforms: Record<string, number> = {};
  const tiers: BetaAggregate['tiers'] = {};
  const scoreSum: Record<string, number> = {};
  const violations: Record<string, number> = {};
  const health: number[] = [];
  let seasons = 0;
  let suspended = 0;
  let dailyDays = 0;
  let dailyScore = 0;
  let dailyTries = 0;
  for (const s of all) {
    bump(versions, s.version);
    bump(platforms, s.platform);
    const t = (tiers[s.settings.assist] ??= { contracts: 0, meanScore: 0, grades: {} });
    t.contracts += s.contracts.n;
    bump(scoreSum, s.settings.assist, s.contracts.meanScore * s.contracts.n);
    for (const [g, n] of Object.entries(s.contracts.grades)) bump(t.grades, g, n);
    for (const [v, n] of Object.entries(s.contracts.violations)) bump(violations, v, n);
    if (s.season) {
      seasons += s.season.seasons;
      health.push(...s.season.health);
      if (s.season.suspended) suspended++;
    }
    dailyDays += s.daily.days;
    dailyScore += s.daily.meanScore * s.daily.days;
    dailyTries += s.daily.meanTries * s.daily.days;
  }
  for (const [k, t] of Object.entries(tiers)) t.meanScore = t.contracts ? Math.round(((scoreSum[k] ?? 0) / t.contracts) * 10) / 10 : 0;
  return {
    files: all.length,
    versions,
    platforms,
    tiers,
    violations: Object.entries(violations).sort((a, b) => b[1] - a[1]),
    seasons,
    meanHealth: mean(health),
    suspended,
    dailyDays,
    dailyMeanScore: dailyDays ? Math.round((dailyScore / dailyDays) * 10) / 10 : 0,
    dailyMeanTries: dailyDays ? Math.round((dailyTries / dailyDays) * 10) / 10 : 0,
  };
}
