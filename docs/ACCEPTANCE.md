# Release checklist (Gate 7)

The PRD's acceptance tests and Gate 7, each with what checks it. "CI" means it runs on every pull request; "weekly" means `.github/workflows/balance-weekly.yml`. Rows marked **People** or **Devices** cannot be automated. The owner ticks them before the 1.0.0 version is cut.

Last reviewed: 2026-12-04 (0.45.0).

## Gate 7

| Condition | Checked by | Status |
| --- | --- | --- |
| No blocker bugs | Bug issues with the "blocker" box ticked (`.github/ISSUE_TEMPLATE/bug.yml`) | **People:** none open at release |
| The save survives every migration path | `tests/migrations.test.ts`: a save written by every version's own code (v1–v19, `tests/fixtures/saves`) loads, keeps the player's play and runs on (CI) | ✓ automated |
| … in every supported browser | `e2e/pwa.mjs` loads every fixture in Chromium (CI) | Chromium ✓; **Devices:** Firefox, Safari (macOS and iPhone), Edge |
| … and in the installed app | — | **Devices:** install 0.x, play, update to the release, check the save |
| Every acceptance test in the PRD passes | The table below | See below |

## PRD acceptance tests

| Test | Checked by | Status |
| --- | --- | --- |
| Planned management (1,000 seeds, 200 seasons) | `npm run ecology -- --check`: 100 seeds (CI), 1,000 (weekly) | ✓ automated |
| Wrong plan | Same | ✓ automated |
| No management | Same | ✓ automated |
| Overkill: collapse in 8 seasons, licence suspended | Same (collapse); `tests/season.test.ts`, `tests/ecology.test.ts` (suspension) | ✓ automated |
| Lead sow (≥ 80%) | Same (85–89%) | ✓ automated |
| Predator cascade | `tests/predators.test.ts`: without wolves, more browse damage under the same culls | ✓ automated. The PRD's wording ("grazers above K within 6 seasons in ≥ 90% of seeds") is checked as damage and habitat wear, not as a count above K. **Owner:** confirm this reading |
| Census band holds the true count ≥ 90%; collars reveal hidden losses | `tests/census.test.ts`, `tests/cases.test.ts` | ✓ automated |
| Ballistics within 1%; bit-identical replay | `tests/ballistics.test.ts` | ✓ automated |
| Trigger and follow-through | `tests/trigger.test.ts` | ✓ automated |
| Wind visuals within 10° | `tests/wind.test.ts` (the texture the grass shader reads; flags) | ✓ automated |
| Awareness (downwind ≥ 80%, upwind detected ≥ 90%) | `tests/animal.test.ts` | ✓ automated |
| Safety lock, 10,000 scenes | `tests/safety.test.ts`, `tests/evidence.test.ts` | ✓ automated |
| Cases: each can be completed, and fails when a rule is broken | `tests/cases.test.ts`: all 12 cases completed by a script, and each fails when a rule is broken (seen twice, or the suspects get away) | ✓ automated |
| Readability on a phone-high device | `?test` quiz mode in the game | **People:** playtest on a phone-high device |
| Install through Chrome on Windows, macOS, Linux; plays a contract offline; save kept across an update | `e2e/pwa.mjs` (installability, the whole game cached, a hunt offline), `e2e/smoke.mjs` (update banner) in CI | Chromium ✓; **Devices:** install on each OS, then play offline and update |
| Save safety | `tests/save.test.ts`, `tests/migrations.test.ts` | ✓ automated |

## Also before 1.0

| Item | Where | Status |
| --- | --- | --- |
| Shot balance targets | `npm run balance` (CI, and weekly with more bodies) | ✓ automated |
| Load budgets | `npm run budget` (CI) | ✓ automated |
| Performance budgets per tier | `e2e/perf-probe.mjs` (CI) | ✓ automated; **Devices:** 60 fps on a PC and a phone-high device, 72 fps on Quest 2 |
| Accessibility | `e2e/a11y.mjs`: axe, keyboard, comfort (CI) | ✓ automated; **People:** a screen-reader pass on the menu |
| Quest | `e2e/vr.mjs` (emulated Quest 3, CI) | **Devices:** a real Quest 2 and 3 |
| Co-op | `tests/coop.test.ts`; `e2e/coop.mjs` (local) | **People:** a co-op playtest across two networks |
| Beta feedback read | Playtest issues, `npm run beta-stats` | **People** |
| Content rules (no real names, no gore, people never targetable) | `tests/content.test.ts`, `tests/safety.test.ts` | ✓ automated |
| Trailer | `node e2e/trailer.mjs` records the clips | **People:** edit them |

## Cutting 1.0.0

When every row is ticked:

1. On a branch, run `npm version major --no-git-tag-version`, which gives 1.0.0.
2. Add a `1.0.0` CHANGELOG entry.
3. Remove the Beta badge in `index.html`.
4. Open a pull request.

CI accepts the major bump, because the version must only be higher than `main`'s.
