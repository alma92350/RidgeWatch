# Ridgewatch: phased development plan

Nov 29, 2026 · Draft v1 · Companion to [`PRD.md`](PRD.md) (requirement IDs RW-xx) · Written from two points of view: **system architecture** (what to build, in what order, so that nothing must be rebuilt) and **game experience** (what the player must feel at the end of each phase, and how we prove it without a server).

## 1. Principles

1. **Feel first, breadth last.** The shot is the product. Phases 1 and 2 get one rifle, one valley and two species to "I want another go" before anything wide is built. Content added before the feel is right is content rebuilt.
2. **Retire the biggest risks first.** Phase 0 is a set of throwaway spikes on the four risks that could kill the project: phone performance at 20× zoom, animal readability at 400 m, an ecology model that is stable and readable, and a smooth install through Chrome on PC.
3. **Simulation before presentation.** Every system lands as pure, seeded TypeScript with tests (`src/sim/`, `src/body/`), then gets its rendering and UI. This is what made Sixth Sky fast: the tests fly what the player plays.
4. **Always playable and installable.** Every merged pull request deploys to GitHub Pages, and the installed Chrome app picks it up through "Update ready", as in Sixth Sky. Each PR bumps the minor version and adds a `CHANGELOG.md` entry.
5. **One PR = one part.** Parts are sized for one or two working sessions, as in Sixth Sky's handoff. Each one is listed below with its version, its RW-IDs and a done-when check.
6. **Gates are real.** A phase ends only when its gate passes. If a gate fails, the next phase does not start; we tune or cut instead.

## 2. Architecture

### 2.1 Layers

```mermaid
flowchart TB
  subgraph Content["content/ (data only)"]
    GEAR[gear, species, cases, text]
  end
  subgraph Sim["sim/ + body/ (pure, deterministic, no DOM)"]
    BAL[ballistics] --- WIND[wind] --- SHOT[shot + safety lock]
    BODY[shooter body] --- ANI[animals + awareness]
    ECO[ecology + plan + census] --- CASES[cases + watchers + evidence]
  end
  subgraph Game["game/ (session and mode state machines)"]
    SESSION[contract / season / case / academy / co-op sessions]
  end
  subgraph Present["presentation (render/, audio/, ui/)"]
    REND[terrain, foliage, animals, scope, sky] --- AUD[synth audio] --- HUD[HUD, boards, data book]
    INPUT[input: mouse, keys, pad, touch, gyro, XR]
  end
  subgraph Platform["platform (core/, net/, ui/install, ui/updater)"]
    SAVE[saves + migrations] --- STORE[guarded storage, IndexedDB]
    NET[WebRTC co-op] --- UPD[install prompt, updates: version.json]
  end
  Content --> Sim --> Game --> Present
  Present -- Commands --> Game
  Game <--> Platform
```

- **Rule:** dependencies point one way only (content → sim → game → presentation). `sim/` never imports from `render/`, `ui/` or `core/`.
- **Inputs are Commands.** Input becomes a `Command` per tick (stance, aim delta, trigger pressure, breath, dial, call), as in Sixth Sky's `Command`. The same Commands come from the player, from scripted test players, from the AI spotter and from the co-op link.
- **Outputs are events plus state.** The simulation emits events (shot, impact, reaction, alarm, violation, evidence logged). Presentation reads state and events and never writes into the simulation.

### 2.2 Time scales

| Clock | Rate | What runs | Where |
| --- | --- | --- | --- |
| Frame | Display rate (60–144, 72–90 in VR) | Rendering, interpolation, audio mixing, HUD | Main thread |
| Fixed step | 120 Hz | Bullet flight, shooter body, trigger, recoil, camera sway | Main thread, deterministic |
| Scene tick | 10 Hz | Animal awareness, group behaviour, watchers, wind-field update and wind texture | Main thread (moved to a Worker if profiling demands it) |
| Contract | One play session | Detailed animals drawn from the district counts; pressure and disturbance accumulate | Game layer |
| Season | Between contracts | Abstract ecology: births, condition, impact, habitat, predators, disease, census estimate | Worker (so the menu never stalls); also headless in Node |

**Reconciliation** is the one place where the detailed and abstract worlds meet. It has to be specified exactly in Phase 3 (ADR-04):

