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
  settings: { assist: string; quality: string; rifle: string; optic: string; ammo: string; spotter: string; lang: string; captions: boolean; scopeToggle: boolean; gyro: boolean };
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
    settings: { assist: s.assist, quality: s.quality, rifle: s.rifle, optic: s.optic, ammo: s.ammo, spotter: s.spotter, lang: s.lang, captions: s.captions, scopeToggle: s.scopeToggle, gyro: s.gyro },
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
