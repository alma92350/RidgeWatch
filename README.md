# Ridgewatch

First-person, scope-only marksman game in the browser. You are a licensed wildlife management marksman in the fictional region of Alder Reach. You keep the valleys' animal populations in balance and, off the books, take on secret **Quiet Bench** case files against poachers and traffickers, where justice comes from evidence, never from aiming at a person.

A browser game like Sixth Sky. **PC first:** play it in the browser, or install it with **Install app** in Chrome or Edge to get its own window, offline play and automatic updates. Also runs on **phones** (touch + gyro aim) and later **VR on Meta Quest** through WebXR. Free, works offline. No server.

Sister project of [Sixth Sky](https://github.com/alma92350/SixthSky) and [IronVanguard](https://github.com/alma92350/IronVanguard), whose code patterns it reuses.

**Play:** https://alma92350.github.io/RidgeWatch/ (every push to `main` runs the tests, builds and publishes to the `gh-pages` branch). On a PC, open it in Chrome or Edge and choose **Install app**.

**Status:** Phase 1 (the shot) is built: the range from 100 to 600 m with ballistics, wind, your body, trigger and recoil, optics and a data book, PC/gamepad/touch/gyro controls, assist tiers, and the first four Academy lessons. Animals and the valley come with Phase 2. See [`CHANGELOG.md`](CHANGELOG.md).

## Develop

```bash
npm install
npm run dev        # local dev server
npm test           # unit tests (Vitest)
npm run build      # type check + build to dist/ (with version.json)
npm i --no-save playwright && node e2e/smoke.mjs   # end-to-end check after a build
```

Design: [`docs/PRD.md`](docs/PRD.md) · Plan: [`docs/DEVELOPMENT-PLAN.md`](docs/DEVELOPMENT-PLAN.md) · Review: [`docs/reviews/`](docs/reviews/) · Picking up development: [`docs/HANDOFF.md`](docs/HANDOFF.md)
