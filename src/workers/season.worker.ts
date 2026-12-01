/** The season Worker (ADR-05): runs season jobs off the main thread. */
import { runJob, type Job } from '../sim/seasonjob';

const ctx = self as unknown as { onmessage: ((e: MessageEvent<{ id: number; job: Job }>) => void) | null; postMessage(m: unknown): void };
ctx.onmessage = (e) => ctx.postMessage({ id: e.data.id, result: runJob(e.data.job) });
