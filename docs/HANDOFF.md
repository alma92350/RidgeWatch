# Handoff: Ridgewatch development

Last updated: 2026-12-04. Version 0.43.0: **Phase 7 under way** (7.1 open beta in 0.41.0: Beta label, feedback and bug forms, stats file; 7.2 balance tooling in 0.42.0: shot balance report, ecology pass/fail in CI and weekly, beta stats aggregator; 7.3 polish in 0.43.0: whole-game precache, volume and limiter, load budgets, install checks). Save v18. **Phase 6 is built** (0.36.0–0.40.0: co-op, AI spotter, Quest mode, Daily Contract, French, captions and accessibility); Gate 6 waits on network tests, a real Quest 2 at 72 fps and a co-op playtest. 0.35.0 added the compass and the arrow-key fix. **Phase 5 is built** (5.1–5.3 districts in 0.30.0, 5.4–5.5 wolves and wildlife in 0.31.0, 5.6–5.7 disease, weather, night and thermal in 0.32.0, 5.8–5.9 arcs 2 and 3 in 0.33.0, 5.10 observation mode, hides and lead-free ammunition in 0.34.0; Gate 5 waits on the playtest; next is Phase 6 in `docs/DEVELOPMENT-PLAN.md`). **Phases 0–4 are built** (Phase 4, the Quiet Bench: 0.21.0–0.22.0, #18–#19). (Phase 3, seasons and management: 0.18.0–0.20.0, #15–#17; 0.17.0 was a phone layout pass, #14). **Gates 0–3 wait on people and devices** (section 3). **Phases 0, 1 and 2 are built** (Phase 0: 0.1.0–0.4.0; Phase 1, the shot: 0.5.0–0.11.0, #2–#8; Phase 2, the living valley: 0.12.0–0.16.0, #9–#13). **Gates 0, 1 and 2 wait on people and devices** (section 3). Design: PRD v0.2, development plan v1, expert review.
Read this first, then `CLAUDE.md` (rules), `docs/PRD.md` (design, requirement IDs RW-xx) and `docs/DEVELOPMENT-PLAN.md` (architecture, phases, gates).

## 1. Where the project stands

- PRD v0.2 (`docs/PRD.md`) after a three-expert review (graphics, field hunting, marksmanship), recorded in `docs/reviews/2026-11-29-expert-review.md`.
- Development plan (`docs/DEVELOPMENT-PLAN.md`): layered architecture, time scales, determinism contract, save shape, the deploy and Chrome install pipeline, 8 phases with PR-sized parts and gates.
- Decided: own repository; **a browser game like Sixth Sky, installable through Chrome** (PC is the lead platform; no desktop packages).
- Open owner decisions are listed at the end of the PRD: humans as targets, name, PC default assist tier, Phase 2 species, VR timing, monetization, co-op voice, animal depiction.

## 2. Code map (0.5.0)

| Path | What it does |
| --- | --- |
| `src/main.ts`, `index.html`, `src/style.css` | Menu: version, install button or hint (Chrome/Edge on PC, Add to Home Screen on iOS), export/import, export reminder, save-problem and storage notes; registers the service worker and the update watcher (production only) |
| `src/core/save.ts` | `SaveData` v1 (`profile`, `settings.assist` guided/standard/purist, `quality`, `reducedMotion`, `sound`, `stats.sessions`, `lastExportAt`), empty migrations table, `normalize`, `SaveStore` (never overwrites a newer save, backs up a corrupt one), export reminder. **Any shape change: bump `SAVE_VERSION`, add a migration and a test** |
| `src/core/storage.ts`, `version.ts`, `codec.ts`, `savecode.ts` | Copied from Sixth Sky (guarded storage, `version.json` check, deflate + base64url codes, save codes with prefix `RW`) |
| `src/sim/rng.ts` | Seeded RNG plus `Rng.stream(seed, label)`: one stream per subsystem (plan section 2.3) |
| `src/ui/install.ts`, `updater.ts` | Install prompt capture; "Update ready" banner that never reloads during a contract (`inContract`) |
| `public/sw.js`, `manifest.webmanifest`, icons | Offline cache `ridgewatch-v1`; fullscreen/standalone, landscape; icons rendered from `icon.svg` by `tools/render-icons.mjs` |
| `.github/workflows/ci.yml`, `deploy.yml` | PR checks (version bump, tests, build); push to `main` deploys `dist/` to `gh-pages` |
| `e2e/smoke.mjs` | Desktop + phone: manifest and icons, service worker control, offline start, save export/import, valley renders, scope reticle, back to menu, "Update ready" |
| `src/sim/terrain.ts` | Spike terrain: seeded height function for a 2×2 km district (`makeTerrain`), `slopeAt`, `raycastTerrain` (scope aim point; later line of sight and impacts). Replaced by a baked heightmap behind the same interface in Phase 2 |
| `src/render/tiers.ts` | Quality tiers Low / High / Ultra with the PRD budgets and per-tier settings (pixel ratio, terrain error and finest level, trees, grass, view distance, tree cell size, lens size, scope backend); `defaultTier` for the first launch |
| `src/render/lod.ts` | Zoom-aware detail maths (RW-46): `screenError`, `chooseLod`, `scopeFov` |
| `src/render/terrain.ts` | `TerrainView`: 256 m chunks with 4 levels (64/32/16/8 cells) and skirts; per pass, box-versus-view culling, distance cull at the fog's end, level by on-screen error with the drawing camera's fov |
| `src/render/foliage.ts` | `Trees` (instanced, grouped in cells, box-culled per pass) and `Grass` (instanced disc around the feet or the scope's aim point, swaying in a wind uniform) |
| `src/render/scope.ts` | `Scope`: `fov` and `rtt` backends, magnification 4–20×, lens overlay (ADR-02) |
| `src/render/valley.ts` | The spike scene: camera at a lookout, walk/look/scope input (mouse, keys, touch), frame loop with the governor, stats overlay, `window.__ridgewatchStats` / `__ridgewatchDebug` for the probe |
| `src/render/governor.ts` | Dynamic resolution, copied from Sixth Sky |
| `e2e/perf-probe.mjs` | Enters the valley at each tier (desktop Ultra, phone High and Low), scope off and 20× on each backend; fails if draw calls or triangles exceed the tier budget. Runs in CI with the smoke test |
| `docs/adr/` | ADR-01 (renderer), ADR-02 (scope, with spike A numbers) |
| `src/sim/ecology.ts` | Ecology v0 (spike C): `District` (deer and boar `Herd` by sex × age class, wolves, habitat, impact, sounder break, violations, suspension), `stepSeason(d, harvest)` (pure, returns a new district), `health(d)` (index, rank, parts, cause line), `proposePlan(d)` (cull by class), `leadSows`. Gameplay numbers tuned so the PRD acceptance tests hold |
| `src/sim/ecobots.ts` | Scripted managers (planned, adult males only, none, overkill, lead sows) and `runBot` |
| `tools/ecology-report.ts` | `npm run ecology` (1,000 seeds, about 1.5 s); `-- --chart` writes `docs/spikes/ecology-50-seasons.svg`; `-- --check` exits 1 on a missed target (CI: `SEEDS=100`; `.github/workflows/balance-weekly.yml`: 1,000 seeds every Monday) |
| `public/sw.js` + `precache()` in `vite.config.ts` (7.3) | The build writes its id and every `assets/` file into `dist/sw.js`: each release is a new worker that precaches the whole game (cache `ridgewatch-assets-<build>`; the previous release's is kept, older ones deleted); hashed files are matched with `ignoreVary` (servers may send `Vary: Origin`). `e2e/pwa.mjs` (CI): installability, time to menu, every file cached, a first hunt offline |
| `tools/bundle-budget.ts` (7.3) | `npm run budget` after a build: gzip of the first visit (≤ 75 kB), three (≤ 140 kB), the whole game (≤ 330 kB); CI runs it |
| `src/ui/sound.ts` mix (7.3) | `MIX` peak levels per layer (a test checks their order), `masterGain(volume)` (squared), one bus → limiter → speakers; suspends while the page is hidden. `settings.volume` (save v18; 0 = off, `sound` follows it), `#volume` slider |
| `tools/balance-report.ts` (7.2) | `npm run balance`: vitals hit chance by stance × support × range (100–400 m) in the natural pause and a held breath, from `stepBody` (mean offset removed: a perfect aim, so an upper bound), plus the AI spotter's wind error; design checks exit 1 on failure (CI runs it). Change a target here with a CHANGELOG note |
| `tools/beta-stats.ts` (7.2) | `npm run beta-stats -- <folder or files>`: reads stats files (tag-checked), prints `aggregate()` from `src/core/betastats.ts` (versions, platforms, grades and mean score by assist tier, violations, season health, Daily tries) |
| `docs/spikes/` | Spike C write-up and chart |
| `src/sim/readability.ts` | Spike B, pure: `makeTrials(seed)` (12 balanced, shuffled trials: 6 deer, 6 boar, every class), `score` (species, sex with "can't tell" right for young, both, age, median time), `findSpot` (a spot at a distance with line of sight, plus an obstacle callback), `lineOfSight` |
| `src/render/animals.ts` | Greybox deer and boar built from shapes into one mesh each, with exaggerated ID cues and a rim-light material; faces +X |
| `src/ui/readability.ts` | The test: dawn valley, fixed 12× (or 20×) scope, one animal at a time off the crosshair posts, answer buttons, results screen, downloadable JSON; debug hooks `window.__ridgewatchQuiz` (`trials`, `answer`, `lineup` to see every class up close) |
| `src/render/valley.ts` additions | `lighting: 'dawn'`, `locked` (no walking, fixed zoom), and a small API for the test (`aimAt`, `setScope`, `add`/`remove`, `treeField`, `terrainModel`, `eye`); dispose swaps in a fresh canvas so the valley can be entered again |
| `src/render/valley.ts` compass and keys (0.35.0) | `#compass` in `#valley-top`: `headingDeg(yaw)` (clockwise from north, north = −z, east = +x, as `hunt.ts` `compass` names directions), `compassPoint`. Held keys are cleared on blur, hidden tab, pointer-lock change and Meta release; keys aimed at form controls are ignored and the focused control is blurred on entry. `arrowsDial` (hunt sets it false with binoculars up) decides whether arrows dial or walk with an optic up. Smoke checks all three |
| `src/net/`, `src/game/coop.ts`, `src/sim/calls.ts`, `src/render/partner.ts` (6.1–6.2) | Co-op, ADR-08. `net/peer.ts` (Sixth Sky's `PeerLink`; "closed" reported once), `net/protocol.ts` (`RC` pairing codes, `snapOf`/`applySnap`, `thinPath`). The host (shooter) runs `enterHunt` with `mode.coop`, sends `start` then snapshots at 10 Hz (`runCoopShooter`). The guest (spotter) runs `enterSpot`: the same district, seed and weather, with `runField` in `puppet` mode, and eases the animals toward the snapshots (`runCoopSpotter`). `calls.ts`: `firingSolution` (bore at the zero angle, a plane at the target), `rangeWords`, `holdCall`, `dialCall`, `missCall`, `pinOffset`. Valley `setPin` (caret inside the lens only), `syncWindTime`. Hunt `onFire`. UI: `#coop-panel`, `#coop-ui` (read, wheel, log), `#pin-caret`. Test: `e2e/coop.mjs` (two windows; `PHONE=1`) |
| `src/sim/aispotter.ts`, `src/game/aispotter.ts` (6.3) | AI spotter: `aiStep(state, input, reliability, rng)`: target after 1 s on an animal, then range, then dial and hold (noise grows with `RELIABILITY[...]` and gustiness), then wait in a gust (speed over a 5 s mean > 1.15) and send in a lull; shot calls. Purist: no wind or dial. `runAiSpotter` reads hunt `aimed()` and the true `firingSolution`, and speaks in `#coop-log`. Setting `settings.spotter` (save v15) |
| `src/ui/xrpad.ts`, `src/render/xr.ts`, `src/game/vr.ts` (6.4) | Quest mode (RW-16). `xrpad.ts` (pure): `XrPadReader.read(left, right)` maps the `xr-standard` pads to hunt controls (trigger breaks at 0.6 and resets below 0.35; flick turns; left stick forward aims a teleport, release goes), `stanceFromHead`, `restFor`, `eyeBox`. `xr.ts` `XrRig`: the rig group parents the camera (`local-floor`, falling back to `local`); the rifle goes from the right grip toward the left hand; the eye box sets `live`; the lens is rendered flat into a target (`renderLens`, xr off for the pass; rifle hidden); the camera's near plane is 0.03 while presenting (the eyepiece is 8 cm from the eye); teleport, a 30° snap turn around the head, a fade, the wrist panel (hidden at the eye). Valley: `enterVr(session)`, `vr`, `xrInput`, `xrSwayK` (0.5), `zoomBy`; with a rig, `eye`, `yawAngle`, `aimDir`, `scoped`, `takeLookDelta` and `moveTo` use it, and the governor rests. Hunt: `setBreath`, `control`, `setPosition`. Tiers `quest2`/`quest3` (`questTier(userAgent)`, `XR_SETTINGS`: framebuffer scale and foveation), not in the quality menu or the save. Main: `#vr-btn` requests the session in the click, then `enterHunt(…, { vr })`. Test: `e2e/vr.mjs` (IWER Quest 3, `installRuntime({ forceInstall: true })` because headless Chromium has its own `navigator.xr`) |
| `src/sim/daily.ts` (6.5) | Daily Contract (RW-18). `dayOf(now)` is the UTC date; `dailySeed(day)` is an FNV hash; `dailyContract(day)` is `makeContract(seed, 0)` with id `daily-YYYY-MM-DD`. `encodeDaily`/`decodeDaily`: `RWD-YYYYMMDD-<grade><score>-<filled>of<allowed>-GUI/STD/PUR-T<tries>-<4-char Crockford check>` (a typo check, not a seal). `compareLine`. Main: `#daily-btn` → `showBriefing(daily)`; `enterHunt` sees the `daily-` id and keeps the day's best try in `save.daily` (v16, at most 14 days), with the code shown in `#report-daily` and `#daily-box` (copy; compare a friend's code) |
| `src/core/i18n.ts`, `src/ui/captions.ts`, `e2e/a11y.mjs` (6.6) | French (RW-23) is a translation layer: the code writes English, and `setLang('fr')` translates the page (`FR` dictionary of exact lines, whitespace-normalized; `PATTERNS` for lines with numbers: HUD stance and dial, compass, every call shape from `sim/calls.ts` and `sim/aispotter.ts`, captions, the conduct line), then a MutationObserver translates whatever the game writes next. `<code>`, `<textarea>` and `data-no-i18n` are skipped. `setLang('en')` restores the originals. **When you add or change an English UI string, add its French in `FR` or `PATTERNS`** (unknown lines stay English). Long narration (lessons, cases, log stories) is not translated yet. `settings.lang` (save v17; a new save takes `defaultLang(navigator.language)`). Captions: `Captions.say(text, delay)` into `#captions` (two lines, 3.5 s), from hunt alarms and impacts; `settings.captions` (v17, default on). `#hunt-check` states carry ✓ ! ✕. `e2e/a11y.mjs`: axe-core WCAG 2.1 AA on the menu and hunt, PC and phone (CI) |
| `src/core/betastats.ts`, `.github/ISSUE_TEMPLATE/`, `.github/DISCUSSION_TEMPLATE/` (7.1) | Open beta. `betaStats(save, version, platform)`: grades, scores, violations, Daily Contract means, season health and ranks, case results, journal and data-book counts, settings; never the name, dates or codes (a test checks). `feedbackUrl` prefills the `playtest.yml` issue form (`version`, `platform`, `tier`). Menu `#beta-panel` (`#feedback`, `#bug-report`, `#beta-stats`), the footer badge. **Owner:** enable Discussions and pin a beta thread (the `beta-feedback` form is ready) |
| `src/content/gear.ts` | Invented rifles (Heron, Cairn): muzzle speed, drag, sight height, spin drift, gameplay wind factor, cold-bore offset, recoil, weight |
| `src/sim/ballistics.ts` | Part 1.1: `fireShot` (fixed 1/800 s steps: gravity, quadratic drag against the wind × `windK`, spin drift; target and ground hits; path every 10 ms), `boreFrom`/`boreOrigin` (bore from the line of sight with dial offsets), `zeroAngle`, `rangeCard`. Angle needs no rule: gravity does it |
| `src/sim/range.ts` | The range: levelled lane terrain (`makeRangeTerrain`), targets 100–600 m (`makeTargets`), `collideTargets`, `describeHit`, silhouette `VITALS` |
| `src/game/range.ts` | Range controller: firing from the scope with zero + dial (+ cold bore on purist), shots shown at their flight time, shot log with miss offsets in mrad, dial keys and pad, range card overlay; `rangeScene()` gives the valley options; debug `window.__ridgewatchRange` (`aim`, `fire`, `setDial`, `card`, `shots`) |
| `src/sim/wind.ts` | Part 1.2: `makeWind(seed, terrain, options)` (place noise, log height profile, gust fronts travelling downwind, slope thermals by hour), `randomWind`, `zones` (near/mid/far crosswind and the far-weighted call), and what visuals read: `windGrid`/`readGrid` (the grass texture encoding) and `flagPose`; `tests/wind.test.ts` checks both within 10° of the field |
| `src/body/shooter.ts` | Part 1.3: `Body` (stance, support, breath cycle with natural pause, held breath, pulse, stress, fatigue, natural-point-of-aim offset, settling), `stepBody` → sway (mrad), tunnel vision, pause flag; `baseSway` table; `EYE` heights; `allowedStances(slope)`; `tests/shooter.test.ts` checks the group order bipod < pack < sitting < sticks < standing |
| Body in the range | `stepBody` each frame with the look delta (`Valley.takeLookDelta`) as aim motion; sway → `Valley.viewOffset`; keys C stance, X support, Shift breath, Space shift body, K card; touch POS, SUP, BREATH; `#tunnel` vignette; breath bar; debug `setSteady(true)` for repeatable tests |
| `src/body/trigger.ts` | Part 1.4: `squeeze` (slack held ≥ 0.15 s breaks clean; quicker is a jerk low-left by `JERK_ERROR`; aim motion in the last 0.1 s adds error; analogue trigger breaks at 95%), `recoilFactor`, `recoilOffset`, `impactSeen`; tests: a jerk shifts by a known amount, a held follow-through always shows the impact |
| `src/ui/sound.ts` | Synthesised shot, echoes, and impacts delayed by flight time + distance / 343 m/s; `haptic` (phone vibration, gamepad rumble) |
| Trigger in the range | `api.trigger(down)` from mouse and touch (release breaks at once), gamepad right trigger analogue in the frame; recoil added to `viewOffset`; `setSteady` also removes recoil |
| `src/sim/optics.ts` | Part 1.5: `markValue`/`markSpacing` (first vs second focal plane), `parallaxError(focus, range, eye)`, `mirageVisible`, `mirage(cross)` |
| `src/sim/databook.ts` | Part 1.5: `recordHit` (dial + hold that hit, by 50 m bucket, wind, hits), `recordColdBore`, `coldBoreAverage`, `rows`, `normalizeBook` (saves are untrusted) |
| Optics in the range | `Valley.setOptic`, `setReticleShift` (parallax moves the drawn reticle; the bullet follows the true axis), `#mirage` overlay; focus PgUp/PgDn, FOC−/FOC+, auto on Guided; data book N/BOOK, saved through `onBook`; `holdOn` measures the hold on the reticle |
| Save v2 | `settings.rifle`, `settings.optic`, `dataBook`; migration 1 → 2 tested |
| `src/ui/controls.ts` | Part 1.6: remappable `ACTIONS` with `bindings`/`rebind` (swaps on clash)/`actionFor`, `rateToLook` (gyro, per screen angle), gamepad `PAD` layout and `stick` curve |
| `src/sim/guided.ts` | `cardAt` (interpolated card), `aimPoint` (where the bullet lands on the reticle for range, crosswind call and dial) |
| Controls in the range | all keys through `act(action)`; gamepad polled in the frame; gyro via `devicemotion` while scoped (opt-in); Guided dot `Valley.setAimPoint` and three-zone wind; `Valley.turn`/`zoom`/`scopeKey` |
| Save v3 | `settings.keys` (cleaned), `settings.gyro`; migration 2 → 3 tested; first launch on a touch screen sets Guided |
| `src/sim/lessons.ts` | Part 1.7: `LESSONS` 1–4 (zero with a knocked-off scope, positions, trigger, wind) on `LessonRun` (steps complete from `ShotFact`s and the range state) |
| Academy in the range | `RangeOptions.lesson`: setup (calm or steady crosswind via `rangeScene`, `zeroError`, starting position), a fact per landed shot, `#lesson` panel, `onLessonDone`; menu panel `#academy-list`; installed window goes fullscreen on entry |
| Save v4 | `academy` (completed lesson ids); migration 3 → 4 tested |
| Save v9 | `bench` (Exposure, case files); migration 8 → 9 tested |
| Save v8 | season `moved` (relocated this season), history `missing`; migration 7 → 8 tested |
| Save v7 | season `methods`, `census`, `funds`, `tools` (collars, fertility, relocated); history records gain census bands and funds; migration 6 → 7 tested |
| Save v6 | `season` (SeasonState or null); migration 5 → 6 tested |
| Save v5 | `contracts` (finished contracts, newest first, at most 30, cleaned on load); migration 4 → 5 tested |
| `src/sim/heightmap.ts`, `tools/bake-district.ts`, `src/sim/district.ts`, `src/game/district.ts` | Part 2.1: baked 16-bit heightmaps (`npm run bake`, run by prebuild/predev into `public/districts/`, gitignored), `heightmapTerrain` (bilinear, same `Terrain` interface), `PINE_RIDGE`, `loadDistrict` (fetch, fall back to the seeded ground) |
| `src/render/sky.ts` | Gradient sky dome with sun glow, lake plane, dawn mist sprites in hollows; terrain detail noise shader in `terrain.ts`; far-tree impostors in `Trees` (crossed triangles beyond 500 m, scaled by the camera's fov) |
| `src/sim/animal.ts` | Parts 2.2–2.3: `Herd` of `Animal`s in `Group`s (lead, sentinel, followers; solitary males), `spawnHerd` (gentle open ground, away from the lake), `stepHerd` at 10 Hz from a `Stimulus` (eye, speed, posture, glint, noises): leaky awareness from `senseRate` (sight with line of sight, scent in a downwind cone) and sounds; states unaware → curious → alert → spooked/panic; group alarm and flight; `routine` by hour. Tests: the downwind/upwind stalking gates |
| `src/render/herd.ts`, `src/game/field.ts` | `HerdView`: one instanced mesh per class (≤ 12), poses by transform, culled per class; `runField`: spawns and steps the herd from the valley (clears a meadow per group, lens-only drawing), debug `window.__ridgewatchField` (`herd`, `focus(i)`, `noise`) |
| `src/sim/hunt.ts` | Parts 2.4–2.5: `bodyOf`/`hitBody`/`zoneOf` (body ellipsoid, vitals/gut/leg/graze), `outcomeOf` (run, down time, wounded, reaction), `strikeSign`, `cleanShotCheck` (range by position, posture, overlap, backstop/skyline, light, moving; `violation`), `startFollow`/`trackMove`/`tooEarly`, `WAIT_S` |
| `src/game/hunt.ts` | The hunt in Pine Ridge: shooter body, trigger, recoil and ballistics (a slice of `range.ts`, to be shared: follow-up work), animal collision, the check panel, follow-up (marker, wait, inspect E, trail, dog G, push if too early, finish, recover), binoculars B, scent cone Q, sign, birds; events for contract mode; debug `window.__ridgewatchHunt` (`fireAt(id, ignoreGround)`, `inspect`, `follow`, `setSteady`, `passed`); a passed shot is an animal held 3 s in the scope and let go; a bedded wounded animal can be finished |
| `src/sim/contract.ts` | Parts 2.6–2.7: `Contract` (orders, rules, minutes, hour, seed), `makeContract(seed, n)` from two templates, `classOf`, `onOrder` (class on the order and not protected), `allowance`, `evaluate(contract, {shots, passed, alarms})` → conduct lines, score, grade A–E, violations |
| `src/game/contract.ts` | Contract mode in the field: reads the hunt's events into shot records, counts justified passes and groups put to flight, the contract bar (order, time, End the day), the report (untick to leave a shot out) and the result; saves a `ContractRecord`; debug `window.__ridgewatchContract` (`records`, `end()`, `submit()`, `result`) |
| Touch UI (0.17.0) | `index.html` `#touch-ui`: absolute thumb clusters (FIRE/Scope/Breath/zoom/Binos right, Walk/⋯ left), `#t-tray` (POS, SUP, FOC, BOOK, Scent), `#t-context` (Inspect/Recover/Read sign from `contextAction()` in `game/hunt.ts`, Dog, Replay). CSS classes on `#valley`: `range`, `hunt`, `scoped` (set by `Valley.setScoped`), `bino`; button classes `range-only`, `hunt-only`, `target-only`, `scoped-only`. Smoke `layoutCheck` guards overlaps and coverage on phones |
| `src/sim/season.ts` | Parts 3.1–3.2: `SeasonState` (district, plan, taken, lead sows, breaks, outings, pressure, history), `newSeasonState` (opens in autumn), board rules (`closedPeriod`, `protectedClass`, `cells`, `adjustPlan`, `validateHarvest`), `forecast`, reconciliation (`scenePlan`, `reconcile`, `standing`, `remaining`, ADR-04), `othersTake` (85% of what is left), `endSeason`, `seasonContract`, `normalizeSeason` |
| `src/sim/seasonjob.ts`, `src/workers/season.worker.ts`, `src/game/seasonclient.ts` | ADR-05: `runJob` (forecast, end) in a Worker with a main-thread fallback |
| `src/ui/board.ts` | The season board: health and cause, plan table with steppers, forecast, outings, end of season and short report |
| `src/sim/census.ts` | Part 3.3: `METHODS` (transect, returns, dung, camera: cost, log-error spread per species), `estimate` (inverse-variance combination in log space, 95% band, collars shrink the spread), `activeMethods`, `methodsCost`, `takeCensus` (seeded by district and season; browse plots with a small error) |
| `src/sim/report.ts`, `src/ui/report.ts` | Part 3.4: `causeLines` (points per Health part, in words with numbers; sum ≈ the index change), `zoneShades` (four zones for the map); `chart`, `valleyMap`, `reportHtml` |
| `src/sim/tools.ts` | Part 3.5: `Purpose` (relocate, fertility, collar), `TOOL_COST`, `DART_RANGE` 40 m, `rightDose`, `isWarm`, `dartOutcome` (dose, invasive refusal, overheating, purpose), `missingFromCollars` |
| Wren in the hunt | `HuntOptions.dart`: the `WREN` spec (`content/gear.ts`), 30 m zero, 40 m check limit, quiet shot, sedation follow-up, "Work on it" (E) → `darted` event; V / tray Dose cycles the dose; `setDose` for tests. Contract records carry `dart`, and `evaluate` scores darts and never counts them as a cull; `outcomeOf(…, purpose)` lists `darted` for `reconcile` (funds, moved, collars, fertility) |
| `src/core/valleycode.ts` | Part 3.6: `valleyToCode` (season without the census, last eight seasons), `codeToValley` (through `normalizeSeason`), `valleyLink` (`#valley=`), `valleyCodeFromText`; QR via `qrcode-generator` (as in Sixth Sky) |
| `src/content/cardlessons.ts` | Academy lessons 5–6 on the board (cards + one question) |
| `src/sim/safety.ts` | Part 4.1 (ADR-06): `safetyLock` on the predicted path (30 m radius around people from the aim point and along the path, 80 m backstop), `segDist`, `bodyCentre`; reasons in words |
| `src/sim/detect.ts` | Part 4.2 (ADR-06): the shared detection model `detectRate` (sight with an optional view cone, scent) and `hearRate`; animals' `senseRate` calls it |
| `src/sim/watchers.ts` | Part 4.2: `WATCHER_SENSES` (spotter, dog, patrol, drone), `makeWatcher`, `stepWatchers` (paths, sweeps, leaky awareness → suspicious/seen/heard-shot events), Exposure (`addExposure`, `coolExposure`, `benchPaused` at 70) |
| `src/sim/bench.ts` | Bench state (`exposure`, `cases`), `standing` (conduct, recent violations, Exposure), `normalizeBench` |
| `tests/content.test.ts` | No gore assets or text in the build; no real firearm, optic or agency names |
| `src/sim/scene.ts` | Case scenes: `Prop` (snare, truck, tent, generator, floodlight, mast, bait, gate, carcass; disturbed, caught, plate, tagged, disabled, closed, camera, scale), `Person` (role, timed plan, doing, watcher), `stepPeople`, `PROP_SIZE`, `peopleNear` |
| `src/sim/evidence.ts` | Part 4.3: `photograph` (identifiability by pixels, plate from behind, actions not faces; logged, scale, undisturbed), `cameraCapture`, `tippedOff`, `evidenceScore` |
| `src/sim/interventions.ts` | Part 4.4: `shootProp` (lock first, unoccupied within 8 m, tag preferred, tyres only), `actAt` (free, camera, scale, close-gate), `signal` (rangers in 90 s), `truckStopped` |
| `src/sim/cases.ts` | Parts 4.5–4.6: `CaseDef` (setup, objectives, needs, fails, arrestAt), `SNARE_LINE` (4 cases), `CaseRun` (the LessonRun engine plus failure), `debrief`, `openCases` |
| `src/game/casefield.ts`, `src/render/caseprops.ts` | A case in the field: scene, people and watchers on the case clock (T ×6), photos (P), actions (E), tag round (U), signal (K), the lock on every shot (two predicted paths: to the target, and on to the ground), debrief; `CaseView` greybox props and faceless people. Debug `window.__ridgewatchCase` (`advance`, `photo`, `callRangers`, `setWatchersOff`, `ground`) |
| `src/sim/wildlife.ts`, `src/sim/predators.ts`, `src/render/wildlife.ts` (5.4–5.5) | Wolves (a pack on a 260 m patrol), bear, fox, hare, ducks: `spawnWild`, `stepWild` (flee via `detectRate`), `wolvesAt`, `hitWild`; grazers shift homes away from wolves and flee them (`Stimulus.predators`). `predators.ts`: livestock attacks, non-lethal tools, problem-animal permit, `indicators` (hares, foxes, waterfowl from habitat). A shot at wildlife is a protected-species break unless a permitted wolf. Season state holds `predators`, `wolvesTaken`, `permitWolves` (save v12) |
| `src/sim/weather.ts`, `src/sim/disease.ts` (5.6–5.7) | `makeWeather`, `forecast` (seeded by season), `weatherFor` (Hunt-panel `Conditions`): sight, hearing and scent multipliers (`Stimulus`/`Seen`), `cold` (sway in `stepBody`), `mvFactor` (cold rounds strike low; zero at 15 °C). Night: `cleanShotCheck` `nightOrder` allows boar, never deer. Valley `lighting: 'night'` and `sky` (rain/snow CSS overlay `#weather-fx`, snow line drops, fog); thermal optic = `drawThermal`: a grey matcap override, then `warm` groups white on top. `disease.ts`: `diseaseRisk`, `diseaseSeason` (samples, alert, orders sampling/ban, spread or burn-out), `applyDeaths`, `carcassesFor`; season holds `disease`, district `diseaseAlert` (−12 Health); carcasses reported with E (`diseaseCarcasses` in `main.ts`); boar sampled on recovery under an alert. Save v13 |
| `src/sim/cases.ts` arcs 2–3 (5.8–5.9) | `THE_BUYER` (buyer-1…4: Marsh Flats, Canyon Rim; two at night) and `CLEAN_NUMBERS` (clean-1…4; the finale in Winter Valley); `CaseDef.district`, `.night`; `openCases` runs all twelve in order. New props `raptor`, `boat` (outboard disabled like equipment), `crate`, `census-cam`, `plot`; new acts `lay-bait`, `load`, `move-camera`, `alter-plot`, `sell-tags`; role `trafficker`, `census officer`. `CaseView.peopleGroup` is warm in the thermal optic. `caseOrigin` keeps scenes on dry, flat ground (test in `caseorigin.test.ts`) |
| `src/sim/hide.ts`, `src/sim/observe.ts`, `src/render/hides.ts` (5.10) | `Hide` (`brush`, `high-seat`), `canBuildBrush` (two trees within 12 m), `cover(h, eye, speed, hour)` (sight and scent multipliers fed into `field.ts` `cover`; a quarter of the effect while moving), `highSeats(homes, from)`. Hunt `hideAction` (E: climb or leave a seat, build a brush hide in 20 s) and `lift` (`eyeHeight()`). `observe.ts`: `Journal` (photos, classes, best), `addOuting`, `classLabel`, 21 classes; hunt `observe` option turns the trigger into a camera (`photo` events). `content/gear.ts` `AMMO`/`withAmmo` (lead-free); season `raptors`, `leadShots`, `raptorSeason` (others' lead 0.35). Save v14 (`settings.ammo`, `journal`) |
| `src/sim/district.ts` (5.1–5.3) | `DISTRICTS`: Pine Ridge, Marsh Flats, Canyon Rim, Winter Valley, each with kind, seed, water level, look (ground colours, snow line, tree and grass factors, sky, water) and herd; `districtById`. `makeTerrain(seed, size, kind)` shapes ridge, marsh, canyon and winter ground; `tools/bake-district.ts` bakes all four; the service worker pre-caches them |
| `src/sim/replay.ts` | Part 2.8 (RW-45): `teachShot` re-flies the shot (clean and as broken) and returns the side and top traces, crosswind thirds, drop, hold used against the ideal hold, impact against the aim, trigger and timing grades |
| `src/ui/replay.ts` | `renderReplay`: the two SVG plots with wind arrows, and the table; no animal, no wound |
| `src/ui/sound.ts` (2.8) | `ambience(dt, {hour, wind, duck, pulse})`: wind bed, birds at dawn and dusk, crickets at night, heartbeat over 95 bpm, ducked by the scope and a held breath; `alarm(species, distance)`: bark or woof, delayed by distance |
| `tests/pacing.test.ts` | The five-minute rule: from the lookout (`lookout()` in `sim/terrain.ts`), an animal in glassing view within 5 minutes in 19 of 20 contract herds |
| `src/render/flags.ts` | Range wind flags, each reading the field at its own place every frame |
| Wind in the scene | `Valley.wind` (a gentle default, or the range's day) and `windTime`; the grass samples a 32×32 wind texture refreshed at 10 Hz around its focus (`Grass.setWind`); range shots fly through `wind.at(p, windTime + t)`; `?calm` in the address gives still air for tests |
| `src/render/targets.ts`, `src/render/reticle.ts` | Paper, steel and silhouette targets with holes, ring-and-swing and dust; true-mil reticle SVG |
| `src/render/valley.ts` (0.5.0) | Now the general field scene: options `terrain`, `start`, `keepOut`, `noWalk`, `onPrimary` (FIRE button on touch), `onFrame`, `hint`, `statsHidden`; `aimDir()` from the look angles; `viewOffset` for recoil and sway |
| `src/render/foliage.ts` additions | `Trees.blocksLine` (a crown across a line of sight), `Trees.clearNear` (hide trees around a spot, restorable) |

Run: `npm install`, `npm test`, `npm run build`, then `npm i --no-save playwright && CHROME_PATH=/opt/pw-browsers/chromium node e2e/smoke.mjs` (in the cloud container).

## 3. Next tasks

0. **French review (6.6, owner or a French-speaking tester):** play once in French and note any awkward wording (hunting terms: tourelle, anschuss, subadulte) and any English that still shows; add the lines to `FR` in `src/core/i18n.ts`.
0. **Quest mode on a real headset (6.4, owner):** open the deployed game in the Quest browser, press "Hunt in VR". Check 72 fps on Quest 2 and 3 (the probe cannot measure a headset), that the eye box feels right (lens 8 cm from the eye, 1.2 cm off-axis tolerance in `eyeBox`), that the rifle sits naturally in the hands (`RIFLE_OCULAR`, grip origin), and whether the 0.5 scope-sway factor (`xrSwayK`) should become a comfort setting.
1. **Gate 0 (owner, devices and testers):**
   - Phones: an iPhone 13-class phone at High in the greybox valley (the Samsung A54 already passes: 120 fps at 1×, 68 fps at 20×). PC at 20× with both scope types.
   - Readability: 7 more testers, on phones, at 12× (first PC result: both 75%, age 42%); record rows in `docs/spikes/spike-b-readability.md`. Then decide the reference range or magnification for the Phase 2 gate.
   - The ecology chart in `docs/spikes/spike-c-ecology.md`: understandable to a non-developer?
2. **Gate 1 (owner, playtest):** 8 PC testers on the range and Academy: fun score ≥ 4 of 5, and 6 of 8 can say why they missed; the range at 60 fps on a phone; install through Chrome on Windows, macOS and Linux (own window, offline, "Update ready" after a push, save kept). Feedback: a GitHub Issue per tester (a playtest issue template is still to add).
3. **Budget note:** High with the render-to-texture lens is at 87 / 90 draw calls with a herd in Pine Ridge; the next addition there needs a saving (e.g. merging tree cells on High).
4. **Known gaps in Phase 1** (for the playtest to judge, or Phase 2):
   - Sway is a smooth, regular pattern (little randomness): it may feel mechanical.
   - Mirage is a stylised overlay, not a distortion of the image; the second-focal-plane reticle has no 10× marker on the zoom readout.
   - Gamepad layout is fixed (only PC keys remap); gyro aim is untested on a real phone.
   - Sound has no wind or ambience yet; the range has no shot replay (Phase 2, after recovery rules).
   - Lessons 1–4 only; the Academy has no lessons on optics, mirage or the data book yet.
5. **Gate 2 (owner, playtest; vertical slice):**
   - 8 testers play one full contract on PC and on a phone; **6 of 8 start another one unprompted** (record it in the playtest issues).
   - The readability gate (90% species and sex, 75% age) in Pine Ridge with the herd.
   - Pacing: contracts take 8–15 minutes; something worth glassing within 5 minutes (`tests/pacing.test.ts` checks the herd and the terrain, but not the trees: confirm in play).
   - **Legal and content check:** names, shapes and the depiction of animals (no gore; reactions in words; the replay shows only lines and numbers).
6. **Follow-up (code):**
   - A shared shooter kit: `game/range.ts` and `game/hunt.ts` both run the body, trigger, recoil, dial and ballistics. Extract one `game/shooter.ts` before Phase 4 adds another mode.
   - Contracts come from two templates; Phase 3 makes them from the valley's cull plan (`sim/ecology.ts`).
   - Ambience is synthesised and simple (wind bed, birds, crickets, heartbeat, alarm calls); a sound pass can come with the Phase 3 weather.
   - Only the first shot on an animal has a replay (a finishing shot does not).
7. **Gate 3 (owner, playtest; comprehension):**
   - 80% of testers can explain why their valley grew or crashed, from the season report's cause lines.
   - A full season on a phone in under 45 minutes: three outings of 12 minutes at most, plus the board and the report. Time a real one.
   - The balance simulations run through the real game code: `tests/season.test.ts` (bots through the board, round trips) and `tests/census.test.ts` (bands contain the truth in at least 90% of seasons).
   - QR transfer of a valley between two real devices (the smoke test covers two browser contexts).
8. **Phase 3 follow-ups (code):**
   - Collared groups are booked as a count per species, not tied to a group in the scene; Phase 4 cases (missing animals) can name the group.
   - Pressure shifts wariness only; the PRD also wants animals' timing to shift (later feeding under pressure).
   - Predator tools and habitat tools from the PRD toolbox are not built yet.
9. **Gate 4 (owner, playtest; justice):** testers rate "justice felt earned" at 4 of 5; nobody describes the missions as "shooting people"; the safety-lock test passes (`tests/safety.test.ts`, 10,000 scenes, in CI).
10. **Phase 4 follow-ups (code):** arcs 2 and 3 (The Buyer, Clean Numbers) need Marsh Flats, Canyon Rim and Winter Valley (Phase 5); shell casings left behind do not raise Exposure yet; people walk in straight lines (no paths around obstacles); the rangers' arrival is a simple walk-in.
11. **Then Phase 5** (breadth, from 0.23.0), once Gate 4 passes or the owner decides to go on.

### Spike A findings (0.2.0, headless, exact draw calls and triangles)

| Tier | Scope off | 20× fov | 20× rtt | Budget |
| --- | --- | --- | --- | --- |
| Ultra (desktop) | 66 / 441k | 26 / 303k | 77 / 368k | 250 / 1.5M |
| High (phone) | 68 / 263k | 26 / 242k | 78 / 276k | 90 / 350k |
| Low (phone) | 39 / 97k | 15 / 104k | not offered | 60 / 150k |

Real devices (frame rate is only meaningful here):

| Date | Device | Tier | View | fps | Draw calls | Triangles | Scale |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-11-29 | Owner's old PC | Ultra | Scope off | 60 (16.7 ms, display limit) | 67 / 250 | 485k / 1.5M | 1.00 |
| 2026-11-29 | Samsung A54 (mid-range Android), portrait | High | Scope off | 120 (8.3 ms) | 39 / 90 | 228k / 350k | 1.00 (px 2.0) |
| 2026-11-29 | Samsung A54, portrait | High | 20× fov | 68 (14.8 ms) | 19 / 90 | 179k / 350k | 1.00 (px 2.0) |

The mid-range Android passes the 60 fps gate at 1× and 20×. Still needed: an iPhone 13-class phone at High, and the PC at 20× (both scope types).

What it took (see ADR-02): separate detail per pass for the lens and the world behind it; box-versus-view culling for terrain chunks and tree cells; trees grouped in cells; Low stops at 8 m terrain cells and a 1,300 m view.

Known gaps in the spike: no shadows; trees have no impostors (cones are cheap enough so far); the lookout start can be in a wood; grass on steep slopes is hidden by a slope test only; terrain build takes about 0.4 s on desktop (more on phones) at entry.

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
