/**
 * Season jobs (ADR-05): the work done between outings (ending a season, forecasting a plan) behind one pure
 * function, so the same code runs in the Worker (the menu never stalls), in Node and in tests.
 */
import type { District } from './ecology';
import { endSeason, forecast, type Forecast, type Plan, type SeasonState } from './season';

export type Job = { kind: 'forecast'; district: District; plan: Plan } | { kind: 'end'; state: SeasonState };
export type JobResult = { kind: 'forecast'; forecast: Forecast } | { kind: 'end'; state: SeasonState };

export function runJob(job: Job): JobResult {
  if (job.kind === 'forecast') return { kind: 'forecast', forecast: forecast(job.district, job.plan) };
  return { kind: 'end', state: endSeason(job.state) };
}
