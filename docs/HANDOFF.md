# Handoff: Ridgewatch development

Last updated: 2026-11-29. Repository created by the owner; this first commit holds the design only.
Read this first, then `CLAUDE.md` (rules) and `docs/PRD.md` (design, requirement IDs RW-xx).

## 1. Where the project stands

- PRD draft v0.1 written (`docs/PRD.md`). No code, no build, no deploy yet.
- Decided: own repository (this one), built from the Sixth Sky template.
- Open owner decisions are listed at the end of the PRD (humans as targets, name, ballistics depth, species list, VR timing, monetization, animal depiction).

## 2. Next task: milestone M0 (Foundations)

Copy from Sixth Sky (https://github.com/alma92350/SixthSky): `package.json` scripts, `vite.config.ts` (with `version.json`), `tsconfig.json`, `public/sw.js` and manifest, `.github/workflows/ci.yml` and `deploy.yml`, `src/core/` (save, storage, codec, savecode, version), `src/sim/rng.ts`, `src/render/governor.ts`, `src/ui/updater.ts`, `src/ui/install.ts`, `e2e/smoke.mjs`. Rename keys and cache names to `ridgewatch`. Start `SAVE_VERSION` at 1.

Done when: an empty terrain with a scope view is live on GitHub Pages (Settings → Pages → `gh-pages`, `/ (root)`), installs as an app, works offline and auto-updates on a new push.

Then M1 (the shot): `src/sim/ballistics.ts`, `src/sim/wind.ts`, `src/body/shooter.ts` (from Sixth Sky's `src/flight/pilot.ts`), the scope (IronVanguard's render-to-texture `scopeMesh`; field of view on phones), a range with static targets, touch + PC controls.

## 3. Reference code

| Need | Where to look |
| --- | --- |
| Gradual detection with memory | Sixth Sky `src/sim/sensors.ts` |
| Body model (strain, fatigue, vision) | Sixth Sky `src/flight/pilot.ts` |
| Lessons, missions, step engine | Sixth Sky `src/sim/academy.ts`, `campaign.ts` |
| Peer-to-peer pairing | Sixth Sky `src/net/` |
| Gyro aim | Sixth Sky `src/ui/gyro.ts` |
| WebXR session and controllers | Sixth Sky `src/render/xr.ts`, `src/ui/xrpad.ts` |
| Zoom sight, haptics, synthesised sound | IronVanguard `src/game.js` (`scopeMesh`, `buzz`, `synth`) |
