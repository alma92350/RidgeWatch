# ADR-05: Season work in a Worker

Date: 2026-12-01 · Status: accepted · Plan: Phase 3, part 3.1

## Decision

- One pure entry point, `runJob(job)` in `src/sim/seasonjob.ts`. It runs two jobs: `forecast` (twelve seeded runs of a plan over a year) and `end` (ending the season). Node, tests and the Worker all call it.
- `src/workers/season.worker.ts` wraps it. Vite builds it as its own hashed file, which the service worker caches like any other asset once it has been used.
- `src/game/seasonclient.ts` posts jobs to the Worker and resolves promises. If the Worker cannot start, fails, or does not answer within 4 s, the job runs on the main thread. Both paths call the same function, so the result is identical; only responsiveness differs. This keeps the game working offline before the Worker file was ever cached, and in browsers without module Workers.

## Consequences

- The board stays responsive while forecasts run; ending a season never blocks the menu.
- A test checks that `runJob` matches the direct functions after a structured clone, which is what a Worker message does.
