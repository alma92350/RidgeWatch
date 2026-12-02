/**
 * The Quiet Bench's standing (plan part 4.2; PRD "How cases open", "Exposure and cover"): the Bench invites
 * only players whose conduct is high; a recent violation closes the door for a while; high Exposure pauses
 * it. The state persists in the save (`bench`). Pure.
 */
import { benchPaused, EXPOSURE_PAUSE } from './watchers';

export type CaseStatus = 'open' | 'closed' | 'failed';
export interface CaseRecord {
  status: CaseStatus;
  /** Best evidence score 0–100. */
  score: number;
  attempts: number;
}
export interface BenchState {
  exposure: number;
  cases: Record<string, CaseRecord>;
}

export const newBench = (): BenchState => ({ exposure: 0, cases: {} });

/** The contract results the standing reads: newest first. */
export interface Graded {
  score: number;
  violations: string[];
}

export function standing(recent: Graded[], b: BenchState): { invited: boolean; why: string } {
  if (benchPaused(b.exposure)) return { invited: false, why: `Your Exposure is ${b.exposure} (the Bench pauses at ${EXPOSURE_PAUSE}). Clean, quiet work brings it down.` };
  const last = recent.slice(0, 5);
  if (last.length < 2) return { invited: false, why: 'The Bench watches how you work: finish a few contracts with clean conduct first.' };
  if (last.slice(0, 3).some((c) => c.violations.length > 0)) return { invited: false, why: 'A recent violation closes the Bench’s door for a while: work cleanly for three contracts.' };
  const avg = last.reduce((t, c) => t + c.score, 0) / last.length;
  if (avg < 65) return { invited: false, why: `Your recent conduct averages ${Math.round(avg)}: the Bench invites from 65.` };
  return { invited: true, why: 'The Bench has noticed your work. “We do not punish. We make the truth impossible to ignore.”' };
}

const rec = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export function normalizeBench(v: unknown): BenchState {
  const b = rec(v);
  const e = typeof b.exposure === 'number' && Number.isFinite(b.exposure) ? Math.min(100, Math.max(0, Math.round(b.exposure))) : 0;
  const cases: Record<string, CaseRecord> = {};
  for (const [id, c] of Object.entries(rec(b.cases))) {
    if (!/^[a-z0-9-]{1,30}$/.test(id)) continue;
    const r = rec(c);
    const status = r.status === 'closed' || r.status === 'failed' ? r.status : 'open';
    cases[id] = { status, score: typeof r.score === 'number' ? Math.min(100, Math.max(0, Math.round(r.score))) : 0, attempts: typeof r.attempts === 'number' ? Math.min(99, Math.max(0, Math.round(r.attempts))) : 0 };
  }
  return { exposure: e, cases };
}
