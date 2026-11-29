# PRD — Ridgewatch: First-Person Wildlife Marksman Game

Nov 29, 2026 · Status: Draft v0.1 · Working title (changeable in one file) · Sister project of [Sixth Sky](https://github.com/alma92350/SixthSky) and [IronVanguard](https://github.com/alma92350/IronVanguard)

## Overview

Ridgewatch is a first-person, scope-only sniper game that runs in a web browser, with no installation and no game server. The player is a licensed management marksman for a fictional wildlife conservancy in **Alder Reach**, a mountain-and-marsh region. The job has two halves that feed each other:

1. **Population control.** Keep each valley's animal populations in balance: remove the overpopulated and the invasive, protect the rare, and never waste a shot. The land is a living simulation, so a bad season shows up on the map for years.
2. **Quiet justice.** Clues found in the field open secret **case files** run by an off-book oversight cell called **the Quiet Bench**. These missions stop poachers, traffickers and a corrupt census clerk without ever aiming at a person. The scope is a tool for watching, proving and disabling. Justice is served by the evidence you hand over.

**Elevator pitch.** "A sniper game where the best shot is the one you don't take." Long, tense minutes of reading wind, light and animal behaviour, broken by one decision that matters, felt through the shooter's own pulse.

### Design pillars

1. **One shot, one decision.** Slow, deliberate, first-person only. The camera never leaves the shooter's eye or scope. Breath, pulse, fatigue and wind are the interface.
2. **Information is the weapon.** The same idea as Sixth Sky's sensor war: animals notice you gradually (sight, sound, scent), and you win by seeing first, staying hidden and choosing the moment.
3. **The land answers back.** Populations, habitat and predators are a deterministic simulation. Every shot, relocation or missed cull changes the next season.
4. **Justice is quiet.** Secret missions use evidence, timing and disabling shots. Humans are never targetable. The reward is an arrest handed to others, not a kill.
5. **Plausible, not real.** Gameplay numbers, invented gear names, a fictional region. Never a real-world hunting guide.

### Target audience and platforms

| Segment | Profile | What they need |
| --- | --- | --- |
| Patient shooter fans | Play Sniper Elite, theHunter, Hunt-style games | Satisfying ballistics, wind reading, stealth |
| Management / ecology fans | Play sim and city-builder games | A world that reacts to their decisions |
| VR owners | Quest players | Raising a real scope to the eye; low motion sickness because the player is mostly still |
| Mobile players | 5–10 minute sessions on a phone | Touch + gyro fine aim, short contracts, readable scope |

Platforms follow Sixth Sky: **one browser game, no backend.** Static HTML/JavaScript, hosted on GitHub Pages, installable (PWA), offline after the first visit, self-updating, progress in browser storage with file export and QR transfer. PC (mouse/keyboard, gamepad), phone (touch + gyro), and Meta Quest through WebXR. Rating target: **PEGI 12 / ESRB T** (no gore, no human harm, animals fall without blood spray).

### Out of scope for v1

- Any backend: accounts, matchmaking, cloud saves, global leaderboards, analytics
- Aiming at or harming people, in any mode
- Dangerous-game trophy hunting and any trophy or "score by kill count" mechanic
- Real species-protection law, real agencies, real places, real weapons or manufacturers
- Open-world driving, base building, an arms economy

## Inspiration and reuse

What each reference game gives this one. The code is the owner's, so reuse means copy-and-adapt, not a dependency.

| Reference | What it already solved | Used in Ridgewatch for |
| --- | --- | --- |
| IronVanguard | Zoom sight rendered to a texture (`scopeMesh`), controller haptics (`buzz`), touch sticks + drag-look, synthesised sound (`synth`), grab/zoom by grip in VR, installable offline PWA | The rifle scope, heartbeat haptics, touch layout, procedural audio, VR "lift the rifle to the eye" |
| IronVanguard | Waves, crates, simple enemy tanks | Not reused (Ridgewatch is not wave-based); its single-file layout is replaced by SixthSky's module layout |
| Sixth Sky `src/sim/sensors.ts` | Gradual detection: none, suspected, tracked, weapons quality, with memory | Animal awareness: unaware, curious, alert, spooked, panic; the player's signature (sound, glint, scent) |
| Sixth Sky `src/flight/pilot.ts` | Pilot body model: strain, fatigue, G-LOC, vision effects | Shooter body model: pulse, breath hold, fatigue, scope sway, tunnel vision after a long hold |
| Sixth Sky `src/sim/rng.ts`, pure `src/sim/` | Seeded deterministic simulation, no DOM, runs in tests and Workers | Ballistics, ecology, animal AI, wind, cases; headless balance runs |
| Sixth Sky `src/sim/academy.ts`, `campaign.ts` | `Lesson` / `LessonRun`: setup, ordered steps, failure rules, radio lines | Range lessons, contracts and Quiet Bench cases share this step engine |
| Sixth Sky `src/net/`, `src/core/codec.ts` | WebRTC pairing by invite code or QR, host-authoritative snapshots | Co-op spotter + shooter |
| Sixth Sky `src/core/save.ts`, `savecode.ts` | `SAVE_VERSION`, migrations, export/import, QR transfer | Saves; a valley's state is small enough to travel by QR |
| Sixth Sky `src/render/governor.ts`, `xr.ts`, `xrpad.ts` | Dynamic resolution, WebXR session, controller mapping | Phone performance, Quest mode |
| Sixth Sky `src/ui/gyro.ts` | Tilt-to-aim, confirmed on a real phone | Gyro fine aim for the scope |
| Sixth Sky rules | No real names; difficulty levels; HUD declutter modes; no server | Same rules apply (see Fictionalization) |

## Fictionalization and content rules

- **No real names.** Rifles, scopes, ammunition, agencies and places have invented names, kept in one file (`src/content/gear.ts`, same idea as `aircraft.ts`). Working names: rifles **Heron** (light bolt), **Cairn** (heavy long-range), **Wren** (dart rifle); cases **Snare Line**, **The Buyer**, **Clean Numbers**. Animals use common nature names (deer, boar, wolf); that is public nature, not branded content.
- **Gear numbers are gameplay values.** Never claimed as real ballistics, never a how-to for real hunting. The ballistics model is simplified (drag, gravity, wind) and tuned for feel.
- **The region is fictional.** Alder Reach and its four districts (Pine Ridge, Marsh Flats, Canyon Rim, Winter Valley) are invented. No real laws, agencies or conflicts.
- **No gore.** Animals go down or run off. A wounded animal limps and leaves a trail of signs (tracks, bent grass), no wound close-ups.
- **No trophies.** No antler walls or kill counts. Rewards are the health of the land and the quality of the evidence.
- **Humans are never targetable.** The scope's rules-of-engagement lock refuses any shot on a person. People are watched, photographed, outwitted and have their equipment disabled.
- **Respectful tone.** Management hunting is shown as work with rules, quotas and ethics, not as sport. Poachers are criminals who can be stopped, not cannon fodder.

## Core gameplay

### The season loop

```mermaid
flowchart LR
  S[Survey: glass and count] --> P[Plan: quota board and tools]
  P --> F[Field work: contracts]
  F --> R[Report: census and district health]
  R --> N[Next season: the valley reacts]
  N --> S
  F -. clue found .-> C[Quiet Bench case file]
  C -. evidence handed over .-> R
```

A **season** is one in-game quarter of a district and takes 30–45 minutes on PC, or 3–4 short contracts on a phone. The campaign is a run of seasons across the four districts.

### The shot

Every shot follows the same loop: find, read, settle, decide, shoot, follow up.

- **Find.** Glass the terrain with binoculars or the scope. Animals have routines (feeding at dawn and dusk, bedding at midday, water at noon), so patience pays.
- **Read.** Identify species, sex, age and condition through the scope (antlers, size, a doe followed by young). Management orders only allow certain animals; the wrong one is a violation.
- **Wind and range.** Wind differs at the shooter, the middle of the flight and the target. Cues: grass, treetops, dust, mist, smoke, heat shimmer. A laser rangefinder is a gear unlock; before that, the reticle's mil marks and a range card do the job.
- **Settle.** Pulse and breath make the crosshair sway. Prone, a rest or a bipod reduces it. **Hold breath** steadies the sway for a few seconds, then fatigue and a pounding heart make it worse (the Sixth Sky pilot-body model, reused).
- **Decide.** An **ethical range ring** and a **clean-shot indicator** show whether this shot is a good one. Taking a doubtful shot is allowed and costs ethics score. Not shooting is always allowed and often right.
- **Shoot.** Ballistic projectile with gravity, drag and wind drift, simulated in fixed steps. Hit zones: vital (clean), non-vital (wound), miss. A suppressor lowers the shot's sound footprint but not to zero.
- **Follow up.** A miss spooks the herd, which runs and alerts neighbours (birds call, other herds bolt). A wounded animal must be tracked and humanely finished within a time limit; abandoning it costs ethics score and harms the herd.

### Animal awareness (the sensor model, for wildlife)

Each animal and herd builds an awareness score from three channels, like Sixth Sky's radar / IRST / passive RF:

| Channel | Triggers | Counter |
| --- | --- | --- |
| Sight | Movement, silhouette on a ridge, scope glint with the sun behind you, bright clothing | Stay low, shade the lens, approach with the light, use cover |
| Sound | Shot, bolt, rustling cloth, steps on dry ground, snapped twigs, a dropped item | Slow crawl, suppressor, shoot with wind or river noise |
| Scent | Upwind drift of your smell (a visible scent cone on the map) | Stay downwind; wind shifts force a re-plan |

Awareness states: **Unaware → Curious (head up) → Alert → Spooked (flee) → Panic (herd alarm)**. Herds have sentinels (the one animal always watching), a leader and followers; removing the leader changes behaviour for days.

### Population control (the ecology simulation)

Each district keeps an abstract population per species (counts by age and sex), a **habitat quality** score and a predator–prey web. Around the player, up to about 60 individuals are drawn from those counts and simulated in detail; the rest stay numbers. Everything runs in pure, seeded TypeScript, so it can be tested and run for thousands of seasons in Node.

| Element | Rule (gameplay values, tuned by headless runs) |
| --- | --- |
| Growth | Logistic: more animals grow the herd faster when far below the carrying capacity K, slower near it. Young are born in spring from breeding females |
| Carrying capacity K | Set by habitat quality H (0–1). Habitat that is grazed down lowers K |
| Overgrazing | Grazers above K for a season lower H; below K, H recovers slowly. A crash follows a boom |
| Predators | Wolves and bears eat grazers and rise and fall with their prey. Removing predators lets grazers boom |
| Invasive species | Boar breed fast, damage H quickly and have no quota, so a standing order to remove them is always open |
| Disease | Two seasons above 1.25 K trigger an outbreak that halves the herd (an avoidable disaster, shown as a warning on the board) |
| Structure | Age and sex ratios matter: shooting too many breeding females or prime stags skews the herd; the board warns before it happens |

The district's **Health Index** (0–100) combines population within the target band (grazers near 0.7–1.0 K), predators above their viable minimum, habitat H, and a balanced age/sex structure. It is the main score. Ranks: **Collapsing, Strained, Stable, Thriving**.

**The toolbox.** Culling is only one answer, and the cheapest:

| Tool | Effect | Trade-off |
| --- | --- | --- |
| Cull (rifle) | Removes animals now | Fast and cheap; ethics matter; wrong animal = violation |
| Relocate (dart rifle Wren + transport) | Moves animals to another district | Costs time and money; stresses animals; moves the problem if the target district is near K |
| Fertility control (dart) | Lowers birth rate of a marked herd for a few seasons | Slow, kind, needs many hits; best in sensitive herds |
| Tag and collar (dart) | Improves census accuracy for that herd | Does not change numbers; reveals missing animals (a clue for cases) |

**The quota board.** Each season the Conservancy issues **management orders**, for example "remove 14 boar (invasive); 6 mature stags (excess 18%); 0 breeding does; 0 wolves". The board shows the Health Index forecast for each choice. Exceeding an order, or shooting a protected animal, is a **violation**: fine, ethics penalty, and, if repeated, a licence suspension that locks the next contract.

### Ethics and conduct score

Each contract is graded on: right animal, clean shot within range, no wounding, follow-up on any wound, no unnecessary spooking, tags used, and leaving no trace. The score gates gear sidegrades and Quiet Bench invitations. It never makes the game unwinnable; it changes what the Conservancy trusts you with.

## The Quiet Bench: secret justice missions

### Premise

The Conservancy's public face does management. The **Quiet Bench** is a small, off-book oversight cell that acts on tips the Conservancy cannot act on in public. It works only through cases, evidence and handoffs to the authorities. Its rule, spoken in the first briefing: "We do not punish. We make the truth impossible to ignore."

### How cases open

Cases open from the normal game, so the two halves feed each other:

- **Field clues:** a snare line, an illegal bait pile, a carcass with no tag, a hidden camp seen through the scope.
- **Ecology anomalies:** the Health Index and the player's own counts disagree with the official census, or a species vanishes with no predator, disease or habitat cause. Tag-and-collar data confirms missing animals.
- **Ethics standing:** the Bench only invites players whose conduct score is high. A violation closes the door.

Each case is a **case file** on an in-game evidence board (photos, map pins, quotes). Evidence quality decides the ending of the case, not the kill count.

### Mission structure

Briefing (diegetic, from a hide, on the radio) → **Approach** (stalk unseen) → **Observe** (glass, photograph, tag, log) → **Act** (a non-lethal intervention) → **Exfil** (leave without being seen) → **Debrief** (evidence score, exposure, ecological outcome).

### What the shooter can do (no person is ever a target)

| Intervention | Example |
| --- | --- |
| **Prove** | Photograph a camp, read a vehicle plate, log a handover from 800 m with the spotting scope; each frame has a quality score |
| **Tag** | A tag round marks a poacher's vehicle so the ranger team can follow it |
| **Disable** | Shoot out a truck's tyre, a boat's engine, a generator, a radio mast, a floodlight; cut a snare cable to free a trapped animal; shatter a poison-bait container |
| **Rescue** | Dart a trapped or injured animal so the vet team can reach it; free a snared animal |
| **Block** | Close a gate, drop a branch across a track, pin down an escape route so the authorities can arrive |
| **Signal** | Trigger the alarm that tells the ranger team "now" |

Tension comes from timing windows (a convoy passes for 40 seconds), wind, watchers (spotters with binoculars, dogs that smell you, drones with limited arcs), and the **Exposure** meter.

### Exposure and cover

The player's public identity is a licensed marksman. **Exposure** is persistent: being seen, leaving a shell casing, or a loud shot near a camp raises it. High exposure pauses the Bench and lowers public reputation; clean work lowers it. This is the "secret" in secret missions, and it uses the same detection model as the animals.

### Campaign: three arcs

| Arc | Cases | Story |
| --- | --- | --- |
| 1. The Snare Line | 4 | Local poachers in Pine Ridge. Teaches observing, tagging and disabling |
| 2. The Buyer | 4 | A trafficker network in Marsh Flats and Canyon Rim. Night work, convoys, drones |
| 3. Clean Numbers | 4 | Someone is falsifying the census to sell extra hunting tags and hide a poaching ring. The player's own counts expose it. Final case: a multi-team handoff in Winter Valley |

### Handoff and consequences

Cases end when you hand evidence to the **ranger team**, who arrive in the final minutes and make the arrests (shown at a distance, no violence on screen). The debrief shows evidence score, arrests made, and what changed in the valley (fewer snares, poaching dropping in the district's loss figures). A weak case ends with the offenders escaping and the case reopening later, harder.

## Game modes

| Mode | Players | Length | Description |
| --- | --- | --- | --- |
| Contract | 1 | 8–15 min | One management order or one case; the unit of play on phones |
| Season | 1 | 30–45 min | Survey, plan, 3–4 contracts, report. The campaign of four districts |
| Quiet Bench | 1 | 10–20 min each | Case files; opens from clues and ethics standing |
| Academy | 1 | Self-paced | Lessons on zeroing, wind reading, ranging, breath, tracking, animal behaviour and ethics (reuses `Lesson`) |
| Observation | 1 | Open | Camera-only: count, photograph, learn; no weapon |
| Co-op | 2 | 10–20 min | Peer-to-peer: a **spotter** on a second scope calls wind, range and targets; a **shooter** takes the shot. Works across PC, phone and Quest |
| Daily Contract | 1 | 10 min | A seed from the date gives everyone the same valley and order; the result is a short code to share. No server |

## First-person experience and controls

### Camera and view

- Standing view, kneeling, prone. A lean key peeks around cover.
- **Scope view:** a render-to-texture lens with reticle on PC and Quest (IronVanguard's approach); on phones the main camera narrows its field of view instead, to avoid drawing the scene twice. 4 to 20× variable zoom with parallax-free reticle.
- **Binoculars and spotting scope:** wider, no weapon, no sway penalty from the rifle; used to find and read animals and to photograph evidence.
- External views only in the hide menu, the replay of a shot (a flight trace, no gore) and the case board.

### The shooter's body

| Effect | Cause | Feel |
| --- | --- | --- |
| Sway | Breath cycle and pulse | Slow figure-of-eight; reduced by prone, rest, bipod |
| Hold breath | Held input | A few seconds of steady aim; then the view shakes and narrows (tunnel vision) |
| Heartbeat | Exertion, tension after a long stalk, a close alert animal | Sound and haptic pulse; calms with rest |
| Fatigue | Climbing, long holds, cold | A lower steady-time; a flask or a rest restores it |
| Cold and rain | Weather | Numb fingers: slower bolt cycle, more sway |

Comfort settings (mandatory for VR): reduced sway, steady horizon, fixed vignette.

### Controls by platform

| Input | Move / look | Scope and shot | Extras |
| --- | --- | --- | --- |
| PC | WASD + mouse; C crouch / prone | Right mouse scope, wheel zoom, Shift hold breath, left mouse fire, R cycle bolt, mouse dial for elevation | Q/E lean, B binoculars, Tab case board |
| Phone | Left-thumb stick, drag to look | SCOPE toggle, HOLD-BREATH button, FIRE on release, **gyro fine aim** (already proven in Sixth Sky), a fine-aim slider | Left-handed layout, one-thumb mode |
| Gamepad | Left stick, right stick look | Left trigger scope, right trigger fire, bumper hold breath | Adaptive trigger rumble as heartbeat |
| Quest (WebXR) | Teleport or blink (no continuous locomotion by default) | Two-handed hold: the off-hand supports the rifle; lift to the eye to enter the scope; trigger fires; grip holds breath | Controller haptics for pulse (IronVanguard `buzz`) |

## Technical approach

### Stack (mirrors Sixth Sky)

Vite + TypeScript (strict) + three.js; Vitest in `tests/`; deploy through `.github/workflows/deploy.yml` to `gh-pages`; PWA with a service worker; `version.json` auto-update; guarded storage; versioned saves with migrations. Browser only, no backend, no analytics.

### Module layout (proposed)

| Path | Role | Notes |
| --- | --- | --- |
| `src/sim/ballistics.ts` | Projectile with gravity, drag, wind drift; zero and dial tables; hit zones | Pure and deterministic |
| `src/sim/wind.ts` | Seeded wind field, varying with place, height and time; gusts; visual cue sampling | Pure |
| `src/sim/ecology.ts` | Populations, habitat, predators, disease, seasons, Health Index | Pure, runs headless for thousands of seasons |
| `src/sim/quota.ts` | Management orders, violations, forecasts | Pure |
| `src/sim/animal.ts` | Awareness (sight, sound, scent), herd roles, routines, flight and alarm | Same pattern as `sensors.ts` |
| `src/sim/watchers.ts` | Human watchers for cases: spotters, dogs, drones, patrol routes | Same detection model; humans are never hit by the player |
| `src/sim/cases.ts` | Case files built on the `Lesson` step engine: evidence, exposure, handoff | Shares code with the Academy |
| `src/flight/` → `src/body/shooter.ts` | Shooter body: pulse, breath hold, fatigue, sway | Adapted from `pilot.ts` |
| `src/render/terrain.ts`, `foliage.ts`, `scope.ts` | Seeded terrain chunks, instanced vegetation, scope lens | Draw-call budget like Sixth Sky's perf probe |
| `src/content/gear.ts`, `species.ts`, `cases.ts` | All invented names and text | The only place names live |
| `src/net/`, `src/core/` | Co-op pairing, saves, QR transfer | Copied from Sixth Sky |

### Determinism, saves and sharing

- The simulation uses a seeded RNG only (no `Math.random`; IronVanguard's current code does use it, so this is a deliberate change). A district's state is small: counts per species, habitat, season and seed.
- That small state makes **QR transfer of a whole valley** practical, and **Daily Contract** possible with no server: the seed comes from the date.
- Any save shape change bumps `SAVE_VERSION`, adds a migration and a test, exactly as in Sixth Sky.

### Performance targets

| Platform | Frame rate | Notes |
| --- | --- | --- |
| PC / Mac | 60 fps | WebGL2 now, WebGPU later as in Sixth Sky |
| Phone, high tier | 60 fps | Terrain chunks and instanced foliage; scope uses FOV, not a second render |
| Phone, low tier | 30 fps, dynamic resolution | `FrameGovernor` reused |
| Quest 2, 3, 3S | 72 fps minimum | Fixed foveation; scope lens renders only while raised to the eye |

Load budget: first playable under 25 MB and 10 s on 4G; Pine Ridge only at first, other districts load on demand and cache for offline play.

## Requirements

Priorities: **P0** = launch blocker, **P1** = launch target, **P2** = post-launch. IDs are `RW-xx` so they do not clash with Sixth Sky's `FR-xx`.

| ID | Requirement | Priority |
| --- | --- | --- |
| RW-01 | First-person only: standing, kneeling, prone, scope, binoculars; external views only in the hide menu, shot replay and case board | P0 |
| RW-02 | Ballistics: gravity, drag and wind drift in a deterministic fixed-step simulation, with zeroing and elevation dial | P0 |
| RW-03 | Wind field that differs between shooter, midpoint and target, with visual cues (grass, trees, dust, shimmer) | P0 |
| RW-04 | Shooter body: sway, breath hold, pulse, fatigue, with tunnel vision after a long hold | P0 |
| RW-05 | Animal awareness from sight, sound and scent with five states; herd roles and alarm spread | P0 |
| RW-06 | Ecology simulation per district: growth, carrying capacity, habitat, predators, disease, Health Index | P0 |
| RW-07 | Quota board with management orders, forecast, violations and licence suspension | P0 |
| RW-08 | Ethical range ring, clean-shot indicator, wound tracking and humane finish, ethics score | P0 |
| RW-09 | Species and condition identification through the scope (sex, age, condition, protected status) | P0 |
| RW-10 | Non-lethal tools: relocate, fertility control, tag-and-collar | P1 |
| RW-11 | Quiet Bench case files with evidence board, intervention shots and handoff; humans never targetable | P0 |
| RW-12 | Exposure meter using the shared detection model; persistent between cases | P1 |
| RW-13 | Campaign: 4 districts, season mode, 3 arcs of 4 cases | P1 |
| RW-14 | Academy lessons built on the `Lesson` engine (zero, wind, range, breath, tracking, ethics) | P0 |
| RW-15 | Touch controls with gyro fine aim, left-handed layout; phone-first contracts | P0 |
| RW-16 | PC (mouse/keyboard, gamepad) and Quest (two-handed rifle, lift-to-eye scope) controls | P0 / P1 |
| RW-17 | Co-op spotter + shooter through peer-to-peer pairing (invite code or QR) | P1 |
| RW-18 | Daily Contract from a date seed, with a shareable result code | P2 |
| RW-19 | Observation mode (count and photograph, no weapon) | P1 |
| RW-20 | Versioned save with migrations; export, import and QR transfer of a whole valley | P0 |
| RW-21 | Browser only: no backend, installable, offline, self-updating | P0 |
| RW-22 | Content rules enforced in code: person lock on the scope, no gore, invented names only | P0 |
| RW-23 | English first, French at public beta; subtitles for all radio; colour-blind-safe reticle and HUD | P1 |

### Non-functional requirements

- **Privacy:** no accounts, no tracking, no analytics; nothing leaves the device except peer-to-peer co-op traffic.
- **Accessibility:** remappable controls, adjustable sway and hold-breath time, high-contrast reticle, one-handed touch layout, motion-comfort presets.
- **Offline first:** everything but co-op works offline after the first visit.
- **Battery and heat (phones):** 10-minute contract under 5% battery on high-tier phones; automatic quality drop when hot.
- **Test strategy:** Vitest for ballistics, wind, ecology, awareness, saves and cases; Playwright smoke test on a desktop and a phone profile; an IWER-driven VR test like Sixth Sky's `e2e/vr.mjs`.

## Balance and acceptance tests

Because there is no server telemetry, balance comes from headless simulation (the same idea as Sixth Sky's bot-vs-bot runs). These are release gates:

| Test | Pass condition |
| --- | --- |
| Planned management | A "sensible" bot following the quota board keeps every district in Stable or Thriving over 200 simulated seasons, across 1,000 seeds |
| No management | With no culling, every district with a boar population falls to Strained or Collapsing within 12 seasons |
| Overkill | A bot that takes every animal it sees collapses a district within 8 seasons and triggers a licence suspension |
| Predator cascade | Removing all wolves from a district raises grazers above K within 6 seasons in at least 90% of seeds |
| Ballistics | Simulated drop and drift match the range cards generated from the same model to within 1%; replay of a shot from its seed is bit-identical |
| Awareness | A scripted player downwind and low reaches 150 m of an unaware herd on at least 80% of seeds; a player upwind on the open ridge is detected on at least 90% |
| Cases | Each case can be completed with a scripted player and fails when a rule is broken (seen at the wrong moment, evidence too weak) |
| Save safety | Every `SAVE_VERSION` migration test passes; an old save always loads |

## Phased development plan

Work ships in small versions, one pull request each, every one raising the minor version (as in Sixth Sky). Each milestone has a gate.

| Milestone | Scope | Gate |
| --- | --- | --- |
| M0. Foundations | New repo from the Sixth Sky template; build, tests, deploy, PWA, saves, QR; empty terrain with a scope | Live on GitHub Pages, installs, works offline |
| M1. The shot | Ballistics, wind, shooter body, scope, range with static targets, touch + PC controls | 60 fps on a phone; the shot feels good (fun score 4 of 5) |
| M2. Living valley | Animals with awareness and herds, one district (Pine Ridge), ecology simulation, first contracts, ethics score | Planned / no-management / overkill tests pass |
| M3. Season | Quota board, Health Index, census, toolbox (relocate, fertility, tag), Academy | A full season is playable on a phone in under 45 minutes |
| M4. Quiet Bench | Watchers, evidence, exposure, handoff, arc 1 (4 cases) | Each case passes its scripted-player tests; playtest: "justice feels earned" |
| M5. Breadth | Four districts, arcs 2 and 3, night work, drones, weather | All P0 requirements playable |
| M6. Together | Co-op spotter + shooter, Quest mode, Daily Contract, French, balance pass | P2P connects on 80%+ of test home networks; steady 72 fps on Quest |

## Success metrics

| Metric | Target | How it is measured without a server |
| --- | --- | --- |
| Return rate | 40%+ of playtesters return within 7 days | Recruited playtest groups |
| Session length | Phone 8–12 min, PC 25 min | Opt-in "share my stats" file in playtests |
| Ecology balance | All acceptance simulations above pass on every build | CI |
| Frame rate | 60 fps on high-tier phones, 72 fps on Quest | Automated performance probe |
| Save safety | Zero lost saves across updates | Migration tests |
| Understanding | 80% of testers can explain why their last valley grew or crashed | Playtest interview |

## Risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Hunting content is sensitive for some players and stores | Medium | Management framing, ethics score, no gore, no trophies, PEGI 12 target, an opt-out for animal depiction detail; legal check before M2 |
| "Vigilante" reading of secret missions | Medium | Humans never targetable; justice by evidence and handoff; the Bench's stated rule |
| Ecology feels opaque ("the number went down, why?") | High | Clear board forecasts, a cause line on every change, Academy lesson on how the valley works |
| Ballistics too hard for touch | High | Assisted ballistics level (shows the aim point), gyro fine aim, generous settings; assist off for purists |
| Phone performance on large terrain | High | Chunked terrain, instancing, scope by FOV on phones, dynamic resolution |
| Slow pace loses short-session players | Medium | Contracts under 15 minutes; awareness and routines tuned so a good shot is available within 5 |
| VR shooting realism vs comfort | Low | Stationary play by default, teleport locomotion, comfort presets |
| Reusing Sixth Sky code couples two projects | Medium | Extract shared modules (`core`, `net`, `render/governor`, `xr`) to a small shared package, or copy and let them diverge |

## Open questions

Decided on 2026-11-29:

- Own repository, [RidgeWatch](https://github.com/alma92350/RidgeWatch), set up from the Sixth Sky template (milestone M0).

Still open (recommended answer first):

- [ ] **Humans as targets:** this PRD proposes that people are never targetable (justice by evidence, disabling and handoff). Do you want any non-lethal "pin down" shots at people (for example darting a fleeing suspect), or keep it strictly equipment and animals?
- [ ] **Name:** keep **Ridgewatch**, or choose another? The name lives in one file.
- [ ] **Ballistics depth:** simplified with an assist (recommended), or a full manual dial-and-hold mode from the start?
- [ ] **Species list for v1:** deer, boar, wolf, bear, fox, hare and waterfowl as proposed, or a smaller first set (deer, boar, wolf) to reach M2 faster?
- [ ] **Quest at launch or later?** Sixth Sky shipped VR early; a still-standing sniper game suits VR, so it could move to M3.
- [ ] **Monetization:** free, as Sixth Sky, with optional cosmetics through a signed unlock code, or fully free?
- [ ] **Animal depiction setting:** one softest depiction for everyone (animals go down quietly, no wound detail), or a "plain" option for players who want less stylised animals?
