# Ridgewatch

First-person, scope-only marksman game in the browser. You are a licensed wildlife management marksman in the fictional region of Alder Reach. You keep the valleys' animal populations in balance and, off the books, take on secret **Quiet Bench** case files against poachers and traffickers, where justice comes from evidence, never from aiming at a person.

A browser game like Sixth Sky: free, offline, no server, no account, no tracking. It is played on **PC** (the lead platform), **phones** (touch and gyro aim) and **Meta Quest** (WebXR).

Sister project of [Sixth Sky](https://github.com/alma92350/SixthSky) and [IronVanguard](https://github.com/alma92350/IronVanguard), whose code patterns it reuses.

**Play:** https://alma92350.github.io/RidgeWatch/

**Status:** open beta. Phases 0–6 are built, and Phase 7 (beta and 1.0) is under way. The version shows at the bottom of the menu; see [`CHANGELOG.md`](CHANGELOG.md).

## Install and play

| Where | How |
| --- | --- |
| **PC (Windows, macOS, Linux)** | Open the link in **Chrome** or **Edge** and choose **Install app** (the button in the menu, or the icon at the right of the address bar). The game opens in its own window and gets a Start-menu or dock entry. Firefox and Safari play it in a tab. |
| **Android phone** | Open the link in Chrome, then use **Add to Home screen** or **Install app** from the ⋮ menu. Turn the phone sideways. |
| **iPhone** | Open the link in Safari, then use **Share → Add to Home Screen**. |
| **Meta Quest** | Open the link in the Quest browser and choose **Hunt in VR**. |

- **Offline:** after the first visit, the whole game is stored on the device, so it plays with no connection. Only co-op needs the network.
- **Updates:** the game checks for a new version when it starts. When one is ready, a banner says so, and it applies the next time the game opens (never during a contract).
- **Your save** stays on the device. Back it up from the menu (**Export**, then **Import** on another device). Your season's valley can also move to another device with a valley code or QR code. Old saves always load in new versions.
- **Comfort and accessibility:** in Settings you'll find:
  - presets, aim sway and breath-hold time;
  - a steady view and a high-contrast reticle;
  - left-handed and one-thumb touch layouts;
  - captions, French and volume.
- **Beta feedback:** use the **Give feedback** and **Report a bug** buttons in the menu. They open a GitHub form with your version already filled in. The game never sends anything by itself.

## Develop

```bash
npm install
npm run dev        # local dev server
npm test           # unit tests (Vitest)
npm run build      # type check + build to dist/ (with version.json and the precache list)
```

Checks that CI runs on every pull request (after a build):

```bash
npm run budget                       # load-time budgets (gzip)
SEEDS=100 npm run ecology -- --check # the PRD's ecology acceptance tests
npm run balance                      # the shot balance table and its checks
npm i --no-save playwright
node e2e/smoke.mjs && node e2e/perf-probe.mjs && node e2e/vr.mjs && node e2e/a11y.mjs && node e2e/pwa.mjs
```

Other tools:

- `npm run fixtures`: the save fixtures for the migration matrix (run it after a `SAVE_VERSION` bump).
- `npm run beta-stats -- <folder>`: sums players' stats files.
- `node e2e/trailer.mjs`: records trailer clips.

Design: [`docs/PRD.md`](docs/PRD.md) · Plan: [`docs/DEVELOPMENT-PLAN.md`](docs/DEVELOPMENT-PLAN.md) · Release checklist: [`docs/ACCEPTANCE.md`](docs/ACCEPTANCE.md) · Picking up development: [`docs/HANDOFF.md`](docs/HANDOFF.md)

Gameplay numbers are game values, never real ballistics or hunting advice. All names, places and equipment are invented.
