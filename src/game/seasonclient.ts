import { runJob, type Job, type JobResult } from '../sim/seasonjob';

/**
 * Runs season jobs in the Worker (ADR-05). If Workers are missing, fail to start (an old browser, or offline
 * before the Worker file was ever cached) or do not answer in time, the job runs here instead: slower to
 * the eye, never wrong, because both paths call the same pure `runJob`.
 */
let worker: Worker | null | undefined;
let nextId = 1;
const waiting = new Map<number, { job: Job; done: (r: JobResult) => void; timer: number }>();

function fallBack(): void {
  worker?.terminate();
  worker = null;
  for (const [id, w] of waiting) {
    clearTimeout(w.timer);
    waiting.delete(id);
    w.done(runJob(w.job));
  }
}

function start(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL('../workers/season.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; result: JobResult }>) => {
      const w = waiting.get(e.data.id);
      if (!w) return;
      clearTimeout(w.timer);
      waiting.delete(e.data.id);
      w.done(e.data.result);
    };
    worker.onerror = () => fallBack();
  } catch {
    worker = null;
  }
  return worker;
}

export function runSeasonJob(job: Job): Promise<JobResult> {
  const w = start();
  if (!w) return Promise.resolve(runJob(job));
  return new Promise((done) => {
    const id = nextId++;
    const timer = window.setTimeout(() => {
      if (waiting.delete(id)) done(runJob(job));
    }, 4000);
    waiting.set(id, { job, done, timer });
    w.postMessage({ id, job });
  });
}
