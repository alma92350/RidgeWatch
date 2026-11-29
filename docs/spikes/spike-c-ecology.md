# Spike C: headless ecology (0.3.0)

Date: 2026-11-29 · Plan: Phase 0, part 0.4 · PRD: RW-06, RW-07, RW-32, "Balance and acceptance tests"

Code: `src/sim/ecology.ts` (model), `src/sim/ecobots.ts` (scripted managers), `tests/ecology.test.ts` (120 seeds), `tools/ecology-report.ts` (`npm run ecology`, 1,000 seeds; `-- --chart` redraws the chart below).

## What the model holds

One district, stepped a season (a quarter) at a time: deer and invasive boar counted by sex and age class (young, yearling, adult, old), wolves, habitat quality, browse and rooting impact, licence violations and suspension, and the District Health Index with its cause line. Seeded and pure.

- Deer breed through adult females, with body condition falling as density rises; deaths rise in winter and when crowded; wolves take mostly young and old animals.
- Boar breed twice a year; taking a lead sow breaks the sounder for six seasons (more breeding, damage spread wider).
- Impact above what the habitat carries wears the habitat down, which lowers what it carries next season; wolves ease impact (landscape of fear). Wolves need prey, a lone wolf does not breed, and dispersing wolves arrive now and then.
- The Conservancy's plan culls deer in autumn and winter, mostly adult females and young, prime males protected, toward 72% of capacity; boar all year, young first, lead sows never.
- Three violations in a year (wolves, lead sows, adult females with dependent young) suspend the licence for a year.

## Results on 1,000 seeds

| Acceptance test | Result | Target |
| --- | --- | --- |
| Planned management: Stable or Thriving after year 2, over 200 seasons | 100% (worst index 64) | all seeds |
| Adult males only: year-2 impact above threshold | 98.9% | ≥ 90% |
| Adult males only: worse than the plan in year 2 | 100% | ≥ 95% |
| No management: Strained or Collapsing within 12 seasons | 100% | all seeds |
| Overkill: Collapsing within 8 seasons (unchecked); licence suspended | 100%; 100% | all seeds |
| Lead sows taken: more damage and breeding than protecting them | 89.3% | ≥ 80% |

The whole suite runs in about 1.3 s, so it can run on every build.

![One valley over 50 seasons under four managers](ecology-50-seasons.svg)

## What tuning taught (for the design)

- **The cull has to matter.** With strong wolf predation, wolves did all the population control and it made no difference which deer were culled, so the "wrong plan" lesson disappeared. Predation was lowered so deer overshoot their capacity without a cull.
- **Capacity follows habitat,** so density alone hides a valley wearing out: the Health Index weighs habitat and damage, and a gutted population caps the rank.
- **A one-off overstocked start** needs a plan strong enough to recover within two years; the boar order scales with boar numbers.
- **Fair comparisons:** the lead-sow manager takes lead sows *instead of* young, for the same total, or the test measures the bigger cull instead of the broken sounder.
- The PRD's wrong-plan test was reworded to year 2 against the plan: in the first spring, births push impact over the threshold under every manager.

## Not in v0

Fox, bear, hare and waterfowl; disease; census estimates (counts are exact here); pressure memory; relocation and fertility tools; several districts. All numbers are gameplay values.
