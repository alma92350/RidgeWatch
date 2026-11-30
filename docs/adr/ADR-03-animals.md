# ADR-03: Animal data and rendering

Date: 2026-11-30 · Status: accepted · Plan: Phase 2, parts 2.2–2.3 · PRD: RW-05, RW-49

## Decision

- **Data:** plain arrays of small records (`Herd.animals`, `Herd.groups` in `src/sim/animal.ts`), stepped by one pure function at 10 Hz. No entity-component framework: a contract has tens of detailed animals, the district thousands only as counts (`src/sim/ecology.ts`).
- **Rendering:** one instanced mesh per class (species × sex × age, old females sharing the adult female's shape, young one shape), so at most 12 draw calls for any herd. Poses (walk bob, flee bound, bedded, grazing dip) come from each instance's transform.
- **Lens only:** with the render-to-texture scope, animals are drawn in the lens pass and not in the dimmed world behind it.

## Deferred

Skinned close-range models with a few clips, vertex-animation textures for the middle distance and impostor cards far away (PRD) replace the greybox shapes in the art pass; the instancing per class stays.
