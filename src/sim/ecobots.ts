/**
 * Scripted managers for the headless ecology tests (PRD "Balance and acceptance tests"). Each one decides a
 * season's harvest from the district state; `runBot` steps a district with it.
 */
import { newDistrict, proposePlan, seasonOf, stepSeason, total, type District, type Harvest, type Herd } from './ecology';
import { Rng } from './rng';

export type Bot = (d: District, rng: Rng) => Harvest;

/** Follows the proposed plan, carrying out 80–100% of it (a real player does not fill every tag). */
export const plannedBot: Bot = (d, rng) => {
  const p = proposePlan(d);
  const scale = (h: Partial<Herd> | undefined): Partial<Herd> => {
    const s = rng.range(0.8, 1);
    return { f: (h?.f ?? [0, 0, 0, 0]).map((v) => Math.round(v * s)) as Herd['f'], m: (h?.m ?? [0, 0, 0, 0]).map((v) => Math.round(v * s)) as Herd['m'] };
  };
  return { deer: scale(p.deer), boar: scale(p.boar) };
};

/** Takes the same number of deer as the plan, but only adult males ("trophy thinking"); boar as planned. */
export const wrongPlanBot: Bot = (d, rng) => {
  const p = plannedBot(d, rng);
  const n = total({ f: (p.deer?.f ?? [0, 0, 0, 0]) as Herd['f'], m: (p.deer?.m ?? [0, 0, 0, 0]) as Herd['m'] });
  return { deer: { f: [0, 0, 0, 0], m: [0, 0, n, 0] }, boar: p.boar };
};

/** No management at all. */
export const noneBot: Bot = () => ({});

/** Shoots every animal it sees: a third of every class every season, wolves and lead sows included. */
export const overkillBot: Bot = (d) => {
  const third = (h: Herd): Herd => ({ f: h.f.map((v) => Math.round(v / 3)) as Herd['f'], m: h.m.map((v) => Math.round(v / 3)) as Herd['m'] });
  return { deer: third(d.deer), boar: third(d.boar), leadSows: Math.round((d.boar.f[2] + d.boar.f[3]) / 12), wolves: Math.ceil(d.wolves / 3) };
};

/** Planned boar culling, but taking lead sows first (for the lead-sow comparison). */
export const leadSowBot: Bot = (d, rng) => {
  const p = plannedBot(d, rng);
  const bf = [...((p.boar?.f ?? [0, 0, 0, 0]) as number[])];
  const bm = [...((p.boar?.m ?? [0, 0, 0, 0]) as number[])];
  // Same number of boar as the plan, but lead sows taken in place of young (an easy, big target).
  const lead = Math.min(Math.round((d.boar.f[2] + d.boar.f[3]) / 4), 6, (bf[0] ?? 0) + (bm[0] ?? 0));
  let swap = lead;
  for (const row of [bf, bm]) {
    const n = Math.min(swap, row[0] ?? 0);
    row[0] = (row[0] ?? 0) - n;
    swap -= n;
  }
  bf[2] = (bf[2] ?? 0) + lead;
  return { ...p, boar: { f: bf as Herd['f'], m: bm as Herd['m'] }, leadSows: lead };
};

/** Steps a district with a bot. A suspended licence stops the bot for a year, unless `ignoreSuspension` (to measure what unchecked behaviour does). */
export function runBot(seed: number, bot: Bot, seasons: number, start?: District, onSeason?: (d: District, season: string) => void, ignoreSuspension = false): District {
  let d = start ?? newDistrict(seed);
  const rng = Rng.stream(seed, 'census');
  for (let i = 0; i < seasons; i++) {
    const h = d.suspended && !ignoreSuspension ? {} : bot(d, rng);
    d = stepSeason(d, h);
    onSeason?.(d, seasonOf(d));
  }
  return d;
}