- At contract start, `spawnScene(district, seed)` draws individuals from the counts.
- At contract end, `reconcile(scene)` returns the counts with every animal removed, darted, relocated or collared subtracted, and adds the disturbance to the district's pressure.

### 2.3 Determinism contract

- **Random streams.** One seeded RNG per subsystem (`wind`, `animals`, `ecology`, `census`, `cases`, `ballistics`), each derived from the session seed with a fixed label. Adding a feature to one subsystem then never shifts another subsystem's sequence, which keeps old replays and balance results valid.
- **Repeatable maths.** Fixed timesteps only, and no `Date.now()` or `Math.random` in `sim/`. Order-sensitive floating-point loops (sums over animals) iterate in a stable order.
- **A replay is seed plus inputs.** A shot replay stores the seed, the start state and the Command stream, so it stays small enough to store and share.

### 2.4 Data and saves

```text
SaveData (SAVE_VERSION n, migrations n-1 → n, tested)
├─ profile: name, conduct score, rank, settings, assist tier
├─ dataBook: zeros, cold-bore offsets, observed corrections
├─ gear: owned sidegrades, loadout
├─ districts[id]: seed, season, counts[species][sex][ageClass], habitat H, impact, pressure, disease state, census history
├─ cases[id]: state, evidence log, exposure
└─ academy, unlocks, stats
```

