# Ridgewatch: notes for agents

- Start with `docs/HANDOFF.md`: current state, next tasks, known issues. Update it at the end of each session.
- Design source of truth: `docs/PRD.md`. Requirement IDs (RW-xx) are referenced in commits and issues.
- Browser only, no backend. Never add a server, account system or analytics endpoint.
- **A browser game like Sixth Sky, installable through Chrome** (owner, 2026-11-29): static files on GitHub Pages; on PC (the lead platform) players install it with Chrome's or Edge's "Install app" and it runs offline in its own window, updating from `version.json`. No downloadable desktop packages, installers or store builds. Never break the install, offline or update path.
- Plan and phases: `docs/DEVELOPMENT-PLAN.md`. Work in the order of its parts; a phase ends only when its gate passes.
- Stack mirrors Sixth Sky (https://github.com/alma92350/SixthSky): Vite + TypeScript (strict) + three.js, Vitest in `tests/`, deploy via `.github/workflows/deploy.yml` to `gh-pages`. Copy its patterns (saves, storage, codec, net, governor, xr) before inventing new ones; IronVanguard has the scope and VR rifle references.
- Simulation code (`src/sim/`, `src/body/`) stays pure and deterministic: no DOM, no `Math.random` (use a seeded RNG), so it runs in a Worker, in tests, in headless ecology runs and on the co-op host.
- Saves: any shape change bumps `SAVE_VERSION` in `src/core/save.ts`, adds a migration and a test. Old saves must always load.
- Storage access is always guarded (`src/core/storage.ts`).
- Before pushing: `npm test` and `npm run build` must pass (once the build exists).
- Every pull request that reaches `main` bumps the minor version and adds an entry at the top of `CHANGELOG.md`, as in Sixth Sky.
- **Content rules (PRD "Fictionalization and content rules"):** humans are never targetable (the scope refuses the shot); no gore; no trophies or kill counts; no real weapon, manufacturer, agency or place names. Invented names live in `src/content/`. Gear numbers are gameplay values, never real ballistics advice.
