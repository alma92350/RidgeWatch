# ADR-04: Scene ↔ district reconciliation

Date: 2026-12-01 · Status: accepted · Plan: Phase 3, part 3.1 · PRD: RW-06, RW-35

## Context

The district lives as counts by species, sex and age class (`src/sim/ecology.ts`). An outing shows tens of detailed animals (`src/sim/animal.ts`). The two must never disagree about what the player removed.

## Decision

All of it lives in `src/sim/season.ts`, pure and deterministic:

- **Spawn:** `scenePlan(state)` turns what still stands in the district (counts less this season's takes) into a spawn plan: deer groups (1–4, about one per 80 deer), boar groups (1–3, about one per 15), two lone males. **A species that is gone draws no animals**, lone males included. Pressure becomes `wariness` (1 + 1.5 × pressure), which multiplies every animal's awareness gain in the scene.
- **Outcome:** at the end of an outing the contract hands over an `Outcome`. It lists every animal hit, whether recovered or lost: a lost wounded animal still counts against the plan. It also carries the conduct report's violations (as rule breaks) and the shots and alarms (as disturbance). It is built by `outcomeOf` in `src/game/contract.ts`. Leaving an outing early ends the day and books it as it stands.
- **Booking:** `reconcile(state, outcome)` adds each removal to `taken` by class, **never more than stands in the district** (extras are counted as mismatches and ignored). It counts lead sows, adds the rule breaks, adds one outing and raises the pressure (0.06 per shot, 0.03 per alarm, capped at 1).
- **The season's end:** `endSeason(state)` builds one harvest from the player's takes plus the other licensed hunters' share (85% of what is left on the plan, `othersTake`), with lead sows and rule breaks (field breaks plus classes taken over the plan). It applies the harvest through `stepSeason`, halves the pressure, records the season and proposes the next plan.

Births, deaths, predation and habitat happen only in `stepSeason`; the scene never changes the counts directly.

## Consequences

- Round trips are testable: `tests/season.test.ts` checks that nothing taken means nothing changed, that every removal lands on its class, that removals are clamped, that an absent species is never drawn, and that pressure rises and decays.
- The scene's animals are a sample: their individual sex and age come from the herd builder, not from the counts. A class with nothing left cannot be booked (clamped). Drawing individuals in exact proportion to the counts can come with the art pass.
