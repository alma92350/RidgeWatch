# PRD — Ridgewatch: First-Person Wildlife Marksman Game

Nov 29, 2026 · Status: Draft v0.2 (after expert review: graphics, field hunting, marksmanship; see [`reviews/2026-11-29-expert-review.md`](reviews/2026-11-29-expert-review.md)) · Development plan: [`DEVELOPMENT-PLAN.md`](DEVELOPMENT-PLAN.md) · Working title (changeable in one file) · Sister project of [Sixth Sky](https://github.com/alma92350/SixthSky) and [IronVanguard](https://github.com/alma92350/IronVanguard)

## Overview

Ridgewatch is a first-person, scope-only marksman game that runs in a web browser and **installs on PC from GitHub**, with no game server. The player is a licensed management marksman for a fictional wildlife conservancy in **Alder Reach**, a mountain-and-marsh region. The job has two halves that feed each other:

1. **Population control.** Keep each valley's animal populations in balance. Follow a cull plan by sex and age class, remove invasive boar without breaking their social structure, protect the rare, and never waste a shot. The land is a living simulation, so a bad season shows up on the map for years.
2. **Quiet justice.** Clues found in the field open secret **case files** run by an off-book oversight cell called **the Quiet Bench**. These missions stop poachers, traffickers and a corrupt census clerk without ever aiming at a person. The scope is a tool for watching, proving and safely disabling equipment. Justice is served by the evidence you hand over.

**Elevator pitch.** "A sniper game where the best shot is often the one you don't take." Long, quiet minutes of glassing and reading wind, light and animal behaviour, broken by one decision that matters, felt through the shooter's own pulse.

### Design pillars

1. **One shot, one decision.** Slow, deliberate, first-person only. The camera never leaves the shooter's eye, binoculars or scope. Position, breath, pulse, trigger and wind are the interface.
2. **Information is the weapon.** The same idea as Sixth Sky's sensor war: animals notice you gradually (sight, sound, scent), and you win by seeing first, staying hidden and choosing the moment.
3. **The land answers back.** Populations, habitat, predators and hunting pressure are a deterministic simulation. Every shot, passed-up shot, relocation or missed cull changes the next season.
4. **Justice is quiet.** Secret missions use evidence, timing and safe disabling shots. Humans are never targetable. The reward is an arrest handed to others, not a kill.
5. **Plausible, not real.** Field practice is authentic in spirit, but the numbers are gameplay values, the gear names are invented and the region is fictional. Never a real-world shooting guide.

### Target audience and platforms

| Segment | Profile | What they need |
| --- | --- | --- |
| Patient shooter fans (PC first) | Play Sniper Elite, theHunter, Hunt-style games | Satisfying, honest shooting: positions, wind, follow-through |
| Management / ecology fans | Play sim and city-builder games | A world that reacts to their decisions, with causes they can read |
| VR owners | Quest players | Raising a real scope to the eye, resting the rifle on cover; low motion sickness because the player is mostly still |
| Mobile players | 5–10 minute sessions on a phone | Touch + gyro fine aim, short contracts, readable animals through the scope |

**PC is the lead platform, installed from GitHub.** There are two ways to install, both served from the RidgeWatch GitHub repository and neither needing a game server, account or store:

1. **From GitHub Pages (the default).** Open the game at alma92350.github.io/RidgeWatch/ and press **Install app** (Chrome, Edge). It installs as a desktop app with its own window, Start-menu or dock entry, works offline, and updates itself from `version.json`.
2. **From GitHub Releases.** Every minor version is published as a GitHub Release with a downloadable desktop package (Windows, macOS, Linux) built from the same static files by a small desktop wrapper, plus a plain zip of the web build. This is for players who want a classic download, an offline copy that does not depend on browser storage, or a machine without Chrome or Edge. The wrapper choice is an open question; until it is decided, the release carries the zip and the PWA link.

The same build also runs in the browser on phones (touch + gyro, Add to Home Screen) and on Meta Quest through WebXR. Progress stays on the device and can be exported as a file or moved by QR code. Rating target: **PEGI 12 / ESRB T** (no gore, no human harm, animals go down without wound detail).

### Out of scope for v1

- Any backend: accounts, matchmaking, cloud saves, global leaderboards, analytics
- App-store builds (Steam, Microsoft Store, Mac App Store, mobile stores). GitHub is the distribution channel
- Aiming at or harming people, in any mode
- Trophy hunting, trophy rooms and any "score by kill count" mechanic
- Real species-protection law, real agencies, real places, real weapons, calibres or manufacturers
- Open-world driving, base building, an arms economy

## Inspiration and reuse

What each reference game gives this one. The code is the owner's, so reuse means copy-and-adapt, not a dependency.

| Reference | What it already solved | Used in Ridgewatch for |
| --- | --- | --- |
| IronVanguard | Zoom sight rendered to a texture (`scopeMesh`), controller haptics (`buzz`), touch sticks + drag-look, synthesised sound (`synth`), grab/zoom by grip in VR, installable offline PWA | The scope's render-to-texture backend, heartbeat and trigger haptics, touch layout, procedural audio, VR "lift the rifle to the eye" |
| IronVanguard | Waves, crates, simple enemy tanks | Not reused (Ridgewatch is not wave-based); its single-file layout is replaced by Sixth Sky's module layout |
| Sixth Sky `src/sim/sensors.ts` | Gradual detection: none, suspected, tracked, weapons quality, with memory | Animal awareness: unaware, curious, alert, spooked, panic; watcher detection for Exposure |
| Sixth Sky `src/flight/pilot.ts` | Pilot body model: strain, fatigue, G-LOC, vision effects | Shooter body: pulse, breath cycle, stress, fatigue, sway, tunnel vision after a long hold |
| Sixth Sky `src/sim/rng.ts`, pure `src/sim/` | Seeded deterministic simulation, no DOM, runs in tests and Workers | Ballistics, wind, ecology, animal AI, cases; headless balance runs |
| Sixth Sky `src/sim/academy.ts`, `campaign.ts` | `Lesson` / `LessonRun`: setup, ordered steps, failure rules, radio lines | Academy, contracts and Quiet Bench cases share this step engine |
| Sixth Sky `src/net/`, `src/core/codec.ts` | WebRTC pairing by invite code or QR, host-authoritative snapshots | Co-op spotter + shooter |
| Sixth Sky `src/core/save.ts`, `savecode.ts` | `SAVE_VERSION`, migrations, export/import, QR transfer | Saves; a valley's state is small enough to travel by QR |
| Sixth Sky `src/render/governor.ts`, `xr.ts`, `xrpad.ts`, `e2e/perf-probe.mjs` | Dynamic resolution, WebXR session, controller mapping, draw-call budget in CI | Phone performance, Quest mode, per-tier budgets |
| Sixth Sky `src/ui/gyro.ts` | Tilt-to-aim, confirmed on a real phone | Gyro fine aim for the scope |
| Sixth Sky deploy and update | GitHub Actions to `gh-pages`, `version.json`, "Update ready" banner | GitHub Pages install and updates; extended with a release job for GitHub Releases |
| Sixth Sky rules | No real names; difficulty levels; HUD declutter modes; no server | Same rules apply (see Fictionalization) |

## Fictionalization and content rules

- **No real names.** Rifles, optics, ammunition, agencies and places all have invented names, kept in one place (`src/content/gear.ts`, the same idea as Sixth Sky's `aircraft.ts`). Working names:
  - rifles **Heron** (light bolt), **Cairn** (heavy long-range) and **Wren** (dart rifle);
  - optics **Lark** (first focal plane) and **Thrush** (second focal plane);
  - cases **Snare Line**, **The Buyer** and **Clean Numbers**.

  Animals use common nature names (deer, boar, wolf).
- **Gear numbers are gameplay values.** They are never claimed as real ballistics, and the game is never a how-to for real hunting or shooting. The ballistics model is simplified (gravity, drag, wind, a small spin drift, angle) and tuned for feel.
- **The region is fictional.** Alder Reach and its four districts (Pine Ridge, Marsh Flats, Canyon Rim, Winter Valley) are invented, and so are their regulations. The disease in the story is fictional.
- **No gore.** Animals react, go down or run off. A wounded animal limps and leaves sign (tracks, disturbed ground, hair). No wound assets exist in the build, and a test enforces it.
- **No trophies.** No antler walls or kill counts. Rewards are the health of the land, honest reporting and the quality of evidence.
- **Humans are never targetable,** and no shot may endanger one. The scope's safety lock refuses any shot whose aim point or bullet path passes within a safety radius of a person, or that lacks a safe backstop. It always explains why it refused (RW-22).
- **Respectful tone.** Management is shown as work with rules, plans and ethics, not as sport. Poachers are criminals to be caught, not cannon fodder.

## Core gameplay

### The season loop

```mermaid
flowchart LR
  S[Survey: glass, count, read impact] --> P[Plan: cull plan by class, tools]
  P --> F[Field work: contracts]
  F --> R[Report: returns, inspection, district health]
  R --> N[Next season: the valley reacts]
  N --> S
  F -. clue or anomaly .-> C[Quiet Bench case file]
  C -. evidence handed over .-> R
```

A **season** is one in-game quarter of a district. It takes 30–45 minutes on PC, or 3–4 short contracts on a phone. Each season has open and closed periods for each animal class (for example, no adult females while they have dependent young). The campaign runs seasons across the four districts.

### The shot

Every shot follows the same loop: **find, read, set up, settle, decide, shoot, follow through, follow up.**

1. **Find (glassing).** Scan the terrain with binoculars in overlapping slices, looking for the out-of-place shape: a horizontal back line, an ear flick, a leg, a glint. Animals have routines (feeding at dawn and dusk, bedding at midday), and hunting pressure pushes them toward night and cover. Other species help: scolding jays and magpies say something is moving.
2. **Read.** Identify species, sex, age class and condition through the scope (body mass, neck, antlers, rump patch, a young animal following). The cull plan allows only certain classes; the wrong one is a violation. When a female has young with her, the young is taken first, or neither is taken.
3. **Set up.** Choose a position and a support:
   - standing on shooting sticks;
   - kneeling against a tree;
   - sitting;
   - prone on a pack;
   - prone on a bipod, loaded with forward pressure for the steadiest hold.

   Slope and cover limit what is possible. **Natural point of aim:** once settled, the reticle drifts to where the body points. Shift the body to re-centre; fighting the drift adds sway.
4. **Range and wind.** Range by reticle marks against the animal's known size, a range card, or a laser rangefinder (gear). Wind is a three-zone call (near, mid, far), weighted toward the far half where the bullet is slowest. Cues are grass, treetops, drifting mist, dust and **mirage** in the scope (visible only when the focus is set to the target distance). Gusts cross the valley as visible fronts, so timing the lull is a skill. Steep uphill or downhill shots need less elevation (an angle indicator is gear).
5. **Settle.** The breath cycle and pulse make the reticle sway. The best window is the **natural pause at the end of an exhale**, a couple of seconds long. A longer held breath works briefly, then gets worse fast: shaking and tunnel vision. Stress raises the pulse: a rare animal close by, a case window closing, a first sight of the target. Slow breathing, played as a rhythm, calms it.
6. **Decide.** The **clean-shot check** asks:
   - Is the shot inside the ethical range for this species and setup?
   - Is the animal standing and broadside, or quartering slightly?
   - Is it clear of overlap with another animal in front or behind?
   - Is there a **safe backstop**: earth behind the animal, never a skyline?
   - Is it legal light?
   - If the animal is moving, is it only at walking pace and short range?

   Taking a doubtful shot is allowed and costs ethics score. A skyline or no-backstop shot is a violation. **Passing a shot is always allowed, often right, and rewarded.**
7. **Shoot.** Trigger control: hold to take up the slack, then squeeze to the break. A jerk pushes the shot slightly low or sideways, by a fixed, repeatable amount; a jerk is a fast click, a stab at the touch button or a slap on the VR trigger. The bullet is simulated in fixed steps with gravity, drag, wind drift and a small constant spin drift. Time of flight is visible at distance: a short delay before impact.
8. **Follow through.** After the break the scope jumps and settles back, faster from a better position. If the player held through the shot, they **see their own impact** or the animal's reaction: a hunch, a kick, a stumble, a run. Dust or a water splash marks a miss. A sloppy hold loses that sight picture. A miss you saw is information for a correction; a miss you didn't see is a guess.
9. **Follow up.** There is **no hit marker in the HUD.** The player:
   1. marks where the animal stood and where it went;
   2. **waits** before following, because following too early pushes a wounded animal further;
   3. inspects the strike site for sign. Every shot is checked, including a presumed miss.

   A wounded animal is tracked by its sign, optionally with a **tracking-dog handler** called in (a tool), and is then humanely finished. Concealing or abandoning a wounding is the most severe conduct penalty.
10. **Recover and report.** An abstract checklist with no visuals: recover, tag, inspect for condition and abnormal signs, sample when the district has a disease alert, and log the shot honestly in the return. A **shot replay** becomes available only after recovery, as a teaching trace, never a gore camera.

### Animal awareness (the sensor model, for wildlife)

Each animal and group builds an awareness score from three channels, the way Sixth Sky combines radar, IRST and passive RF. Species weight the channels differently (see the species table).

| Channel | Triggers | Counter |
| --- | --- | --- |
| Sight | Movement first; silhouette or outline against the sky; contrast; scope or binocular glint with the sun behind you | Move only when heads are down, stay below the skyline, use shadow and cover, shade the lens |
| Sound | Shot, bolt, cloth, steps on dry ground or snow crust, snapped twigs, a dropped item | Slow stalking, wind or river noise, a suppressor (quieter, never silent) |
| Scent | Your scent carried downwind (shown as a scent cone on the map), and lingering on your path | Stay downwind. Thermals carry scent up the slope in the morning and down in the evening, shifting the cone; re-plan |

Awareness states run **Unaware → Curious → Alert → Spooked → Panic**:

- **Curious:** head up, staring.
- **Alert:** stamping, barking, flagging.
- **Spooked:** the animal flees.
- **Panic:** the alarm spreads to nearby groups.

Groups have a sentinel, a leader (the lead female in deer and boar) and followers. Removing a leader changes behaviour for days.

**Hunting pressure** is remembered per district. Repeated disturbance makes animals shift toward night, widen their flight distance and avoid open ground. Light pressure lets that recover over a season.

### Species (v1)

| Species | Role in the simulation | Can be culled? | Daily and seasonal rhythm | Senses (strongest first) | Group | Field sign |
| --- | --- | --- | --- | --- | --- | --- |
| Deer | Main grazer and browser; drives habitat impact | Yes, by class under the cull plan | Dawn and dusk feeding, midday bedding; autumn rut (males roar, wallow, fight, get careless); young born late spring and hidden; winter yarding and condition loss | Smell, hearing, movement sight (poor colour vision) | Female groups led by a matriarch; males apart outside the rut | Slots, rubs, scrapes, browse lines, bark stripping, pellet groups, alarm bark, flashed rump |
| Boar | Invasive; fast breeding; rooting damage | Yes, standing order, mostly young and yearlings; never the lead sow or a sow with striped piglets | Night under pressure, lying up in dense cover by day; can breed most of the year | Smell (superb), hearing, sight (poor) | Sounders of sows and young under a lead sow; adult males solitary | Rooting, wallows, mud rubbed on trees, beds; a woof, then a crashing bolt |
| Wolf | Apex predator; landscape of fear | No, except one named animal on a problem-animal permit | Night and dusk travel on ridges and trails; spring den, then rendezvous sites | Smell, hearing, sight | Family pack with a breeding pair | Straight-line tracks, scats with hair, howling, kill sites |
| Bear | Predator and scavenger; drawn by attractants | No, except one named animal on a problem-animal permit | Heavy autumn feeding, winter denning | Smell (extraordinary), hearing, sight | Solitary, or a female with cubs | Marked trees, torn logs and anthills, berry-filled droppings |
| Fox | Small predator; links to hare and ground birds | By permit only, in some districts | Dusk and night; spring cubs at an earth | Smell, hearing | Pairs | Musky scent, scats on raised points, sharp bark |
| Hare | Declining indicator species | Never; protected | Dusk and night, lying in a form by day; spring "boxing" | Hearing, sight | Solitary | Forms, tracks, sudden zig-zag flight |
| Waterfowl | Census and poaching cases (nets, poison) | Never a rifle target | Dawn and dusk flights between roost and feeding grounds; summer moult; winter flocks | Sight (exceptional) | Flocks that flush together | Flight lines, roosts |
| Scolding birds (jays, magpies) | Cross-species alarm only | Never | Daytime | Sight | Small groups | Scolding calls when something moves |

### Population control (the ecology simulation)

Each district keeps:

- an abstract population per species, counted by sex and age class (young of the year, yearling, adult, old);
- a **habitat quality** score H;
- a predator–prey web.

Around the player, up to about 60 individuals are drawn from those counts and simulated in detail; the rest stay numbers. Everything runs in pure, seeded TypeScript, so it can be tested and run for thousands of seasons in Node.

| Element | Rule (gameplay values, tuned by headless runs) |
| --- | --- |
| Growth | Driven by breeding females: births in spring from adult females in good condition. Logistic: fast far below the carrying capacity K, slow near it |
| Carrying capacity K | Set by habitat quality H (0–1); overbrowsed habitat lowers K |
| Impact | Grazers above K raise **browse impact** (browsed saplings, bark stripping, rooting), which lowers H the next season; below K, H recovers slowly. Impact shows a problem before the count does |
| Condition | Density lowers body condition, visible through the scope: lower weights, fewer young surviving, more winter losses. This replaces a scripted die-off |
| Disease | Low condition plus high density raises the risk of a **fictional notifiable disease**, boar first. It starts from dead animals found and reported, or from a positive sample, and forces special orders (sampling, movement bans) |
| Predators | Wolves and bears eat grazers and rise and fall with their prey. They also create a **landscape of fear**: grazers avoid open ground near packs, so habitat recovers there. Losing a pack's breeding pair breaks the pack and increases livestock attacks, a new district problem |
| Invasive boar | Breed fast, root heavily and lower H quickly. Shooting the lead sow splits the sounder: damage scatters and breeding can rise |
| Pressure | The district's hunting pressure shifts animals' timing and flight distance (see Awareness) |
| Lead | Optional: lead fragments in remains left for scavengers lower raptor numbers. Lead-free ammunition is a sidegrade with a slightly different trajectory |

**The census is an estimate.** Counts come from:

- dawn and night transects;
- thermal counts (gear);
- dung counts;
- camera traps;
- collared groups;
- last season's cull returns.

The board shows each count as a **range with a confidence band**; better methods narrow it. Tagged and collared groups reveal missing animals, which can be a clue for a case.

**District Health Index (0–100).** It combines:

- grazers within their target band (around 0.7–1.0 K);
- browse impact below its threshold;
- predators above their viable minimum, with their packs intact;
- habitat H;
- a natural sex and age structure;
- no open disease alert.

It is the main score. Ranks run Collapsing, Strained, Stable, Thriving. Every change shows a **cause line**, for example "browse impact high in the north woods: 30% more deer than the habitat can carry".

**The cull plan.** Each season the Conservancy proposes a plan **by sex and age class**, and the player can adjust it within limits. The proposal follows real management logic: numbers are controlled through females and young. So most of the cull is adult females, young of the year and yearlings. Few males are taken, mostly young or poor ones, and prime adults are protected.

Example: "Pine Ridge deer: 9 adult females, 7 young, 3 yearlings, 2 poor males. Boar: standing order, young and yearlings first; lead sows protected."

The board forecasts the Health Index for the plan, and warns when a plan would skew the herd's structure. These count as violations:

- exceeding a class;
- shooting a protected class;
- shooting in a closed period, or outside legal light;
- a skyline or no-backstop shot.

A violation brings a fine and an ethics penalty. Repeated violations suspend the licence, which locks the next contract.

**The toolbox.** Culling is one tool among several.

| Tool | Effect | Trade-off |
| --- | --- | --- |
| Cull (rifle) | Removes animals of the planned classes now | Fast and cheap; ethics and plan matter |
| Relocate (dart rifle Wren, vet and transport) | Moves native animals to another district | Short range only; dose set by estimated body weight; a vet must attend; overheating risk on warm days; costly; moves the problem if the target district is near K. **Invasive species are never relocated** |
| Fertility control (dart) | Lowers births in a marked group for a few seasons | Credible only for small, contained groups; slow; many hits needed |
| Tag and collar (dart) | Narrows the census band for that group; tracks movement | Does not change numbers; reveals missing animals |
| Predator tools | Guard animals, fencing, removing attractants (carcasses, food) | Resolve livestock conflict without breaking packs; lethal action only on a named problem-animal permit |
| Habitat tools | Protect saplings, close tracks, restore wetland | Slow; raise K and H |

### Ethics and conduct score

Each contract is graded on:

- right class, under the plan;
- the clean-shot check passed (range, posture, overlap, backstop, light);
- a controlled trigger and a followed-through shot;
- every shot checked and correctly followed up;
- honest shot reporting: a bonus for reporting a miss or a wounding, a severe penalty for concealing one;
- no orphaned young;
- minimal disturbance (district pressure);
- leaving no trace.

**A passed-up shot, and a blank day with a good count, score as well as a clean cull.** The score unlocks gear sidegrades and opens Quiet Bench invitations. It never makes the game unwinnable; it changes what the Conservancy trusts you with.

## Shooting, optics and gear

### Ballistics (simplified, gameplay values)

- A fixed-step projectile with gravity, quadratic drag and wind drift from the wind field sampled along the path.
- A small constant **spin drift** to the right at long range, folded into the range card.
- **Angle:** steep uphill or downhill shots need less elevation than the line-of-sight distance suggests.
- **Cold bore:** the first shot of a session from a cold rifle lands at a small known offset, set per rifle.
- Temperature and weather shift the point of impact slightly.
- **Zeroing** is done on paper in the Academy: fire a group, measure it, dial the correction.
- A shot replayed from its seed is bit-identical.

### Optics

| Feature | Gameplay |
| --- | --- |
| Magnification | Higher power magnifies sway and narrows the view; lower power lets you watch the group react. Typical use: low to find, high to confirm, middle to shoot |
| Focal plane (sidegrade) | First focal plane (**Lark**): marks stay true at every power but are thin at low power. Second focal plane (**Thrush**): a bold reticle whose marks are true only at one power |
| Parallax and focus | A focus dial set to the target distance. Set wrong, the reticle shifts against the target when the eye moves (linked to sway on PC, to head position in VR). Set right, it removes the error and brings mirage into view |
| Eye box | With the head off the stock (VR, or the purist preset), the edges of the sight picture go dark (scope shadow) |
| Holds and dials | Dial elevation on the turret, or hold over with reticle marks. Both are always available: dial with the mouse wheel and a modifier, or hold with the marks |
| Binoculars and spotting scope | Wider view, no rifle sway, finer marks; used to glass, read animals, photograph evidence and spot impacts |

### The data book

A diegetic notebook fills with the player's own data:

- their zero;
- the cold-bore offset for each rifle;
- the corrections they observed at each range and in each wind;
- the hold they used against the ideal one (from replays).

It is progression made of knowledge, and the co-op spotter can read it.

### Gear as sidegrades

Gear gives options, not power. Each item trades one strength for another:

- **Heron or Cairn.** Heron is light and easy to carry up a ridge, but jumps more on recoil. Cairn is heavy and steadier, but slow to move.
- **Lark or Thrush.** See the Optics table.
- **Suppressor.** A quieter shot, at the cost of a heavier rifle.
- **Shooting sticks or bipod.**
- **Rangefinder or reticle ranging.**
- **Angle indicator.**
- **Thermal optic.** Used for night boar orders and case watches.
- **Lead-free or standard ammunition.**

### Hides and fieldcraft

- Hides are built from local cover: brush, rocks, a high seat at a field edge. A hide loses effect as light and shadow move through the day.
- Clothing works by outline and contrast, not colour, because animals see poorly in colour.
- A **visible safety colour** is worn whenever other teams are in the district. In the fiction it is a safety rule, and the animals ignore it.

## The Quiet Bench: secret justice missions

### Premise

The Conservancy's public face does management. The **Quiet Bench** is a small, off-book oversight cell that acts on tips the Conservancy cannot act on in public. It works only through cases, evidence and handoffs to the authorities. Its rule, spoken in the first briefing: "We do not punish. We make the truth impossible to ignore."

### How cases open

Cases open from the normal game, so the two halves feed each other:

- **Field clues:**
  - wire snares at fence gaps and on game trails;
  - lamping lights and night shots from vehicles;
  - carcasses with only the head or antlers taken;
  - dead raptors and scavengers around a poisoned bait;
  - fresh tyre tracks on closed tracks;
  - a hidden camp seen through the scope.
- **Ecology anomalies:**
  - the player's census bands disagree with the official census;
  - a collared group loses animals with no predator, disease or habitat cause;
  - cull returns don't match what the player has seen.
- **Ethics standing:** the Bench only invites players whose conduct score is high. A violation closes the door for a while.

Each case is a **case file** on an in-game evidence board of photos, map pins, times and quotes. The quality of the evidence decides how the case ends, not the kill count.

### Mission structure

1. **Briefing:** diegetic, from a hide, on the radio.
2. **Approach:** stalk in unseen.
3. **Observe:** glass, photograph, tag, log.
4. **Act:** a safe, non-lethal intervention.
5. **Exfil:** leave without being seen.
6. **Debrief:** evidence score, exposure, ecological outcome.

### Evidence, the way wardens work

- **Photographs** are scored on:
  - identifiability: plates, gear, vehicles and actions (faces are hidden by design);
  - logged time and position;
  - a scale reference in the frame;
  - an undisturbed scene.
- **Chain of custody:** evidence is logged in order and the scene is left as found. Moving a snare or a carcass before it is recorded weakens the case.
- **Watch the snare:** the strongest evidence is often catching whoever comes back to check it. The player places a camera, or watches from a hide, and waits.
- **Live animals first:** a snared animal that is still alive is freed, either by a careful shot through the wire or by darting it for the vet team. Freeing it costs evidence time and may tip off the poacher, but it is still the right thing and is rewarded in conduct.

### What the shooter can do (no person is ever a target or at risk)

| Intervention | Example |
| --- | --- |
| **Prove** | Photograph a camp, read a vehicle plate, log a handover from 800 m with the spotting scope |
| **Tag** | A tag round marks a parked, empty vehicle so the ranger team can follow it (preferred over disabling) |
| **Disable** | Shoot out the tyre of an unoccupied truck or the outboard engine of a boat with nobody aboard, or a generator, a radio mast or a floodlight; shatter a poison-bait container. Only with a clear backstop and nobody within the safety radius of the target or the bullet's path; the safety lock refuses anything else and says why |
| **Rescue** | Free a snared animal; dart a trapped or injured animal so the vet team can reach it |
| **Block** | Close a gate or drop a branch across a track so the authorities can arrive |
| **Signal** | Trigger the alarm that tells the ranger team "now" |

Tension comes from several sources:

- **Timing windows:** a convoy passes for 40 seconds, and a disabling shot needs the road clear.
- **Wind.**
- **Watchers:** spotters with binoculars, dogs that smell you, drones with limited arcs, optics that glint.
- **The Exposure meter.**

### Exposure and cover

The player's public identity is a licensed marksman, and **Exposure** is persistent. Being seen, leaving a shell casing, or letting a shot be heard near a camp raises it. High exposure pauses the Bench and lowers your public reputation; clean work lowers it again. This is the "secret" in secret missions, and it uses the same detection model as the animals.

### Campaign: three arcs

| Arc | Cases | Story |
| --- | --- | --- |
| 1. The Snare Line | 4 | Local poachers in Pine Ridge. Teaches watching a snare, chain of custody, tagging and safe disabling |
| 2. The Buyer | 4 | A trafficker network in Marsh Flats and Canyon Rim. Night work with a thermal optic, convoys, drones, poisoned baits and dead raptors |
| 3. Clean Numbers | 4 | Someone is falsifying the census to sell extra hunting tags and hide a poaching ring. The player's own census bands and collar data expose it. The final case is a multi-team handoff in Winter Valley |

### Handoff and consequences

A case ends when you hand the evidence to the **ranger team**. They arrive in the final minutes and make the arrests, shown at a distance with no violence on screen. The debrief then shows:

- your evidence score;
- the arrests made;
- what changed in the valley, such as fewer snares and lower poaching losses in the district's figures.

A weak case ends with the offenders escaping, and the case reopens later, harder.

## Game modes

| Mode | Players | Length | Description |
| --- | --- | --- | --- |
| Contract | 1 | 8–15 min | One part of the cull plan or one case; the unit of play on phones |
| Season | 1 | 30–45 min | Survey, plan, 3–4 contracts, report. The campaign of four districts |
| Quiet Bench | 1 | 10–20 min each | Case files; opens from clues and ethics standing |
| Academy | 1 | Self-paced | Lessons on zeroing, positions and natural point of aim, trigger and follow-through, ranging, wind and mirage, breathing, glassing, field sign, shot reaction and follow-up, cull plans and evidence (reuses `Lesson`) |
| Observation | 1 | Open | Camera and census only: count, photograph, learn; no weapon |
| Co-op | 2 | 10–20 min | Peer-to-peer spotter + shooter (see below); works across PC, phone and Quest |
| Daily Contract | 1 | 10 min | A seed from the date gives everyone the same valley and order; the result is a short code (with the assist tier) to share. No server |

### Spotter and shooter

| | Spotter | Shooter |
| --- | --- | --- |
| Sees | Spotting scope (wider view, finer marks), rangefinder, wind readings, the data book | Rifle scope only; no wind numbers by default |
| Does | Picks the target, ranges it, reads the wind, says when to send, watches the bullet's trace and impact, calls corrections | Finds the target, sets up, dials or holds, settles, squeezes, follows through |

**Call workflow**

1. **Target.** The spotter names it from reference points both players can see: "Doe group, left of the dead pine, third from left, the one following."
2. **Tally.** The shooter answers "Tally" (I see it) or "No tally".
3. **Range.** The spotter calls it: "Four-two-zero."
4. **Wind.** The spotter calls the hold: "Hold left zero point six."
5. **Ready.** The shooter dials or holds, settles, and says "Ready".
6. **Send.** The spotter says "Send it" in a lull, or "Wait" through a gust.
7. **Call the shot.** After the break the spotter calls the result: "Hit, reaction good", or "Miss, low left 0.3: correct right 0.3, up 0.2".

**UI**

- A radial call wheel: target, range, wind, hold, wait, send, abort, hit, miss.
- Optional voice over the existing WebRTC link.
- A shared **pin**: the spotter's mark shows on the shooter's scope as a faint caret, only when it is inside the shooter's field of view. The shooter still has to find the target.

**Solo players**

- **AI spotter.** It has a reliability setting, makes good calls, and sometimes misreads the wind in variable conditions. On the purist preset it never replaces the player's own reading.
- **"Spotter self".** Switch to the spotting scope, log your own call, then shoot.

## First-person experience and controls

### Camera and view

- **Stances:** standing, kneeling, sitting and prone, each with its supports, plus a lean to peek around cover.
- **Scope view:** one scope module with two backends: a narrowed field of view, or a render-to-texture lens. Both share the reticle, eye box, focus/parallax and vignette code. See Art direction and rendering.
- **Binoculars and spotting scope:** for glassing, reading, photographing and spotting impacts.
- **External views** appear only in the hide menu, the post-recovery shot replay (a flight trace) and the case board.

### The shooter's body

| Effect | Cause | Feel |
| --- | --- | --- |
| Sway | Breath cycle, pulse, position, support | A slow figure-of-eight; smaller prone on a loaded bipod, larger standing |
| Natural pause | End of each exhale | A couple of seconds of the steadiest hold: the best moment to break the shot |
| Held breath | Held input | Brief steadiness, then shaking and tunnel vision; worse than using the natural pause |
| Pulse and stress | Exertion, stakes, a first sight of the target ("buck fever") | Heartbeat in sound and haptics; a slow-breathing rhythm calms it |
| Fatigue | Climbing, long holds, cold | Less steady time; rest restores it |
| Cold and rain | Weather | Numb fingers: slower bolt, more sway, harder trigger control |

Comfort settings (mandatory for VR): reduced sway, a steady horizon, a fixed vignette.

### Sound and feel

- **Sound.** The world is muffled and near-silent while you settle. Breath and heartbeat duck the ambient sound. The shot breaks the silence and rolls through the valley as a terrain-shaped echo. At distance the impact sound arrives later, a delay you can hear. Animals answer with alarm barks, a woof or a flush of birds.
- **Haptics.** A soft pulse while holding, one sharp kick at the break, and a short pattern for "impact seen".
- **Camera.** A recoil jump and settle. No slow-motion bullet camera.
- **The moment after.** Two seconds of stillness, then the spotter's call (or your own), then the animal's reaction.
- **Replay.** After recovery, the replay shows the flight trace with wind-zone vectors, the drop, the hold you used against the ideal hold, and trigger and timing grades. Replay teaches. It never shows wounds.

### Controls by platform

| Input | Move / look | Scope and shot | Extras |
| --- | --- | --- | --- |
| PC (lead platform) | WASD + mouse; C cycles stance; X deploys support | Right mouse scope, wheel zoom, Alt+wheel dial elevation (or hold with marks), F focus, left mouse: press to take up slack, squeeze to break; Shift holds breath | Q/E lean, B binoculars, Tab case board, N data book; all keys remappable |
| Phone | Left-thumb stick, drag to look | SCOPE toggle, **gyro fine aim** (proven in Sixth Sky), fine-aim slider, FIRE as a hold-and-release squeeze, breath button | Left-handed layout, one-thumb mode |
| Gamepad | Left stick, right stick look | Left trigger scope, right trigger squeeze (analogue: slack, then break), bumper breath | Rumble heartbeat |
| Quest (WebXR) | Teleport or blink (no continuous locomotion by default) | Two-handed hold with the off-hand as a support; rest the rifle on virtual cover to cut sway; lift to the eye to enter the scope; analogue trigger squeeze; grip holds breath | Controller haptics for pulse and break (IronVanguard `buzz`) |

### Assist tiers

Assists change **information, not outcomes**: the bullet, the wind and the animals behave the same at every tier. Results and Daily Contract codes record which tier was used.

| Tier | Default on | What it gives |
| --- | --- | --- |
| Guided | Phone | An aim point shown in the reticle for the called range and wind; auto-focus (no parallax error); wind as a three-zone strip; the full clean-shot check shown |
| Standard | PC, VR | Dial or hold by hand; a range-card overlay; wind cues only, with an optional wind meter (gear) at your own position; the clean-shot check shown |
| Purist | Opt-in | No wind numbers; cold bore on; scope shadow; the clean-shot check cut down to backstop and person safety |

## Art direction and rendering

### Style

**Stylised-realistic and painterly.** Simple PBR: albedo, a combined roughness/AO map, and normal maps only on hero assets. Strong aerial perspective and a limited palette for each district. This style is cheap on phones, ages well and suits invented models.

For readability, the land is kept low in contrast and animals mid-contrast, with a soft rim light at dawn and dusk. How well animals blend into the background is a difficulty setting, never an accident of the art.

### Level of detail is zoom-aware

At 20× an animal 400 m away fills the screen as if it stood 20 m away. So every level-of-detail and culling choice uses **on-screen size with the active field of view, scope included**. Grass and small detail are rebuilt around the scope's aim point while zoomed.

Scoped view distance is 2.5 km for terrain, with a 6 km low-poly backdrop ring beyond it, and 1.2 km for animals and trees.

### Terrain

- **Size:** each district is 2×2 km of play space.
- **Heightmap:** a 16-bit 2049² source, generated offline from seeded noise plus hand-painted masks. Erosion is baked by a Node script in CI and the result is shipped as a file. The runtime only reads it, which keeps the simulation deterministic.
- **Chunks:** 128 m chunks in a quadtree, with 4 levels of detail chosen by on-screen error. Skirts hide the seams, and height is sampled in the vertex shader from one height texture.
- **Materials:** a splat map with 4 layers on phones and 8 on PC, from a KTX2 texture array. Cliffs use triplanar texturing on PC only.

### Foliage and wind

- **Trees:** instanced, with 3 levels of detail plus an octahedral impostor at far range. One draw call per species per level for each streamed cell.
- **Grass:** GPU-instanced clumps in a ring that moves with the camera and re-centres on the aim point when scoped. Density tiers are 0 (texture only), 0.25, 0.5 and 1.0.
- **Wind is one system.** Grass, treetops, mist, dust and mirage all read the same `wind.ts` field, through a low-resolution wind texture updated at 10 Hz.
  - Treetops sample the wind at their own height, so the mid-zone wind can be read from them.
  - Gust waves travel along the wind vector.
  - A test checks that the visual bend matches the simulated wind within 10°, so players never learn from cosmetic lies.

### Animals

- **Detail by range:**
  - close range (on screen, or scoped and under about 100 m): GPU skinning, about 4–6k triangles, 24 bones or fewer;
  - middle and crowd range: vertex-animation textures on instanced meshes (1.5k to 400 triangles), one draw call per species per level;
  - far range: impostor cards.
- **Animation:** the simulation drives a small set of clips that blend by state: graze, walk, trot, flee, alert (head up, stamp), bed, limp, hunch, fall.
- **ID cues** are slightly exaggerated beyond nature: body mass and neck, antlers and tines, rump patch and tail flag, the striped coats of young boar, and how far the young keep from the mother. Condition shows in coat sheen and posture.
- **No wounds.** Wounds never show; a limp clip and a trail of sign replace them.
- **Readability gate:** on a phone-high-tier device, at 12×, 400 m and in dawn light:
  - 90% of testers name the species and sex correctly;
  - 75% name the age class correctly.

  Cues never rely on colour alone.

### Lighting, time of day and weather

- **Lighting:** one directional light, hemisphere ambient, and a time-of-day sky lookup with 8 blended keyframes.
- **Fog:** height fog plus distance fog. Dawn mist sits in low ground and drifts with the wind, so it is a wind cue too.
- **Rain:** screen streaks plus a wet roughness change.
- **Snow:** a terrain splat blend.
- **No particle storms on phones.**
- **Night work** uses a **thermal or low-light optic**, rendered as a shader mode instead of real-time night lighting with many lights.

### Scope rendering

- **By platform:**
  - phones narrow the main camera's field of view, with the render-to-texture lens as an option on the high tier;
  - PC uses the render-to-texture lens;
  - Quest renders the lens once for both eyes, at 512² on Quest 2 and 768² on Quest 3, with its own lower detail bias.
- **While the scope is up,** the world outside the lens drops to its lowest tier.
- **Lens effects:**
  - eye box and vignette, and the focus/parallax rule;
  - chromatic fringe at the edge (PC only);
  - depth of field by focus distance (PC only);
  - **mirage**, a screen-space ripple in the scope pass only. Its speed and lean come from the target-area wind, and it shows only when the focus is set near the target distance.
- **Glint:** the player's own glint is a simulation signal. Watchers' optics glint as an additive sprite that follows the sun angle.

### Water and shadows

**Water** uses a sky cubemap reflection with a Fresnel term, two scrolling normal maps and a depth-tinted shoreline from a baked mask. There are no planar reflections; refraction is PC only.

**Shadows** depend on the tier:

| Tier | Shadows |
| --- | --- |
| PC | 2 cascades |
| Phone high, Quest 3 | One 1024 map fitted to the view or scope focus |
| Phone low, Quest 2 | Baked terrain AO plus blob shadows under animals |

Trees carry AO baked into their vertex colours.

### Budgets by tier (enforced by the performance probe in CI)

| Tier | Frame rate | Draw calls | Triangles on screen | Texture memory | Shadows | Render scale |
| --- | --- | --- | --- | --- | --- | --- |
| Phone low | 30 fps | ≤ 60 | 150k | 64 MB | Blob + baked AO | 0.5–0.75, governor |
| Phone high | 60 fps | ≤ 90 | 350k | 128 MB | One 1024 map | 0.75–1.0, DPR capped at 2 |
| PC | 60 fps (up to 144) | ≤ 250 | 1.5M | 512 MB | 2 cascades × 2048 | 1.0, governor |
| Quest 2 | 72 fps | ≤ 80 (multiview) | 250k | 128 MB | Blob | 0.8–1.0, foveation 2; scope 512² |
| Quest 3 / 3S | 72–90 fps | ≤ 120 | 500k | 256 MB | One 1024 map | 1.0, foveation 1; scope 768² |

Rules for all tiers:

- **Grass density:** 0.25, 0.5 or 1.0 by tier; Quest 2 always uses 0.25.
- **Full-detail animals:** at most 2 on phones, 4 on PC.
- **Animal draw calls:** 60 animals in 12 draw calls or fewer.
- **Heat:** the heat governor drops one tier after 2 minutes over budget.
- **Quality tiers:** Low, High, Ultra and Quest. The game detects the right one automatically, and players can change it in Settings.

### Asset pipeline and download budget

- **Models:** glTF 2.0 with **meshopt** compression and quantisation. Its decoder is smaller than Draco's, and it compresses animation too.
- **Textures:** **KTX2**, using ETC1S for albedo and masks and UASTC for normals and hero assets, with a PNG fallback.
- **Procedural first:** terrain, grass, rocks and sky are generated, and audio is synthesised as in IronVanguard. One reproducible bake script per district runs in CI.

| First-playable item (Pine Ridge) | Size |
| --- | --- |
| JS (three.js + game, gzipped) | 1.8 MB |
| KTX2 / meshopt decoders | 0.4 MB |
| Heightmap and masks | 3 MB |
| Terrain texture array | 6 MB |
| Trees and impostors | 3 MB |
| 3 species with animation textures | 4 MB |
| Scope, reticles, UI, fonts | 1.5 MB |
| Reserve | 5 MB |
| **Total** | **≤ 25 MB** |

Each later district is a pack of 8 MB or less. Packs load on demand and the service worker caches them for offline play. The GitHub Releases desktop package ships every district inside it.

## Technical approach

The architecture, the release pipeline (GitHub Pages and GitHub Releases) and the phase-by-phase build order are in [`DEVELOPMENT-PLAN.md`](DEVELOPMENT-PLAN.md). In summary:

- **Stack:** the same as Sixth Sky: Vite + TypeScript (strict) + three.js (WebGL2 now, WebGPU later), Vitest, GitHub Actions, a PWA service worker, `version.json` auto-update, guarded storage, versioned saves with migrations.
- **No server of any kind:** no backend, accounts or analytics. GitHub hosts the game (Pages) and the downloads (Releases).
- **Determinism:** the simulation code is pure and deterministic, with seeded random streams and no `Math.random`, so it can run in tests, Workers, headless balance runs and on the co-op host. IronVanguard's code uses `Math.random`; Ridgewatch deliberately does not.
- **Small state:** a district's state is small (counts by class, habitat, pressure, season, seed). That makes QR transfer of a whole valley practical, and a Daily Contract seeded by the date possible.
- **Saves:** any save shape change bumps `SAVE_VERSION` and adds a migration and a test, exactly as in Sixth Sky.

## Requirements

Priorities: **P0** = launch blocker, **P1** = launch target, **P2** = post-launch. IDs are `RW-xx` so they do not clash with Sixth Sky's `FR-xx`. RW-01 to RW-23 date from v0.1, with updated wording. RW-24 onward come from the expert review and the GitHub install decision.

### Shooting and fieldcraft

| ID | Requirement | Priority |
| --- | --- | --- |
| RW-01 | First-person only: standing, kneeling, sitting, prone, scope, binoculars and spotting scope. External views only in the hide menu, the post-recovery replay and the case board | P0 |
| RW-02 | Ballistics in a deterministic fixed-step simulation: gravity, drag, wind drift, a small spin drift, angle correction and cold bore, with zeroing and dial or hold | P0 |
| RW-03 | Three-zone wind field (near, mid, far, weighted toward far) with gust fronts and slope thermals. Every visual cue (grass, trees, mist, dust, mirage) reads the same field, and a test checks the match within 10° | P0 |
| RW-04 | Shooter body: breath cycle with a natural pause, held breath that degrades fast, pulse, stress ("buck fever"), fatigue and cold | P0 |
| RW-24 | Positions and supports (sticks, tree, pack, bipod with loading), limited by slope, with natural-point-of-aim drift | P0 |
| RW-25 | Trigger squeeze model (slack, then break); a jerk causes a small, repeatable shot error | P1 |
| RW-26 | Recoil and follow-through: seeing your own impact (splash, dust, reaction) depends on holding the sight picture; time of flight is visible and audible | P0 |
| RW-27 | Moving animals with lead marks; the clean-shot check allows moving shots only at walking pace and short range | P1 |
| RW-28 | Optics: magnification traded against field of view; first or second focal plane as a sidegrade; a focus/parallax dial that gates mirage; eye-box shadow (VR, purist) | P1 |
| RW-29 | Zeroing on paper in the Academy, a cold-bore offset per rifle, and a data book of the player's own corrections | P1 |
| RW-30 | Glassing with binoculars to find out-of-place shapes; a field-sign layer (tracks, rubs, wallows, droppings, browse) and alarm calls from other species | P1 |
| RW-31 | Hides built from local cover, whose effect changes with light and shadow; clothing works by outline and contrast | P2 |

### Animals, ecology and management

| ID | Requirement | Priority |
| --- | --- | --- |
| RW-05 | Animal awareness from sight (movement first), sound and scent, weighted per species, with five states, group roles and alarm spread | P0 |
| RW-06 | Ecology per district: populations by sex and age class, carrying capacity, browse impact, condition, predators with a landscape-of-fear effect, the invasive boar sounder structure, and a Health Index with a cause line | P0 |
| RW-07 | Cull plan by sex and age class, with seasons and closed periods, a forecast, violations and licence suspension | P0 |
| RW-08 | Clean-shot check (range, posture, overlap, safe backstop with no skyline, legal light); no hit marker; mark, wait, then follow; strike-site inspection; a tracking-dog handler; humane finish | P0 |
| RW-09 | Identification of species, sex, age class and condition through the scope, passing the readability gate | P0 |
| RW-10 | Non-lethal tools: relocation (short range, dose by weight, vet present, overheating risk, cost; never for invasive species); fertility control (small contained groups); tag and collar | P1 |
| RW-32 | Protected classes: the lead sow, sows with striped young, and females with dependent young; the young is taken before the mother | P0 |
| RW-33 | Census shown as an estimate with a confidence band from several methods, plus browse-impact plots that lead the Health Index | P1 |
| RW-34 | A recover, tag and inspect checklist; a fictional notifiable disease that starts from reported or sampled animals; density shows through falling condition | P1 |
| RW-35 | Hunting-pressure memory per district: animals shift toward night and keep a longer flight distance, recovering under light pressure | P1 |
| RW-36 | Predators managed with non-lethal tools; lethal action only on a named problem-animal permit; breaking a pack's breeding pair raises livestock conflict | P1 |
| RW-37 | Hare and waterfowl are never rifle targets: census, protection and cases only | P1 |
| RW-38 | Optional lead-free ammunition sidegrade; lead in remains lowers raptor numbers | P2 |

### Conduct, justice and safety

| ID | Requirement | Priority |
| --- | --- | --- |
| RW-11 | Quiet Bench case files with an evidence board, safe interventions and handoff | P0 |
| RW-12 | Exposure meter using the shared detection model, persistent between cases | P1 |
| RW-22 | Person-safety lock: no shot whose aim point or bullet path passes within a safety radius of a person, or that has no safe backstop; the lock explains each refusal; a test checks that no gore assets are in the build | P0 |
| RW-39 | Conduct score rewards passed shots, blank days with a good count and honest shot reports; concealing a wounding is the most severe penalty | P0 |
| RW-40 | Evidence scored on identifiability, logged time and position, a scale reference, an undisturbed scene and chain of custody; watching a snare to catch whoever checks it; live animals freed first | P1 |
| RW-41 | Disabling shots only on unoccupied equipment with a clear backstop; a tag round offered as the safer option | P0 |

### Modes, platforms, distribution and co-op

| ID | Requirement | Priority |
| --- | --- | --- |
| RW-13 | Campaign: 4 districts, season mode, 3 arcs of 4 cases | P1 |
| RW-14 | Academy lessons on the `Lesson` engine: zeroing, positions, trigger, follow-through, ranging, wind and mirage, breathing, glassing, sign, follow-up, cull plans, evidence | P0 |
| RW-15 | Touch controls with gyro fine aim, a hold-and-release squeeze, and left-handed and one-thumb layouts | P0 |
| RW-16 | PC controls (mouse and keyboard with dial and hold, remappable; gamepad with analogue squeeze) and Quest controls (two-handed rifle, rest on cover, lift-to-eye scope, teleport) | P0 (PC) / P1 (Quest) |
| RW-17 | Co-op spotter + shooter through peer-to-peer pairing | P1 |
| RW-42 | Co-op call wheel with standard calls, optional voice, a pin caret shown only inside the shooter's field of view, and impact calls | P1 |
| RW-43 | AI spotter for solo play, with a reliability setting | P1 |
| RW-44 | Assist tiers Guided, Standard and Purist that change information, not outcomes; the tier is recorded in results and Daily Contract codes | P0 |
| RW-45 | Shot replay after recovery as a teaching trace (wind vectors, hold against ideal, trigger and timing grades) | P1 |
| RW-18 | Daily Contract from a date seed, with a shareable result code | P2 |
| RW-19 | Observation mode (count and photograph, no weapon) | P1 |
| RW-20 | Versioned save with migrations; export, import and QR transfer of a whole valley | P0 |
| RW-21 | Browser game with no backend: installable, offline, self-updating | P0 |
| RW-52 | **PC install from GitHub, part 1:** the game installs as a desktop app from GitHub Pages (Chrome and Edge "Install app"), runs offline in its own window and updates itself | P0 |
| RW-53 | **PC install from GitHub, part 2:** every minor version is published as a GitHub Release with release notes from `CHANGELOG.md`, a zip of the web build, and desktop packages for Windows, macOS and Linux built in CI by a desktop wrapper | P1 |
| RW-54 | The desktop package keeps saves in a file on disk (with the same `SAVE_VERSION` and migrations); the game offers to import a browser save, and checks the GitHub Releases feed for a newer version, offering a download link and never updating silently | P1 |
| RW-23 | English first, French at public beta; subtitles for all radio; cues never rely on colour alone | P1 |

### Rendering and performance

| ID | Requirement | Priority |
| --- | --- | --- |
| RW-46 | All level of detail and culling uses on-screen size with the active field of view, scope included; scoped view distances as specified | P0 |
| RW-47 | One scope module with two backends (field of view, render-to-texture); lens resolution capped per tier; the world behind the lens at the lowest tier while scoped | P0 |
| RW-48 | Per-tier budgets for draw calls, triangles and texture memory, enforced by the performance probe in CI; quality tiers Low, High, Ultra and Quest, with a heat step-down | P0 |
| RW-49 | Animal rendering: skinned at close range, instanced vertex animation at middle range, impostors far; 60 animals in 12 draw calls or fewer | P1 |
| RW-50 | First playable ≤ 25 MB; each district pack ≤ 8 MB with KTX2 and meshopt, cached offline | P1 |
| RW-51 | Night work through a thermal or low-light optic shader; no real-time multi-light night scenes | P1 |

### Non-functional requirements

- **Privacy:** no accounts, no tracking, no analytics. Nothing leaves the device except peer-to-peer co-op traffic and the desktop package's check of the public GitHub Releases feed, which can be turned off.
- **Accessibility:** remappable controls, adjustable sway and hold time, high-contrast reticles, no cue that relies on colour alone, a one-handed touch layout, motion-comfort presets.
- **Offline first:** everything except co-op works offline after the first visit, and the desktop package works offline from the start.
- **Battery and heat on phones:** a 10-minute contract uses under 5% of the battery on high-tier phones, and the heat governor steps down a tier.
- **Tests:**
  - Vitest covers ballistics, wind (with the visual-match test), shot checks and the safety lock, ecology, plans, awareness, saves and cases.
  - A Playwright smoke test runs on desktop and phone profiles, and also against the desktop package.
  - The performance probe enforces the per-tier budgets.
  - An IWER-driven VR test runs like Sixth Sky's `e2e/vr.mjs`.

## Balance and acceptance tests

There is no server telemetry, so balance comes from headless simulation, as in Sixth Sky's bot-vs-bot runs. These tests are release gates:

| Test | Pass condition |
| --- | --- |
| Planned management | A bot following the proposed cull plan keeps every district Stable or Thriving over 200 simulated seasons, across 1,000 seeds |
| Wrong plan | A bot that culls only adult males cannot hold deer numbers: browse impact rises above its threshold within 8 seasons |
| No management | With no culling, every district with boar falls to Strained or Collapsing within 12 seasons |
| Overkill | A bot that takes every animal it sees collapses a district within 8 seasons and gets its licence suspended |
| Lead sow | Compared with a plan that protects lead sows, removing them spreads boar damage and raises breeding, in at least 80% of seeds |
| Predator cascade | Removing a district's wolves raises grazers above K within 6 seasons in at least 90% of seeds, and ends the landscape-of-fear recovery |
| Census | The census band contains the true count in at least 90% of seasons; in case scenarios, collared groups reveal hidden poaching losses |
| Ballistics | Simulated drop and drift match the range cards from the same model within 1%; a shot replayed from its seed is bit-identical |
| Trigger and follow-through | A scripted jerk shifts the group by a known amount; a held follow-through always shows the impact inside the scope view |
| Wind visuals | Grass and treetop bend match the simulated wind within 10° at sampled points |
| Awareness | A scripted player who stays downwind and low reaches 150 m of an unaware group on at least 80% of seeds; one upwind on an open ridge is detected on at least 90% |
| Safety lock | Across 10,000 randomised case scenes, no shot is allowed with a person within the safety radius of the aim point or path, or without a backstop |
| Cases | A scripted player can complete each case, and the case fails when a rule is broken (seen at the wrong moment, scene disturbed, weak evidence) |
| Readability | The identification gate passes in a playtest on a phone-high-tier device |
| Install | The GitHub Pages install and the Release packages start, play a contract offline and keep the save across an update, on Windows, macOS and Linux |
| Save safety | Every `SAVE_VERSION` migration test passes; an old save always loads |

## Phased development plan

The full plan is in [`DEVELOPMENT-PLAN.md`](DEVELOPMENT-PLAN.md). It covers the architecture, the release pipeline, 8 phases with PR-sized parts, the experience goal and gate of each phase, the order in which risks are retired, and playtest methods.

| Phase | Theme | Gate (short) |
| --- | --- | --- |
| 0 | Foundations and risk spikes | Installs on PC from GitHub; greybox valley + scope at budget on a phone; ecology model passes headless |
| 1 | The shot | "The shot feels good": fun 4 of 5 on PC; first GitHub Release with the desktop package |
| 2 | A living valley (vertical slice) | One full contract that testers want to replay; readability gate |
| 3 | Seasons and management | Players can explain why their valley changed |
| 4 | The Quiet Bench | Safety lock proven; "justice feels earned" |
| 5 | Breadth | All P0 playable; four districts |
| 6 | Together and VR | Co-op works; Quest at 72 fps |
| 7 | Beta and 1.0 | Balance, polish, accessibility; release 1.0 on GitHub |

## Success metrics

| Metric | Target | How it is measured without a server |
| --- | --- | --- |
| Reach | Downloads and installs | GitHub Releases download counts and GitHub Pages traffic |
| Return rate | 40%+ of playtesters return within 7 days | Recruited playtest groups |
| Session length | PC 25 min, phone 8–12 min | Opt-in "share my stats" file in playtests |
| Ecology balance | All acceptance simulations pass on every build | CI |
| Frame rate | 60 fps on PC and high-tier phones, 72 fps on Quest | Performance probe and a small device lab |
| Readability | 90% correct species and sex at 400 m, 12×, on phone high | Playtest |
| Understanding | 80% of testers can explain why their last valley grew or crashed | Playtest interview |
| Conduct | Testers pass up at least one shot per session on average | Opt-in stats file |
| Save safety | Zero lost saves across updates, in the browser and the desktop package | Migration tests |

## Risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Hunting content is sensitive for some players | Medium | Management framed by sex and age class, a conduct score that rewards restraint, no gore, no trophies, PEGI 12 target; a legal check before Phase 2 ends |
| Secret missions read as vigilante justice | Medium | Humans never targetable or endangered (safety lock); justice through evidence and handoff; the Bench's stated rule |
| Disabling shots read as dangerous | Medium | Unoccupied equipment only, backstop and safety radius enforced, tag rounds preferred |
| Ecology feels opaque ("the number went down, why?") | High | Forecasts, cause lines, browse impact as a leading indicator, an Academy lesson on how the valley works |
| Depth overwhelms new or touch players | High | Guided tier on phones, the Academy, the AI spotter; depth unlocks with the data book and sidegrades |
| Desktop packages: unsigned builds trigger OS warnings (Windows SmartScreen, macOS Gatekeeper) | Medium | The GitHub Pages install stays the recommended path; the release notes explain the warning; code signing is an open question |
| The desktop wrapper adds a toolchain and can drift from the browser build | Medium | The wrapper only loads the same `dist/`; the smoke test runs against the package in CI |
| Phone performance on large terrain at high zoom | High | Zoom-aware level of detail, instancing, impostors, field-of-view scope on phones, budgets in CI, dynamic resolution |
| Animals unreadable at distance on small screens | High | Exaggerated ID cues, rim light, readability gate in Phase 2 |
| Wind cues mislead players | Medium | One wind field drives both simulation and visuals, checked by a test |
| Slow pace loses short-session players | Medium | Contracts under 15 minutes; something worth glassing within 5 minutes (not a guaranteed shot) |
| VR shooting realism against comfort | Low | Stationary play, teleport, resting on cover, comfort presets |
| Reusing Sixth Sky code couples the two projects | Medium | Copy the code and let the projects diverge, or extract a small shared package later |

## Open questions

Decided on 2026-11-29:

- **Repository:** the game has its own repository, [RidgeWatch](https://github.com/alma92350/RidgeWatch), set up from the Sixth Sky template.
- **Distribution:** PC is the lead platform and installs from GitHub: from GitHub Pages (PWA) first, then from GitHub Releases (desktop packages).
- **Expert review outcomes:**
  - the cull plan works by sex and age class;
  - lead sows are protected;
  - there is no hit marker;
  - disabling shots are allowed only on unoccupied equipment with a backstop;
  - assists change information, not outcomes.

Still open, with the recommended answer first:

- [ ] **Desktop wrapper for GitHub Releases:** Tauri (small packages of about 10 MB that use the system's web view, but it adds a Rust toolchain in CI), or Electron (about 100 MB per package, but it bundles Chromium, so WebGL and WebXR behave the same everywhere)? Or a zip plus the PWA link only?
- [ ] **Code signing** for the Windows and macOS packages (removes OS warnings, costs a yearly certificate), or unsigned with instructions?
- [ ] **Humans as targets:** people are never targetable or endangered. Keep this strictly (recommended by the review), or allow a dart at a fleeing suspect?
- [ ] **Name:** keep **Ridgewatch**, or choose another? The name lives in one file.
- [ ] **Default assist tier on PC:** Standard (recommended), or Guided for everyone at first launch?
- [ ] **Species in Phase 2:** deer and boar only (recommended), with predators in Phase 5, or wolves earlier for the landscape-of-fear story?
- [ ] **Quest timing:** a mostly still game suits VR. Keep VR in Phase 6, or move it to Phase 3?
- [ ] **Monetization:** fully free (as Sixth Sky is today), or optional cosmetics through a signed unlock code?
- [ ] **Voice in co-op:** voice over WebRTC (works between friends with no server), or the call wheel only?
- [ ] **Animal depiction:** one soft depiction for everyone, or a "plain" option for players who want less stylised animals?
