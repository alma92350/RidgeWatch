# Handoff: Ridgewatch development

Last updated: 2026-11-29. Version 0.1.0: Phase 0, part 0.1 (foundations) done. Design: PRD v0.2, development plan v1, expert review.
Read this first, then `CLAUDE.md` (rules), `docs/PRD.md` (design, requirement IDs RW-xx) and `docs/DEVELOPMENT-PLAN.md` (architecture, phases, gates).

## 1. Where the project stands

- PRD v0.2 (`docs/PRD.md`) after a three-expert review (graphics, field hunting, marksmanship), recorded in `docs/reviews/2026-11-29-expert-review.md`.
- Development plan (`docs/DEVELOPMENT-PLAN.md`): layered architecture, time scales, determinism contract, save shape, the deploy and Chrome install pipeline, 8 phases with PR-sized parts and gates.
- Decided: own repository; **a browser game like Sixth Sky, installable through Chrome** (PC is the lead platform; no desktop packages).
- Open owner decisions are listed at the end of the PRD: humans as targets, name, PC default assist tier, Phase 2 species, VR timing, monetization, co-op voice, animal depiction.

## 2. Code map (0.1.0)

| Path | What it does |
| --- | --- |
| `src/main.ts`, `index.html`, `src/style.css` | Menu: version, install button or hint (Chrome/Edge on PC, Add to Home Screen on iOS), export/import, export reminder, save-problem and storage notes; registers the service worker and the update watcher (production only) |
| `src/core/save.ts` | `SaveData` v1 (`profile`, `settings.assist` guided/standard/purist, `quality`, `reducedMotion`, `sound`, `stats.sessions`, `lastExportAt`), empty migrations table, `normalize`, `SaveStore` (never overwrites a newer save, backs up a corrupt one), export reminder. **Any shape change: bump `SAVE_VERSION`, add a migration and a test** |
| `src/core/storage.ts`, `version.ts`, `codec.ts`, `savecode.ts` | Copied from Sixth Sky (guarded storage, `version.json` check, deflate + base64url codes, save codes with prefix `RW`) |
| `src/sim/rng.ts` | Seeded RNG plus `Rng.stream(seed, label)`: one stream per subsystem (plan section 2.3) |
| `src/ui/install.ts`, `updater.ts` | Install prompt capture; "Update ready" banner that never reloads during a contract (`inContract`) |
| `public/sw.js`, `manifest.webmanifest`, icons | Offline cache `ridgewatch-v1`; fullscreen/standalone, landscape; icons rendered from `icon.svg` by `tools/render-icons.mjs` |
| `.github/workflows/ci.yml`, `deploy.yml` | PR checks (version bump, tests, build); push to `main` deploys `dist/` to `gh-pages` |
| `e2e/smoke.mjs` | Desktop + phone: manifest and icons, service worker control, offline start, save export/import, "Update ready" |

Run: `npm install`, `npm test`, `npm run build`, then `npm i --no-save playwright && CHROME_PATH=/opt/pw-browsers/chromium node e2e/smoke.mjs` (in the cloud container).

## 3. Next tasks

1. **Owner check for part 0.1:** after the first deploy, turn on GitHub Pages (Settings → Pages → Deploy from a branch → `gh-pages`, `/ (root)`), then install from Chrome on a PC and confirm: own window, opens offline, "Update ready" after the next push.
2. **Part 0.2, spike A (0.2.0):** greybox 2×2 km terrain with chunks and zoom-aware LOD, instanced placeholder trees and grass, both scope backends, `src/render/governor.ts` and `e2e/perf-probe.mjs` from Sixth Sky with per-tier budgets.
3. Parts 0.3 (readability spike) and 0.4 (headless ecology), as in the plan.

## 4. Reference code

| Need | Where to look |
| --- | --- |
| Gradual detection with memory | Sixth Sky `src/sim/sensors.ts` |
| Body model (strain, fatigue, vision) | Sixth Sky `src/flight/pilot.ts` |
| Lessons, missions, step engine | Sixth Sky `src/sim/academy.ts`, `campaign.ts` |
| Commands, pilots, fixed-step loop | Sixth Sky `src/sim/fighter.ts`, `duel.ts` |
| Peer-to-peer pairing | Sixth Sky `src/net/` |
| Gyro aim | Sixth Sky `src/ui/gyro.ts` |
| WebXR session and controllers | Sixth Sky `src/render/xr.ts`, `src/ui/xrpad.ts` |
| Zoom sight, haptics, synthesised sound | IronVanguard `src/game.js` (`scopeMesh`, `buzz`, `synth`) |