| Concern | Rule |
| --- | --- |
| Size | Target under 16 KB compressed, so a whole valley still fits a QR transfer (Sixth Sky's `savecode.ts`) |
| Browser | Guarded `localStorage`; replays in IndexedDB |

### 2.5 Distribution: a browser game, installed through Chrome

```mermaid
flowchart LR
  PR[Pull request] --> CI[CI: test, build, perf probe, headless sims, smoke test]
  CI -->|merge to main| PAGES[deploy.yml → gh-pages<br/>alma92350.github.io/RidgeWatch]
  PAGES --> TAB[Play in any browser tab]
  PAGES --> PWA[Chrome / Edge: Install app]
  PWA --> UPD[version.json → Update ready]
```

- Exactly Sixth Sky's model (RW-21, RW-52). The game is static files on GitHub Pages. On PC, Chrome's (or Edge's) **Install app**, from the game's menu button or the address bar, turns it into an app with its own window and a Start-menu or dock entry. On phones, it is Add to Home Screen.
- The service worker caches the game and the district packs for offline play. `version.json` drives the "Update ready" banner, which reloads only in the menu.
- Installed-app details to get right:
  - the `display: standalone`/`fullscreen` manifest with icons;
  - pointer lock and fullscreen inside the installed window;
  - `navigator.storage.persist()`, so installed saves are kept;
  - an Install button shown only when `beforeinstallprompt` fires (Sixth Sky's `install.ts`).
- No installers, no desktop wrappers, no store builds.

### 2.6 Architecture decisions to record (ADRs, in `docs/adr/`)

| ADR | Decision | Decide in |
| --- | --- | --- |
| ADR-01 | Renderer: three.js `WebGLRenderer` now, a WebGPU path behind a flag later (same as Sixth Sky) | Phase 0 |
| ADR-02 | Scope: one module, two backends (field-of-view, render-to-texture); per-tier lens resolution | Phase 0 (spike) |
| ADR-03 | Animal data layout: plain typed arrays per species, not an entity-component framework (60 detailed animals; thousands abstract) | Phase 2 |
| ADR-04 | Scene ↔ district reconciliation contract | Phase 3 |
| ADR-05 | Ecology runs in a Worker between contracts; one function signature for Worker, Node and tests | Phase 3 |
| ADR-06 | Person-safety lock on the predicted path (30 m radius, 80 m backstop) and one shared detection model for animals and watchers | Phase 4 |
| ADR-07 | Shared code with Sixth Sky: copy and diverge (default), or a shared package | Phase 5 review |
| ADR-08 | Co-op authority: host-authoritative snapshots at 30 Hz; the shooter's own scope runs locally and the shot is confirmed by the host | Phase 6 |

## 3. Experience design method

Each phase has an **experience goal**: one sentence a playtester should be able to say. Because there is no telemetry, we prove it in four ways:

- **Playtests.**
  - Small recruited groups, 5–8 people per gate, PC first, then phone.
  - A fixed script: a 10-minute task, then 5 questions, then a 1–5 fun score.
  - Feedback arrives as a GitHub Issue from a playtest template (`.github/ISSUE_TEMPLATE/playtest.md`), so it lands next to the code.
- **Opt-in stats file.** The game can export a small JSON file of session stats with no personal data:
  - time to first shot decision;
  - shots taken and passed up;
  - clean-shot checks passed;
  - wounds and follow-ups;
  - deaths of the save (licence suspensions).

  Testers attach it to their Issue.
- **Scripted players in CI.** Each experience rule that can be measured is a test, for example "a downwind stalk reaches 150 m on 80% of seeds".
- **The five-minute rule.** Within 5 minutes of starting any contract, the player has had something worth glassing and a meaningful decision to make, which may be to pass up a shot.

**Experience pacing targets (from Phase 2 on):**

| Moment | Target |
| --- | --- |
| Start to first glassing contact | ≤ 2 min |
| First contact to first decision | 1–4 min |
| Shot to knowing the result (follow-through, call) | ≤ 3 s |
| Wounding to resolution (follow-up) | 2–5 min, never a chore |
| Contract length | 8–15 min |
| Season length | 30–45 min |

## 4. The phases

Effort is in parts (PRs). Durations assume one lead developer working with Claude, plus contract help for animal models and sound from Phase 2. They are estimates, measured against Sixth Sky's pace, and are re-planned at each gate.

```mermaid
flowchart LR
  P0["Phase 0<br/>Foundations + spikes<br/>~2 weeks"] --> P1["Phase 1<br/>The shot<br/>~4 weeks"]
  P1 --> P2["Phase 2<br/>Living valley<br/>~6 weeks"]
  P2 --> P3["Phase 3<br/>Seasons<br/>~5 weeks"]
  P3 --> P4["Phase 4<br/>Quiet Bench<br/>~5 weeks"]
  P4 --> P5["Phase 5<br/>Breadth<br/>~8 weeks"]
  P5 --> P6["Phase 6<br/>Together + VR<br/>~6 weeks"]
  P6 --> P7["Phase 7<br/>Beta → 1.0<br/>~6 weeks"]
```

Total: about 42 weeks. Starting December 2026, version 1.0 lands around Q4 2027.

---

### Phase 0: Foundations and risk spikes (0.1.0 – 0.4.0)

**Experience goal:** none for players yet. The team's goal is "we know the four big risks can be beaten".

| Part | Version | Scope | RW | Done when |
| --- | --- | --- | --- | --- |
| 0.1 | 0.1.0 | Repo from the Sixth Sky template: Vite + TS strict + three.js, Vitest, CI, `deploy.yml`, service worker, manifest, `version.json`, guarded storage, `SAVE_VERSION 1`, export/import, menu with version | RW-20, RW-21, RW-52 | Live on GitHub Pages; **installs on PC from Chrome/Edge**, opens offline in its own window, shows "Update ready" after a push |
| 0.2 | 0.2.0 | **Spike A, scope and terrain on a phone:** greybox 2×2 km heightmap with chunks, instanced placeholder trees and grass, both scope backends, zoom-aware LOD, perf probe with per-tier budgets | RW-46, RW-47, RW-48 | Phone-high device at 60 fps at 1× and 20×, within the draw-call budget; probe in CI |
| 0.3 | 0.4.0 | **Spike B, readability:** greybox deer and boar (sex/age silhouettes, rim light) at 400 m, 12×, dawn light, on a phone | RW-09 | 8 testers name species and sex correctly ≥ 85% (Phase 2 gate is 90%) |
| 0.4 | 0.3.0 | **Spike C, ecology headless:** `ecology.ts` v0 (classes, K, impact, condition, boar sounders), bots (planned, wrong plan, none, overkill) in Node; no graphics | RW-06 | The planned, no-management and overkill tests pass on 1,000 seeds; a one-page chart of a valley over 50 seasons is understandable to a non-developer |

**Status (2026-11-29):** all four parts built (0.1.0–0.4.0); the gate waits on real-device measurements and the readability testers.

**Gate 0:** the game installs on PC through Chrome, all three spikes meet their numbers, and ADR-01 and ADR-02 are written. If spike A fails, the art direction and budgets are revised before Phase 1. If spike C fails, the model is simplified before any UI is built on it.

**Risks retired:** phone performance at zoom, readability, ecology viability, the GitHub install path.

---

### Phase 1: The shot (0.5.0 – 0.11.0)

**Experience goal:** "Every shot was my fault, good or bad, and I could see why."

| Part | Version | Scope | RW | Done when |
| --- | --- | --- | --- | --- |
| 1.1 | 0.5.0 | `ballistics.ts` (gravity, drag, spin drift, angle, cold bore), range cards, zeroing; a range with paper and steel-plate targets | RW-02, RW-29 | Range-card match within 1%; replay of a shot from its seed is bit-identical |
| 1.2 | 0.6.0 | `wind.ts`: three zones, gust fronts, thermals; wind texture driving grass and flags; the visual-match test | RW-03 | Bend matches sim within 10°; a tester can tell a gust front coming |
| 1.3 | 0.7.0 | `shooter.ts`: breath cycle, natural pause, held breath, pulse, stress, fatigue; positions and supports with natural-point-of-aim drift | RW-04, RW-24 | Group size orders correctly: bipod prone < pack prone < sitting < sticks < standing |
| 1.4 | 0.8.0 | Trigger squeeze, recoil and settle, follow-through, impact visibility, time of flight; sound (synthesised shot, echo, impact delay); haptics | RW-25, RW-26 | Jerk test shifts the group by a known amount; a held follow-through always shows the impact |
| 1.5 | 0.9.0 | Optics: magnification, focus/parallax dial, mirage gated by focus, first/second focal plane, holds and dials, data book | RW-28, RW-29 | Academy can teach every optic feature; data book fills with real observed corrections |
| 1.6 | 0.10.0 | Controls: PC (lead; remappable), gamepad, touch + gyro; assist tiers Guided/Standard/Purist | RW-15, RW-16, RW-44 | Smoke test drives a range session on desktop and phone profiles |
| 1.7 | 0.11.0 | **Installed-app polish:** Install button in the menu, fullscreen and pointer lock in the installed window, persistent-storage request, export reminder; Academy lessons 1–4 (zero, positions, trigger, wind) | RW-52, RW-20, RW-14 | A tester installs through Chrome on Windows and macOS, plays offline, gets "Update ready" after the next push and keeps the save |

**Status (2026-11-29):** all seven parts built and merged (0.5.0–0.11.0). The gate waits on the PC playtest (fun score, understanding misses), a 60 fps range on a phone, and the Chrome install checked on Windows, macOS and Linux.

**Gate 1 (fun):** PC playtest gives the range a **fun score of 4 of 5**, and 6 of 8 testers say they understood why they missed. The phone runs the range at 60 fps. The Chrome install works on Windows, macOS and Linux.

**Risks retired:** "the shooting is not fun", the installed-app experience on PC.

---

### Phase 2: A living valley, the vertical slice (0.12.0 – 0.19.0)

**Experience goal:** "I spent ten minutes reading the valley, and when I finally took the shot, it mattered."

| Part | Version | Scope | RW | Done when |
| --- | --- | --- | --- | --- |
| 2.1 | 0.12.0 | Pine Ridge art pass: baked terrain (`tools/bake-district.ts` in CI), splat materials, tree impostors, grass tiers, sky, fog and mist, water | RW-46, RW-50 | First playable ≤ 25 MB; within budgets on all tiers |
| 2.2 | 0.13.0 | Animal rendering: skinned near, vertex-animation middle, impostors far; clips; ID cues; ADR-03 | RW-49, RW-09 | 60 animals ≤ 12 draw calls; **readability gate 90% / 75%** |
| 2.3 | 0.14.0 | `animal.ts`: awareness (sight, sound, scent, per species), five states, groups with sentinel and lead female, routines by time of day | RW-05 | Downwind / upwind stalking tests pass |
| 2.4 | 0.15.0 | Glassing with binoculars, field sign layer, cross-species alarm birds, scent cone | RW-30 | A tester finds a bedded group from sign alone |
| 2.5 | 0.16.0 | Clean-shot check (range, posture, overlap, backstop/skyline, light, moving), hit reactions, no hit marker; mark, wait, follow, strike-site inspection, tracking-dog call, humane finish | RW-08, RW-27 | Every shot outcome resolves; wounding takes 2–5 minutes, never a chore |
| 2.6 | 0.17.0 | Conduct score (passed shots, honest reports, orphaned young), protected classes (lead sow, sows with young), recover/tag/inspect checklist | RW-32, RW-34, RW-39 | Scripted players hit each conduct rule |
| 2.7 | 0.18.0 | **Contract mode**: a deer or boar contract from a simple plan, with briefing, result screen and conduct report; contract saves | RW-07 (partial) | A full contract on PC and phone, 8–15 minutes |
| 2.8 | 0.19.0 | Polish pass: audio ambience by time of day, the "moment after", shot replay after recovery, the five-minute rule tuned | RW-45 | Pacing targets met in playtest |

**Delivery (2026-11-30):** the eight parts ship as five pull requests: 2.1 (0.12.0), 2.2 + 2.3 (0.13.0), 2.4 + 2.5 (0.14.0), 2.6 + 2.7 (0.15.0), 2.8 (0.16.0). Phase 3 starts at 0.17.0. Status: all eight parts built (2.8 in 0.16.0); Gate 2 waits on the playtest.

**Gate 2 (vertical slice):** testers play one full contract on PC and on a phone, and **6 of 8 start another one unprompted**. The readability gate passes, and pacing targets are met. A **legal and content check** covers names, shapes and the depiction of animals.

**Risks retired:** "the valley is empty or confusing", "follow-up is a chore", animals that cannot be read.

---

### Phase 3: Seasons and management (0.20.0 – 0.25.0)

**Experience goal:** "I can see what I did to this valley, and I know why it changed."

| Part | Version | Scope | RW | Done when |
| --- | --- | --- | --- | --- |
| 3.1 | 0.20.0 | Reconciliation (ADR-04), ecology in a Worker (ADR-05), season clock; pressure memory | RW-06, RW-35 | Scene ↔ counts round-trip tests; menu never stalls |
| 3.2 | 0.21.0 | Cull plan board by sex and age class, closed periods, forecasts, violations, suspension | RW-07 | Wrong-plan and overkill tests pass through the board |
| 3.3 | 0.22.0 | Census as estimates (transects, dung counts, cameras, returns), confidence bands, browse-impact plots | RW-33 | Bands contain the truth ≥ 90% |
| 3.4 | 0.23.0 | Health Index with cause lines; season report screen with the valley map over time | RW-06 | 80% of testers explain why their valley changed |
| 3.5 | 0.24.0 | Toolbox: relocation, fertility, tag and collar (dart rifle Wren, vet, cost, overheating risk) | RW-10 | Invasive animals cannot be relocated; collars reveal missing animals |
| 3.6 | 0.25.0 | Season mode end-to-end; Academy lessons on cull plans and how the valley works; save migrations for districts | RW-13 (partial), RW-14, RW-20 | A full season on a phone in under 45 minutes; QR transfer of the valley works |

**Delivery (2026-12-01):** the six parts ship as three pull requests: 3.1 + 3.2 (0.18.0), 3.3 + 3.4 (0.19.0), 3.5 + 3.6 (0.20.0). Phase 4 starts at 0.21.0. (0.17.0 was a phone layout pass.) Status: all six parts built (0.18.0–0.20.0); Gate 3 waits on the playtest.

**Gate 3 (comprehension):** 80% of testers can explain why their valley grew or crashed. The balance simulations pass through the real game code, and a season completes on a phone in under 45 minutes.

**Risks retired:** opaque ecology, the scene/season split.

---

### Phase 4: The Quiet Bench (0.26.0 – 0.31.0)

**Experience goal:** "I didn't fire at anyone, and I still brought them down."

| Part | Version | Scope | RW | Done when |
| --- | --- | --- | --- | --- |
| 4.1 | 0.26.0 | Person-safety lock (aim point, path, safety radius, backstop) with explanations; no-gore asset test | RW-22, RW-41 | 10,000 randomised scenes: zero unsafe shots allowed |
| 4.2 | 0.27.0 | `watchers.ts`: spotters, dogs, patrols, drones on the shared detection model; Exposure | RW-12 | Watchers detect by the same rules as animals |
| 4.3 | 0.28.0 | Evidence: spotting-scope photography scored on identifiability, time, position, scale and an undisturbed scene; chain of custody; camera traps on snares | RW-40 | Disturbing a scene weakens the case in tests |
| 4.4 | 0.29.0 | Interventions: tag round, safe disabling, rescue, block, signal; handoff scene at a distance | RW-11, RW-41 | Each intervention passes the safety lock |
| 4.5 | 0.30.0 | `cases.ts` on the `Lesson` engine; evidence board; case opening from field clues and ecology anomalies | RW-11 | Clues and anomalies open cases |
| 4.6 | 0.31.0 | **Arc 1, The Snare Line** (4 cases) | RW-13 (partial) | Each case passes its scripted completion and failure tests |

**Delivery (2026-12-01):** the six parts ship as two pull requests: 4.1 + 4.2 (0.21.0), and 4.3–4.6 together (0.22.0), so evidence and interventions ship with the cases that use them. Phase 5 starts at 0.23.0. Status: all six parts built; Gate 4 waits on the playtest.

**Gate 4 (justice):** testers rate "justice felt earned" at 4 of 5, nobody describes the missions as "shooting people", and the safety-lock test passes.

**Risks retired:** the "vigilante" reading, unsafe disabling shots.

---

### Phase 5: Breadth (0.32.0 – 0.41.0)

**Experience goal:** "Every valley plays differently, and the story ties them together."

| Part | Scope | RW |
| --- | --- | --- |
| 5.1–5.3 | Marsh Flats, Canyon Rim, Winter Valley district packs (≤ 8 MB each, KTX2 + meshopt, offline cache) | RW-50 |
| 5.4 | Wolves and the landscape of fear; predator tools; problem-animal permits | RW-36 |
| 5.5 | Bear, fox, hare, waterfowl (census and protection roles) | RW-37 |
| 5.6 | Fictional notifiable disease: reporting, sampling, special orders | RW-34 |
| 5.7 | Weather, night work with the thermal / low-light optic, rain and snow | RW-51 |
| 5.8 | Arc 2, **The Buyer** (4 cases) | RW-13 |
| 5.9 | Arc 3, **Clean Numbers** (4 cases), the census conspiracy | RW-13 |
| 5.10 | Observation mode; hides; lead-free ammunition sidegrade | RW-19, RW-31, RW-38 |

**Delivery (2026-12-04):** five pull requests: 5.1–5.3 (0.30.0), 5.4 + 5.5 (0.31.0), 5.6 + 5.7 (0.32.0), 5.8 + 5.9 (0.33.0), 5.10 (0.34.0). District packs are procedural heightmaps baked at build time (about 0.5 MB each), so KTX2 and meshopt are not needed yet. Status: all ten parts built (0.30.0–0.34.0); Gate 5 waits on the playtest and on per-district budget checks on real devices (the emulated perf probe passes).

**Gate 5 (content complete):** all P0 requirements are playable, every acceptance simulation passes, and the predator cascade test passes. Each district pack stays within its budget.

---

### Phase 6: Together and VR (0.42.0 – 0.47.0)

**Experience goal:** "Calling the wind for a friend is as tense as taking the shot."

| Part | Scope | RW |
| --- | --- | --- |
| 6.1 | Co-op pairing (Sixth Sky `net/`), host-authoritative session (ADR-08) | RW-17 |
| 6.2 | Spotter role, call wheel, pin caret, impact calls; optional voice | RW-42 |
| 6.3 | AI spotter with a reliability setting for solo play | RW-43 |
| 6.4 | Quest mode: two-handed rifle, rest on cover, lift-to-eye scope (512²/768² lens), teleport, comfort presets; IWER test | RW-16 |
| 6.5 | Daily Contract from a date seed; shareable result code with the assist tier | RW-18 |
| 6.6 | French; subtitles; accessibility audit fixes | RW-23 |

**Delivery (2026-12-04):** five pull requests: 6.1 + 6.2 (0.36.0), 6.3 (0.37.0), 6.4 (0.38.0), 6.5 (0.39.0), 6.6 (0.40.0). Snapshots run at 10 Hz, the herd's own step rate (ADR-08). Status: all six parts built (0.36.0–0.40.0). French covers menus, HUD, calls and captions; long narration waits for the beta (Phase 7). Gate 6 waits on network tests, a real Quest 2 and a co-op playtest. The Daily Contract seeds from the UTC date; its code carries a typo check, not a seal (no server). Quest mode is checked on an emulated Quest 3 (IWER); 72 fps on real Quest 2 and 3 headsets is still to measure.

**Gate 6:**

- Co-op connects on 80% or more of tested home networks.
- The Quest 2 runs a steady 72 fps.
- In a co-op playtest the spotter's fun score is at least 4 of 5.

---

### Phase 7: Beta and 1.0 (0.48.0 → 1.0.0)

**Experience goal:** "It feels finished, and I'd recommend it."

1. **Open beta.**
   - The public GitHub Pages build carries a "Beta" label in the menu.
   - A pinned GitHub Discussion collects feedback, using the playtest Issue template.
2. **Balance pass.** Tuning comes from the headless simulations plus beta stats files.
3. **Polish.**
   - Audio mix.
   - Visual pass per district.
   - Load times: first playable under 10 seconds on 4G.
   - Lighthouse PWA checks.
4. **Accessibility and comfort audit**, on PC, phone and Quest.
5. **Release 1.0.0.**
   - Version 1.0.0 deploys to GitHub Pages; installed apps update through "Update ready".
   - The README gets install instructions for Chrome on PC and for phones.
   - A short trailer, captured from the game.

**Delivery (2026-12-04):** five pull requests: 7.1 open beta (0.41.0), 7.2 balance tooling (0.42.0), 7.3 polish and load times (0.43.0), 7.4 accessibility and comfort (0.44.0), 7.5 release preparation (0.45.0: the migration matrix, README, trailer capture). The 1.0.0 version bump itself waits for the beta's feedback and Gate 7, and is the owner's call. Status: 7.1–7.5 built (0.45.0); the release checklist is `docs/ACCEPTANCE.md`. 1.0.0 waits for the beta and Gate 7.

**Gate 7 (release):**

- No blocker bugs.
- The save survives every migration path, in every supported browser and in the installed app.
- Every acceptance test in the PRD passes.

## 5. Cross-cutting tracks

| Track | Phase 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Performance budgets in CI | Probe + tiers | Range | Valley | Worker | Cases | Packs | VR | Final |
| Install through Chrome | PWA install | Installed-app polish | ✓ | ✓ | ✓ | Packs cached offline | ✓ | Lighthouse PWA checks |
| Audio | — | Shot, echo, breath | Ambience, animals | Season report | Watchers, tension | Weather, night | Voice option | Mix |
| Accessibility | — | Remap, assist tiers | Colour-free cues | Board readability | — | — | Subtitles, French | Audit |
| Saves | v1 | Data book | Contracts | Districts, QR | Cases | Packs | Co-op results | All migrations |
| Playtests | Spikes A, B | Fun gate | Vertical slice | Comprehension | Justice | Content | Co-op, VR | Beta |

## 6. Risk burn-down

| Risk (from PRD) | Retired by | When |
| --- | --- | --- |
| Phone performance at 20× zoom | Spike A + budgets in CI | Phase 0 |
| Animals unreadable at 400 m | Spike B, then the readability gate | Phase 0 → 2 |
| Ecology unstable or opaque | Spike C, then the comprehension gate | Phase 0 → 3 |
| PC install through Chrome | Part 0.1, then installed-app polish (1.7) | Phase 0 → 1 |
| Shooting not fun | Fun gate | Phase 1 |
| Follow-up is a chore | Pacing targets | Phase 2 |
| Vigilante reading, unsafe disabling | Safety lock test, justice gate | Phase 4 |
| Depth overwhelms touch players | Assist tiers + AI spotter | Phase 1 → 6 |
| P2P fails on strict networks | Connection test; solo AI spotter as fallback | Phase 6 |
| VR comfort | Stationary design, teleport, comfort presets, 72 fps gate | Phase 6 |

## 7. Team and tooling

- **Lead developer working with Claude.** Each session starts from `docs/HANDOFF.md` and ends by updating it, as in Sixth Sky.
- **Contract help:**
  - an animal 3D modeller and animator from Phase 2 (generic, invented shapes);
  - a sound designer for the Phase 2 and Phase 7 mix;
  - 5–8 recruited playtesters for each gate.
- **CI jobs:**
  - **every PR:** unit tests, build, the perf probe, a short headless-sim run (100 seeds) and the smoke test;
  - **merge to `main`:** deploy to Pages;
  - **weekly schedule:** the full 1,000-seed simulation suite.

  GitHub Actions does all of this, with no server.
- **The repo is the record:**
  - `docs/PRD.md` (design);
  - `docs/DEVELOPMENT-PLAN.md` (this plan);
  - `docs/adr/` (decisions);
  - `docs/HANDOFF.md` (state);
  - `docs/reviews/` (expert reviews);
  - GitHub Issues (playtest feedback, bugs).
