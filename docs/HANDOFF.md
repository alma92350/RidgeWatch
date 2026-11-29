# Handoff: Ridgewatch development

Last updated: 2026-11-29. Design only: PRD v0.2, development plan v1, expert review. No code yet.
Read this first, then `CLAUDE.md` (rules), `docs/PRD.md` (design, requirement IDs RW-xx) and `docs/DEVELOPMENT-PLAN.md` (architecture, phases, gates).

## 1. Where the project stands

- PRD v0.2 (`docs/PRD.md`) after a three-expert review (graphics, field hunting, marksmanship), recorded in `docs/reviews/2026-11-29-expert-review.md`.
- Development plan (`docs/DEVELOPMENT-PLAN.md`): layered architecture, time scales, determinism contract, save shape, the GitHub install pipeline, 8 phases with PR-sized parts and gates.
- Decided: own repository; **PC is the lead platform and installs from GitHub** (GitHub Pages PWA first, GitHub Releases desktop packages from Phase 1, part 1.7).
- Open owner decisions are listed at the end of the PRD: desktop wrapper (Tauri or Electron) and code signing, humans as targets, name, PC default assist tier, Phase 2 species, VR timing, monetization, co-op voice, animal depiction.

## 2. Next task: Phase 0, part 0.1 (version 0.1.0)

Copy from Sixth Sky (https://github.com/alma92350/SixthSky): `package.json` scripts, `vite.config.ts` (with `version.json`), `tsconfig.json`, `public/sw.js` and manifest, `.github/workflows/ci.yml` and `deploy.yml`, `src/core/` (save, storage, codec, savecode, version), `src/sim/rng.ts`, `src/render/governor.ts`, `src/ui/updater.ts`, `src/ui/install.ts`, `e2e/smoke.mjs`, `e2e/perf-probe.mjs`. Rename keys and cache names to `ridgewatch`. Start `SAVE_VERSION` at 1. Add `CHANGELOG.md`.

Done when: live on GitHub Pages (Settings → Pages → `gh-pages`, `/ (root)`), installs on PC from Chrome/Edge ("Install app"), opens offline in its own window, and shows "Update ready" after a new push.

Then parts 0.2–0.4 (spikes A–C) and spike D (desktop wrapper trial), as in the plan.

## 3. Reference code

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
