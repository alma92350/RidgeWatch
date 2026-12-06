# Changelog

Every update that is deployed bumps the minor version (0.1 → 0.2 → 0.3 …). The running version is shown at the bottom of the menu (`v0.1.0`), and the "Update ready" banner names the new one. Newest first.

## 0.50.0 — 2026-12-06

**Quest 2 fixes (owner report from the headset).**

- **Teleporting works with your hand held level.** The teleport is now a thrown arc from the left hand, drawn with a marker where you land.
  - A level hand lands several metres ahead; raise it to reach up to 30 m.
  - The old straight ray missed the ground unless you pointed down, so you could not move.
- **A way out of VR: hold B and Y together for 1.5 s** to go back to the menu.
  - The Quest button only opens the headset's own menu over the game.
  - While that menu is open, the hunt now pauses, and it says so when you come back.
- **Every button answers.** You feel a tick in the hand and see a caption with what the button did: the dial setting for X, Y and B, or a note when A or the left trigger has nothing to act on (A calls the tracking dog only after a hit).
- The controls card lists the exit.

## 0.49.0 — 2026-12-05

**The Quest 2 VR hunt, more complete.**

- **Binoculars in VR.** Raise your left hand to your eyes to glass at 7×. You see two round fields, steadied a little, with black around them. Lower the hand to put them away.
  - Groups you find through them are spotted, as on the screen.
  - The trigger does not fire while they are up.
- **Walk instead of teleporting.** This is a comfort setting ("VR: moving" in Settings), or click the left stick in the headset to switch.
  - The left stick walks where you look, at up to 1.4 m/s standing, 0.6 crouched and 0.3 lying down.
  - A light push is a silent creep.
  - A vignette narrows the view while you move.
  - Your choice is saved.
- **Teleports no longer sound like sprinting.** A teleport used to count as a 300 m/s dash, which spooked every animal around and flushed the birds. It now counts as a walk to the spot.
- **A controls card** floats ahead of you at the start of a VR hunt. It goes once you first lift the rifle to your eye.
- **Captions in the headset.** New lines from the instructor, the spotter and the hunt show low in your view for a few seconds, even while you aim, when the wrist panel hides.
- **The instructor gives VR instructions**, such as "your left hand to your eyes", instead of keyboard keys.
- Save version 21 (the movement setting; old saves load and start on teleport).

## 0.48.0 — 2026-12-05

**Better-looking animals in the scope and the binoculars.**

- **New deer and boar models.** They are smooth-shaded, where the old ones were faceted. The new shapes have:
  - a deep chest and rounded haunches;
  - jointed legs with knees, hocks and dark hooves;
  - a head with a muzzle, nose, eyes and cupped ears.
- **The coat is shaded:** dark along the back and pale under the belly, with faint mottling. A backlit animal is now a dark shape, no longer black.
- **Identification cues are clearer:**
  - the deer's pale rump and throat;
  - spots on fawns;
  - antlers that curve and tip forward with a grazing head;
  - the boar's wedge head, snout disc, bristle colouring and pale shoulder crest on males;
  - striped piglets.
- **The binoculars show two overlapping round fields**, as through real binoculars, across the whole screen.
- **The rifle scope's lens** has a soft vignette toward its edge, and is antialiased on PC. Animal edges stay clean at 20×.
- The models keep the hit body's proportions, so the bullet still meets what you see. The low phone tier and Quest 2 get a lighter version of the same shapes, which keeps every tier inside its triangle budget.

## 0.47.0 — 2026-12-04

**Fix: the finishing shot on a wounded animal.** A wounded animal found lying up is drawn low in the grass, but the bullet was still checked against its standing body, about half a metre higher. A careful shot at the chest you could see passed under it, even from a few metres. The game then treated the miss as a new shot, and the animal "ran off with the group".

- A bedded animal (wounded, or resting at midday) is now hit where it is drawn.
- A missed finishing shot keeps the same follow-up: the animal gets up and goes on, still wounded, and you follow it again.

## 0.46.0 — 2026-12-04

**A field instructor** beside you on every solo outing (on by default; Hunt panel, "Field instructor"). Where the AI spotter helps with the shot, the instructor teaches the stalk. It reads the same sight, scent and hearing numbers the animals use, so its warnings are exactly what they would notice:

- **Freeze** when a head comes up and looks your way, and **move** again when the heads go down.
- **Wind:** when your scent is drifting to a group, which way to circle so the breeze blows from them to you. It also warns when the air is too still to hide your scent.
- **Noise:** when they can hear your steps, slow down.
- **Outline:** when you show against them standing, get low and keep cover behind you. It also warns when the sun makes your scope flash.
- **A good stalk:** within range and unnoticed, settle into a rest and wait for a broadside adult. Too far: close in, or take a steadier position.
- **Sign:** it points out sign at your feet, and after you read it, explains what slots, droppings and rooting say.
- **After a group bolts:** which sense gave you away (scent, sight or sound).
- **Tips** when nothing is near: glassing, wind checks, where animals are at each time of day.

It speaks in the spotter's subtitles, a few seconds apart, with no new buttons on screen. On the purist tier it gives no distances. Save v20 (`settings.instructor`; existing saves get it on).

## 0.45.0 — 2026-12-04

Phase 7, part 7.5: **release preparation.** Phase 7's build work is done. The 1.0.0 release waits for the beta's feedback and the checks only people and devices can do (see `docs/ACCEPTANCE.md`).

- **Every old save is tested.** A save from each of the 19 save versions, written by that version's own code, is loaded on every update:
  - by the tests;
  - in the browser, from storage, as the version left it.
- **Every Quiet Bench case is tested both ways.** Each of the 12 cases is now checked to fail when a rule is broken.
- **README:** how to install on PC, Android, iPhone and Quest, and what offline, updates and saves mean for players.
- **Release checklist** (`docs/ACCEPTANCE.md`): every PRD acceptance test, with what checks it and what still needs people or devices.
- **Trailer clips:** `node e2e/trailer.mjs` records five scenes (the menu, the valley at dawn, glassing, the scope, steel at 400 m).

## 0.44.0 — 2026-12-04

Phase 7, part 7.4: **comfort and accessibility.** It's in Settings, under "Comfort and accessibility".

- **Presets:** Standard, or Comfortable. Comfortable gives half the sway, a 6-second steady hold, the steady view and the VR vignette.
- **Aim sway** from 50 to 100%, and a **steady breath hold** from 3 to 6 seconds.
  - These make the shot easier, so a Daily Contract code shows them with a C after the tier (for example `STDC`).
  - Friends comparing codes are told when one of them had a steadier aim. Older codes still read.
- **Steady view:** behind the scope, the reticle sways across a still picture instead of the whole picture moving. The bullet goes where the reticle is, as before.
- **High-contrast reticle:** a light halo around the lines, readable on dark ground (on screen and in the headset).
- **VR: a fixed dark edge** on the view, for players who feel motion in a headset.
- **Touch layouts for phones:**
  - **Right hand** (as before) or **Left hand**, which mirrors the controls so FIRE is on the left.
  - **One thumb** (right or left): Walk, the "⋯" tray and the context buttons join Scope and FIRE on one side.
  - The labels stay readable, and the controls still cover about 7% of the screen.
- **Keyboard:** a test now checks that Tab reaches every main button and that each focused control shows a focus ring.
- The beta stats file now includes the comfort settings and the volume.
- Save version 19 (comfort settings). Older saves load with the standard values.

## 0.43.0 — 2026-12-04

Phase 7, part 7.3: **polish and load times.**

- **The whole game works offline from the first launch.** Installing now caches every part of the game.
  - Before, a part you had never opened (the hunt, the range, the cases) was only cached the first time you used it online.
  - Each release refreshes the cache and keeps the previous release's files, so a game that is still open keeps working while it updates.
- **Volume** in Settings (0 to 100%; 0 turns the sound off). A save with sound off starts at 0.
- **A cleaner mix.** All sounds now pass through one limiter, so the shot no longer clips, and the valley's ambience stays well under the alarm calls.
- **Sound pauses** when the game is hidden or minimised.
- **Load budgets checked on every update:**
  - the first visit downloads under 75 kB (gzip) before the menu shows;
  - the 3D engine stays under 140 kB;
  - the whole game stays under 330 kB.
- **Install checks on every update:** the checks Chrome uses to offer "Install app", the time to the menu, and a first hunt started with the network off.
- Save version 18 (the volume). Older saves load as before.

## 0.42.0 — 2026-12-04

Phase 7, part 7.2: **balance tooling.** Nothing changes in play; these are tools for tuning the game during the beta.

- **Shot balance report** (`npm run balance`): the chance of a clean break landing in a deer's vitals, for every stance and support, at 100 to 400 m. It covers the natural pause and a held breath, and adds the AI spotter's wind call. It uses the game's own body model and checks the design targets, for example:
  - prone on a pack usually connects at 300 m;
  - standing unsupported at 200 m is a poor choice;
  - inside every position's ethical range, a clean break is nearly sure.
- **Ecology targets now pass or fail** (`npm run ecology -- --check`). Every pull request runs 100 seeds and the shot report. A weekly workflow runs 1,000 seeds.
- **Beta stats aggregator** (`npm run beta-stats -- <folder>`): sums the stats files players attach to playtest issues. It reports grades and mean scores by assist tier, the most common violations, season health and Daily Contract tries.

## 0.41.0 — 2026-12-04

Phase 7, part 7.1: **open beta.**

- **The menu says Beta** beside the version, and a new "Open beta" panel explains what that means.
- **Give feedback:** opens a GitHub playtest form with the version, platform and quality already filled in. It asks how much fun it was, whether you went again, whether you could tell why you missed, and what was confusing or broken.
- **Report a bug:** opens a short bug form, with a box for a blocker.
- **Download my stats:** a small file you can attach to your feedback. It holds grades, scores, seasons, Daily Contract averages and your settings. It never holds your name, dates or codes, and the game never sends it anywhere.
- **For the repository:** playtest and bug issue forms, and a beta discussion form.

## 0.40.0 — 2026-12-04

Phase 6, part 6.6: **French, captions and an accessibility audit.** Phase 6 is now built.

- **Français:** choose it in Settings. A French browser starts in French; an existing player stays in English until they choose.
  - Translated: the menus, the hunt's on-screen information, the buttons, the spotter's and the AI spotter's calls (ranges said in French digits, "Tourelle en haut deux virgule quatre"), the captions and the Daily Contract.
  - Still in English: the long texts (lessons, cases, the field log's stories). Settings says so; they will be translated for the public beta.
- **Captions for sounds** (on by default, in Settings):
  - an alarm call, what it was, how far and which way ("[Deer alarm bark, far off, south-west]");
  - where a round struck, shown when the sound arrives.
- **Never colour alone:** the clean-shot check now shows ✓, ! or ✕ beside its colour.
- **Accessibility audit:** a new `e2e/a11y.mjs` runs the axe checks (WCAG 2.1 AA) on the menu and in the hunt, on PC and on a phone. It found no serious problems and now runs in CI. One meter's label was fixed.
- **Phone:** in French, the round touch buttons use a smaller label so "Jumelles" and "Marcher" fit.
- **Saves:** save version 17 adds the captions and language settings. Old saves load with captions on and English.

## 0.39.0 — 2026-12-04

Phase 6, part 6.5: **the Daily Contract.**

- **"Daily Contract"** in the Hunt panel: the same valley, herd and order for every player that day. The day is the UTC date, so it changes at midnight UTC. There is no server: the date is the seed.
- **A code to share:** the report gives a code such as `RWD-20261204-B77-1of1-STD-T1-K7Q2`. It holds the day, the conduct grade and score, the order filled, the assist tier and the number of tries.
- **Tries:** the game keeps your best try of the day, and the code says how many tries you took.
- **Compare a friend's code:** paste it in the Hunt panel to see their result next to yours, with a note when you played on different tiers. Case and stray spaces don't matter. A mistyped character is caught.
- **Honest about it:** the code catches typos but cannot stop an edited result, and the game says so.
- **Saves:** save version 16 keeps the last 14 days of Daily Contract results. Old saves load with none.

## 0.38.0 — 2026-12-04

Phase 6, part 6.4: **hunting in VR on a Quest headset.**

- **"Hunt in VR (headset)"** shows in the Hunt panel only where the browser can start a VR session, such as the Quest's own browser. It starts a practice hunt in the headset.
- **Two-handed rifle:** the rifle follows your right hand and points toward your left hand on the fore-end.
- **Lift it to your eye to look through the scope.** The lens shows the magnified view. It darkens if your eye is too close, too far or off to the side, as a real scope does.
- **Your body is the controller:** kneel or lie down in the room and you kneel or lie down in the valley. Rest the fore-end against a tree trunk, or on the ground when lying down, to steady it.
- **Controls:**
  - Right hand: the trigger squeezes and fires, the grip holds your breath, the stick zooms up and down and snap-turns 30° left and right, A calls the dog, B sets the dial back to zero.
  - Left hand: push the stick forward to aim a teleport and let go to move there; the trigger inspects or acts; Y and X dial up and down; hold the grip and flick the stick to dial the wind.
- **Comfort:** no walking with the stick; teleports and turns fade briefly through dark; the head never sways, only the view in the scope does.
- **The wrist panel** on your left hand shows the rifle, the dial, your stance and the latest calls. It hides while the rifle is at your eye.
- **Haptics:** the controllers kick when a round goes off.
- **Quest tiers:** Quest 2 and Quest 3 get their own detail levels and lens sizes (512² and 768²), chosen from the headset.
- **Tests:** a new `e2e/vr.mjs` drives an emulated Quest 3. It checks the scope going live at the eye, kneeling, the trigger, a snap turn, a teleport and leaving the session.

## 0.37.0 — 2026-12-04

Phase 6, part 6.3: **the AI spotter** for solo hunts.

- **Choose one** in the Hunt panel: Steady (nearly always right), Fair (sometimes off in the gusts) or Shaky (a beginner beside you). It is off by default.
- **The call sequence:** settle on an animal in the scope and it names it ("Target: adult female deer, to your north-east"), calls the range ("Three-seven-zero"), then the dial and the wind hold. After that it says "Wait. Gust." through a gust and "Send it." in a lull.
- **After each shot** it calls a hit, or a miss with the correction.
- **Its readings stray** with its reliability, and more in gusty air. A shaky spotter sometimes sends you in a gust.
- **On the Purist tier** it names targets and calls ranges and shots, but never reads the wind for you.
- **Where it works:** the practice hunt, contracts and season outings with a rifle.
- **Saves:** save version 15 adds the setting. Old saves load with the spotter off.

## 0.36.0 — 2026-12-04

Phase 6, parts 6.1 and 6.2: **co-op, spotter and shooter.**

- **Pair two devices** in the new Co-op panel. One player hosts and shoots; the friend joins and spots. You swap two codes (copy them, or scan the QR codes). Nothing passes through a server. The host's valley, weather and rifle are used.
- **The spotter** sees the same valley and animals, with:
  - a stronger spotting scope (15×);
  - a rangefinder;
  - the wind along the shooter's line;
  - the firing solution from where the shooter stands.
- **The mark:** P (or a click, or MARK on a phone) puts a mark on what the spotter's scope is on. It shows in the shooter's scope as a small yellow caret, but only when the mark is inside the lens: the shooter still has to find the target.
- **Calls:** keys 1–9 or buttons. Target, range ("Four-two-zero"), wind ("Hold left zero point six"), hold, wait, send, abort, hit, and miss with the correction back ("Miss, low left 0.3: correct right 0.3, up 0.2"). The shooter answers with Tally, No tally and Ready (1–3). Every call shows as a subtitle on both screens.
- **Watching the shot:** the spotter sees each round's trace and strike.
- **Seeing each other:** both players see each other in a blaze-orange vest.
- **Leaving:** if the host leaves, the spotter goes back to the menu; if the spotter leaves, the shooter carries on alone.

## 0.35.0 — 2026-12-04

- **A compass** next to the Menu button: a dial with north in red and the heading you face (for example "NE 31°"), so the directions in the hints and tracks ("the freshest toward the north-east") can be followed.
- **Fixed: walking with the arrow keys sometimes went sideways or did not stop.** A key could stay "held" when the browser lost its release: when the window lost focus, the mouse was freed, or Cmd was held on a Mac. Every key now lets go in those cases. The arrow keys also no longer move a menu list left focused.
- **The arrow keys now walk with the binoculars up**, like W A S D. They still turn the dial with the rifle scope up.

## 0.34.0 — 2026-12-04

Phase 5, part 5.10: observation, hides and lead-free ammunition. **Phase 5 is complete.**

- **Observation mode** (Hunt panel, "Observe"): walk the valley with a camera instead of a rifle. The trigger takes a photograph, and nothing is ever fired. Each kind of animal you photograph (species, sex and age) goes into your **field journal**, which keeps the number of kinds, your best outing and your photographs.
- **Hides:**
  - **High seats** stand near the herds' home ranges. Press E beside one to climb it: you see further, and your scent carries over the animals.
  - **Brush hides:** where at least two trees stand close, press E to build one (20 seconds). It hides you best in shade, at dawn and dusk.
  - Both work only while you keep still. Moving gives away most of the cover.
- **Lead-free ammunition** (Range panel): a sidegrade, a little faster and a little more drag. Lead left in gut piles poisons birds of prey: the board now shows the valley's birds of prey, and the season report counts your lead shots.

## 0.33.0 — 2026-12-04

Phase 5, parts 5.8 and 5.9: the Quiet Bench's second and third arcs.

- **Arc 2, The Buyer** (Marsh Flats and Canyon Rim), a trafficker network:
  - **Dead kites:** dead birds of prey around a poisoned bait. Record them, catch the refill on camera, then shatter the bait.
  - **Lights on the water** (night, thermal optic): crates loaded onto a boat at the reeds. Record the loading, then put the outboard out while the boat is empty.
  - **The convoy:** two trucks and a drone on the rim. Read both plates and tag the lead truck.
  - **The buyer's yard** (night): the handover, the radio mast put out, the gate closed.
- **Arc 3, Clean Numbers**, a falsified census used to sell extra tags:
  - **The turned camera:** the official census camera turned away from the trail.
  - **Plots in the dark** (night, Marsh Flats): browse-plot markers pulled up.
  - **Tags for sale** (Canyon Rim): the sale, and the buyer's truck tagged.
  - **The whole ring** (Winter Valley): the finale, a handoff to three ranger teams.
- Cases now play in their own valleys, and night cases use the thermal optic. People show white through it, and the safety lock still refuses any shot near them.
- Camera traps can watch baits, plots, crates and the census camera, not only snares.
- **Fixed:** a case scene could be placed under the lake in a wet valley. Case scenes now always stand on dry, flat ground.
- **Fixed:** on PC the case's objective box sat under the case bar. It now sits below it.

## 0.32.0 — 2026-12-04

Phase 5, parts 5.6 and 5.7: disease, weather and night work.

- **Weather and light:** choose them in the Hunt panel for the practice hunt and the field course: clear dawn, rain, snow, fog, night, or as forecast. Season outings get the season's weather.
  - **Rain** masks your steps and your scent, but cold, wet hands sway more.
  - **Snow** covers the ground and muffles your steps.
  - **Fog** hides you, and hides the animals from you.
  - **Cold** slows the cartridge, so long shots strike a little low; the rifle is zeroed at 15 °C. The HUD names the weather and the temperature.
- **Night work with a thermal optic:** after dark the scope shows a thermal image, with warm bodies in white over a grey world. Boar may be taken at night; deer never.
- **A boar disease (invented, not a real illness):**
  - In crowded boar country with worn habitat an outbreak can start unseen, and dead boar turn up in the valley. Walk up and press E to report one to the vet.
  - A confirmed case opens an **alert**: every boar you recover is sampled, the Health Index counts the alert against the valley, and with more positive samples a **movement ban** cuts the season's grant.
  - Reported and under the orders, the outbreak burns out; left alone, it spreads and kills boar. The season board and report show it.
- Saves move to version 13 (your weather choice and the season's disease record).

## 0.31.0 — 2026-12-04

Phase 5, parts 5.4 and 5.5: wolves and the wild neighbours.

- **Wolves are now in the valley.** A pack patrols its range. Deer and boar keep away from it, and they bolt when a wolf comes close: the landscape of fear. Without wolves, the same culls leave more browse damage and poorer habitat.
- **Wolves and the farms (season board):**
  - Wolves sometimes take sheep at the valley's edge, more when wild prey is scarce or a pack has been broken.
  - Three tools reduce the attacks without shooting: guard dogs, electric fencing, and removing carcasses and feed. Each costs funds every season.
  - If attacks stay high for two seasons with tools in place, a **problem-animal permit** lets you take one wolf. Any other wolf shot is a rule break.
- **Bear, foxes, hares and ducks** share the valleys and flee you. They are protected and never targets: the scope names them as protected, and a shot at one costs the contract 40 points and counts as a rule break.
- **Small game on the census:** hares, foxes and waterfowl show how the ground and the wetland are doing.
- Saves move to version 12 (the season's predator record).

## 0.30.0 — 2026-12-04

Phase 5, parts 5.1 to 5.3: three new valleys of Alder Reach.

- **Marsh Flats:** low reed beds between shallow pools, few trees, long open views. Boar country.
- **Canyon Rim:** dry, flat-topped terraces cut by steep, winding canyons. Long shots across the gaps, in red rock and dry grass.
- **Winter Valley:** high, snowbound hills, dark conifers and a frozen lake. Deer on the move, and no boar.
- Choose the valley in the Hunt panel for the **practice hunt** and the **field course**. Each valley has its own ground, colours, trees and herd. Contracts, season mode and the Quiet Bench cases stay in Pine Ridge for now.
- All four valleys are stored for offline play when the game installs (about 0.5 MB each).
- Saves move to version 11 (your valley choice is remembered).

## 0.29.0 — 2026-12-03

Shots flying over a target after walking closer (owner report).

- **Fixed: walking with the arrow keys turned the scope's elevation dial.** In the field the arrow keys both walked and turned the dial, so holding ↑ to walk closer also clicked the dial up (about 3 mrad a second on a repeating key). The next shot then flew high over the target into the ground behind it.
  - With the scope down, the arrow keys only walk.
  - With the scope up, they only turn the dial.
  - The dial line on the left always shows where it is, and Backspace sets it back to zero.
- On the field course, a miss with the dial off zero now says so: "Your dial is at 2.4 up and 0.0 right … Backspace sets it back to zero."

## 0.28.0 — 2026-12-03

Shots that silently did nothing (owner report: "once I moved, I cannot shoot the cardboards any more").

- **Fixed: after using the binoculars, the rifle would not fire.** Raising the binoculars (B) and then pressing the scope key brought up a view that looked like the rifle scope, but the game still thought the binoculars were up and ignored the trigger, with no message. Now the scope key (or the Scope button, or the right mouse button) switches straight from the binoculars to the rifle scope, at the magnification you had. If you do press the trigger with the binoculars up, the game says "Lower the binoculars (B), or press the scope key, to shoot."
- This affected every mode with binoculars: the hunt, contracts, season outings and the field course.
- **The field course says why a shot missed:** "the round hit the ground 22 m short: a rise is in the way" (move to see the whole board, or lie down where the ground is clear), "it dropped at this range" (dial up or hold over), or "it went past the board". R shows the replay.

## 0.27.0 — 2026-12-02

The field course (owner request: practise in the real valley, with no fleeing animals).

- **Field course (cardboard targets)** in the Hunt panel: six cardboard deer and boar silhouettes on stakes, set out across Pine Ridge from about 60 to 400 m, on real ground, at different angles. **No animals**, so nothing runs off.
- Everything from the hunt works: walking, positions and supports, wind, breathing, the binoculars, the scope and the range card.
- Each board has a **vitals ring**. The scope shows which target you are on and how far it is. After the shot:
  - the hole stays on the board;
  - the log scores it: in the vitals ring (a clean shot) or on the body (a wounding shot), with how far from the ring's centre ("9 cm high and 4 cm left");
  - a miss says so;
  - **R** opens the shot replay for any shot.
- With the optics down, a line keeps count: how many targets you have hit in the vitals.

## 0.26.0 — 2026-12-02

Animals bounding on the spot (owner report).

- **Fleeing animals no longer get stuck at the edge of the valley.** A group that bolted toward the edge stopped dead there while still "fleeing": it bounded up and down on the spot, and the scope's check said "moving too fast". Now a fleeing animal that reaches the edge runs along it, whichever way takes it farther from you, and breaks out of a corner along the other edge.
- **A hit animal stays in the valley.** One that ran toward the edge used to run on out of the valley, so the game said it had gone while the rest of its group stood bounding in front of you. Now it goes down at the edge, where you can follow up and recover it.
- **Groups settle at least 220 m from the edge,** so a flight has room.

## 0.25.0 — 2026-12-02

Finding the animals (owner report: "I can't find any animals, even in the practice hunt").

- **The herd starts where you can glass it.** Groups used to settle anywhere 200–900 m away, mostly behind folds of the hills, where a deer is two or three pixels across. Now groups settle 180–650 m from the start, on open ground with a clear line of sight from where you stand, and apart from each other. A test checks that at least three groups are in view from the start in 19 of 20 hunts.
- **Glassing spots them.** Sweep the open ground with the binoculars (B) or the scope. Any group in the view and in clear sight within 900 m is spotted: "Spotted: a group of 4 deer, about 420 m to the north-east." On Guided and Standard a line then points to the nearest spotted group ("380 m · 25° left") whenever you lower the optics; Purist gives only the spotting line.
- **Sounds give groups away.** Every half minute or so you hear a deer bark or boar rooting from the direction of the nearest group you have not found yet.
- The same applies to contracts and season outings.

## 0.24.0 — 2026-12-02

Playing without a mouse (owner report: a touchpad).

- **The scope key now toggles:** press it once to raise the scope and it stays up; press it again to lower it. Before, you had to hold the key, which is hard on a touchpad while aiming with the other hand. Holding the right mouse button still works for mouse players.
- Prefer holding? Settings › "Scope key toggles" turns it off. Old saves get the toggle (save version 10).

## 0.23.0 — 2026-12-02

Keyboards other than QWERTY (owner report: AZERTY).

- **Keys are named as your keyboard prints them.** Controls have always followed the physical position of the keys, so on an AZERTY keyboard you walk with Z Q S D. But the hints and the controls panel named keys as on a QWERTY keyboard: "Z: scope" while the scope sat on the key printed W, so pressing Z walked forward instead of raising the scope. Hints and the controls panel now read your layout (Chrome and Edge report it; elsewhere the game learns it from the keys you press). On AZERTY the hint reads "Z Q S D walk · W: scope · A: scent".
- Nothing moves for QWERTY players. The scope key can still be changed in Settings › Controls.

## 0.22.0 — 2026-12-02

Phase 4, parts 4.3 to 4.6: the Quiet Bench's cases, and Arc 1, The Snare Line. Phase 4 is complete.

- **How a case opens:** once the Bench has invited you, wire on a game trail turns up during an ordinary hunt. Look closer (E) and the Bench opens a case file. Animals that go missing from your collared groups open it too.
- **Case files** in the Bench panel: the briefing, what the Bench wants you to learn, and the record of each case (closed with its evidence score, or reopened and harder).
- **Arc 1, The Snare Line** (Pine Ridge), four cases:
  1. **Wire on the trail:** record the snares as found, free the live deer, set a camera trap, and catch whoever comes back to check the line.
  2. **The night truck:** read the plate, tag the truck with a tag round while it stands empty, and photograph the driver setting a snare.
  3. **The camp:** record the camp and put out the generator and floodlight while nobody is near. Keep the dog downwind of you.
  4. **The handover:** photograph the handover, read the buyer's plate, close the gate, and signal the rangers.
- **Evidence the way wardens work.** Photographs through the scope or binoculars (P) are scored on:
  - how identifiable the subject is (plates and actions; faces are never recorded);
  - logged time and position (the scope logs both; binoculars only estimate);
  - a scale card placed beside a small subject (E);
  - an undisturbed scene.
  Touching a snare before it is recorded weakens the case and can tip the poacher off. A camera trap (E) catches whoever comes back.
- **Safe interventions, all through the safety lock:**
  - a **tag round** (U) marks an empty truck so the rangers can follow it, the preferred option;
  - **disabling** a tyre, generator, floodlight, radio mast or poison bait, only with nobody within 8 m;
  - **rescue:** free a live snared animal;
  - **block:** close a gate;
  - **signal** (K): the rangers arrive about 90 seconds later and make the arrests, seen at a distance.
- **Watchers** (lookouts, patrols, dogs) notice you by the same rules as the animals. Seen twice and the case fails. **T** speeds up time while you watch a snare.
- **The debrief** shows the evidence board, the outcome, the arrests and the change in Exposure. A weak case lets them walk, and it reopens later, harder (they come back sooner).
- On phones, Photo and Signal sit at the bottom; Tag round and Watch ×6 are in the ⋯ tray.

## 0.21.0 — 2026-12-01

Phase 4, parts 4.1 and 4.2: the foundations of the Quiet Bench.

- **The person-safety lock.** In any scene with people, the scope predicts the shot's whole flight and refuses it when:
  - the aim point is on or within 30 m of a person;
  - the bullet's path, to where it would come to rest, passes within 30 m of anyone;
  - there is no backstop within 80 m behind the target.
  It always says why. People are never targets. Tested over 10,000 randomised scenes: no unsafe shot is allowed.
- **Watchers:** spotters with binoculars, dogs, patrols and drones notice you by exactly the same rules as the animals (one shared detection model), each with their own senses and field of view. A dog smells you downwind; a spotter scans with binoculars; a drone watches a cone below it.
- **Exposure:** being seen, being suspected, or a shot heard near a watcher raises it, and it persists between cases. Clean, quiet work brings it down. At 70 the Bench pauses.
- **The Quiet Bench** panel in the menu shows your standing. The Bench invites only players whose recent conduct is clean (an average of 65 or more, no violation in the last three contracts) and whose Exposure is low. Cases arrive in 0.23.0.
- A content test checks the build: no wound or gore assets or text, and no real firearm, optic or agency names.
- Saves move to version 9 (old saves load as before).

## 0.20.0 — 2026-12-01

Phase 3, parts 3.5 and 3.6: the toolbox, and season mode end to end. Phase 3 is complete.

- **The Wren dart rifle.** On the season board, choose what to take out: the rifle (cull from the plan) or the Wren for one of three jobs:
  - **Relocate** deer to a district with room for them. A vet attends, and each animal costs 25. On a warm day moving a sedated animal is risky, and the vet may release it. **Boar are invasive and never relocated.**
  - **Fertility control** for breeding females (8 each). One dart treats one female for about a year, so it counts only in a small group.
  - **Tag and collar** (12 each). The animal's group is tracked: the census band narrows, and animals that go missing with no recorded cause show up in the season report.
- **Darting:**
  - 40 m at most, and never lethal.
  - Set the dose for the animal's weight with V, or Dose in the touch tray: S for young, M for yearlings and adult females, L for big males and adult boar. Too little and it shakes off the dart; too much and the vet has to reverse it.
  - Walk up to the sedated animal and work on it (E, or "Work on it" on touch).
  - Darts are scored in the conduct report and never count as a cull.
- **Move a valley** (menu, season panel): your valley as a QR code and link, so another device can scan it and bring it in, seasons and all. Nothing passes through a server.
- **Academy:** two new lessons on the board, "The cull plan" and "How the valley works". Read a few cards, then answer one question.
- The season report lists the toolbox's work (relocated, under fertility control, collared groups) and any animals the collars show missing.
- Saves move to version 8 (old saves and valleys load as before).

## 0.19.0 — 2026-12-01

Phase 3, parts 3.3 and 3.4: the census as an estimate, and the season report.

- **The census is an estimate.** The board shows deer and boar as a number with a **95% band**, the wolf pack, and the **browse-impact plots** (the early warning: they move before the counts do).
  - Methods: dawn and night transects (always), last season's cull returns (free after a real cull), **dung counts** (good for deer) and **camera traps** (the best count of boar).
  - Better methods narrow the band.
  - Pay for next season's methods from the Conservancy **funds**: a grant each season, less 15 per rule break.
- **The season report** when you end a season:
  - **Why it changed:** each part of the Health Index that moved, by how many points, in words with the numbers. For example: "+8 Deer at 134% → 103% of what the habitat can carry: closer to the target band".
  - **What was done:** your takes, the other hunters', rule breaks, fines, funds.
  - **The valley over time:** a small map of the valley's four zones (north woods, meadows, ridge, lake shore) for each season, shaded from healthy to browsed or rooted, plus charts of the Health Index, the deer and boar census bands, and the browse plots.
- The board also shows how the deer estimate and the browse plots have moved over the seasons.
- Saves move to version 7 (old saves and valleys load as before).

## 0.18.0 — 2026-12-01

Phase 3, parts 3.1 and 3.2: season mode and the cull plan board.

- **Season mode: Pine Ridge** (menu): manage the valley season by season. It opens in autumn, when the deer season opens.
- **The season board:**
  - the valley's Health and its biggest problem in words;
  - the Conservancy's cull plan by sex and age class, which you can adjust within limits;
  - a forecast of the Health Index for your plan (next season and a year out, with a range) and warnings when a plan is too heavy, too light, skews the herd, or lets the boar spread.
- **The rules on the board:**
  - prime males are protected and lead sows are never on a plan;
  - the deer season is closed in spring and summer, while the young are small; boar are open all year;
  - three rule breaks in a year suspend the licence for a year, and you cannot go out until it lifts.
- **Outings:** up to three per season. Each is a contract made from what is left on your plan, at most three animals. Every animal hit is booked against the valley's counts, recovered or lost. The conduct report's violations count as rule breaks.
- **The rest of the plan:** your outings are your share. Other licensed hunters carry out about 85% of the rest when you end the season.
- **Hunting pressure:** shots and alarms make the animals warier on your next outings. A quiet season lets the valley settle.
- **Ending the season** runs in a background Worker, so the menu never stalls. A short report says what changed and why; the full season report comes in 0.19.0.
- Saves move to version 6 (old saves load as before).

## 0.17.0 — 2026-12-01

A clear screen on phones.

- **Touch controls rebuilt around your thumbs:** a large round FIRE in the right corner, Scope above it, and Breath and zoom only while you look through the scope. In the hunt, Binos sits above Scope. Walk is on the left.
- **Less used actions** (position, support, focus, data book, scent) are in a tray behind the **⋯** button.
- **Context buttons** show only when they apply: Inspect at the strike site, Recover beside a downed animal, Read sign over fresh sign, Dog during a follow-up, Replay after a recovery. Phone players can now do everything the keyboard can.
- **The hunt no longer shows range-only buttons** (focus, data book).
- **Lighter HUD on phones:** no rifle name line, no dial line in the hunt, one wind line, the last two log messages. The contract bar is one small line in the top corner ("Taken 0 of 1 · 14:58 · End the day").
- In portrait, the range's dial pad moves below the scope instead of over it.
- The smoke test now checks, in landscape and portrait, that no button overlaps another or the HUD, and that the buttons cover under 14% of the screen (6–8 buttons, 5–7%).

## 0.16.0 — 2026-11-30

Phase 2, part 2.8: the polish pass. Phase 2 is complete.

- **Shot replay** (after a recovery, R or the button): the flight from the side against your line of sight and from above with the crosswind in each third, the drop, the hold you used against the ideal hold, where the bullet struck against your aim, and grades for the trigger and the timing (in the natural pause, mid-breath, held breath, held too long). Lines and numbers only.
- **The moment after:** the shot is followed by two seconds of stillness before you see and read what the animal did.
- **The valley sounds alive:** a wind bed that rises with the wind, birdsong at first light and before dusk, crickets at night, and your heartbeat when the pulse is up. It all quietens when you settle behind the scope or hold your breath. Groups that flee call the alarm: a deer's bark, a boar's woof, heard late from far away.
- **The five-minute rule** is now a test: from the start lookout, something worth glassing shows within five minutes in 19 of 20 contract herds.

## 0.15.0 — 2026-11-30

Phase 2, parts 2.6 and 2.7: contracts and conduct.

- **Take a contract** (menu, Hunt Pine Ridge): a briefing from the cull plan, either thinning the deer (one animal: a young of the year, a yearling, or an adult female without a fawn at foot) or the boar in the meadows (up to two young or yearlings). The briefing lists the protected animals: prime males, the lead sow, any sow with striped young, any female with young at foot. Take the young first, or neither.
- **The day in the field**: a bar shows the order, what you have taken and the time left (15 minutes). "End the day" whenever you like.
- **The report**: every shot is listed. You may untick one to leave it out, but the warden's record shows it anyway. An honest miss costs little; a hidden one costs a lot.
- **Conduct**: each line of the result says what you did well or badly: clean-shot checks, trigger control, every shot checked at the strike site, follow-up done without pushing, clean kills, right class, protected animals respected, no orphaned young, groups put to flight. **Passing up a shot that isn't right scores as well as a clean cull**, and a blank day with a good look at the valley is a good day. Graded A to E; any violation caps the grade at D.
- **Finishing shot**: a wounded animal found bedded can now be finished with a second, close shot, then recovered.
- Your last contracts are listed under the hunt panel. Saves move to version 5 (old saves load as before).

## 0.14.0 — 2026-11-30

Phase 2, parts 2.4 and 2.5: the hunt.

- **Hunt Pine Ridge (practice)** (menu): walk the valley at dawn with your rifle among the herds. No contract yet: just the craft.
- **Glassing:** B raises your binoculars (7×, steady, no reticle) to scan for the out-of-place shape. **Sign**: fresh tracks and droppings mark where groups live; walk over them to read them (what, how many, which way). **Hold Q** to see where your scent drifts. Hurry past and **birds flush**, scolding, and every animal nearby hears it.
- **The clean-shot check** reads the animal in your scope: in range for your position, standing broadside, nothing in front of or behind it, ground behind it to stop the bullet (never a skyline), legal light, not running. It shows in full on Guided and Standard; Purist only warns about the backstop. Taking a doubtful shot is your call.
- **No hit marker.** You see what the animal does: hunched and dashed off, kicked and walked off hunched, stumbled and limped away, or ran with the group.
- **Follow-up:** an orange marker shows where it stood. Wait (follow a wounded animal too soon and it gets up and goes on), walk to the strike site and **inspect it (E)** for sign, then follow the sign or **call the tracking dog (G)**. Find it, finish it if it is still alive, and recover it (E). Every shot is checked, even a miss.
- No gore anywhere: reactions and sign are described plainly.

## 0.13.0 — 2026-11-30

Phase 2, parts 2.2 and 2.3: the valley comes alive.

- **Pine Ridge has a herd**: groups of deer led by an old doe with a sentinel that keeps watch, boar sounders led by a lead sow, and lone males, each group in its own clearing.
- **They live by the clock**: deer graze at dawn and dusk and lie down at midday; boar root at night and lie up by day.
- **They notice you** the way real animals would, each in its own way:
  - **sight**: movement first, then your outline (standing shows more than crouching), and the flash of your scope when the sun is behind you;
  - **sound**: footsteps nearby (running is loud), and shots that carry across the valley;
  - **scent**: your smell drifts downwind; boar have the best noses.
- Five states: unaware, curious (head up), alert (stares at you), spooked (runs) and panic. When one runs, the whole group runs, away from you, and settles somewhere new.
- Approach slowly and low with the wind in your face and you can get close; walk in upright with the wind at your back and they will be gone.
- The animals are still simple shapes (a whole herd is drawn cheaply). The stats corner shows how many are calm, curious, alert or fleeing.

## 0.12.0 — 2026-11-30

Phase 2, part 2.1: Pine Ridge.

- The test valley is now **Pine Ridge**, the first of Alder Reach's four districts, loaded from a baked heightmap (made the same way on every build, and saved for offline play).
- **Sky**: a gradient from the horizon up, with the sun's glow; the distance fades into it.
- **Water**: a lake lies in the lowest ground.
- **Mist** lies in the hollows at dawn and drifts with the wind.
- The ground has a finer, broken texture, and far trees are drawn as simpler shapes, so a wider view costs less.

## 0.11.0 — 2026-11-29

Phase 1, part 1.7: the Academy, and polish for the installed app. With this, all of Phase 1 is built.

- **Academy** (menu): four short lessons on the range, each with its own wind and starting position, moving on as you do each step:
  1. **Zero your rifle**: your scope took a knock. Shoot a group on paper, read where it went, dial it back to the middle.
  2. **Steadier is better**: shoot standing, then go prone on a bipod and ring the 300 m plate three times.
  3. **Squeeze, don't stab**: three clean breaks, one in the natural pause of your breath, then the 400 m plate twice without a jerk.
  4. **Read the wind**: a steady crosswind. Open the range card, hit 400 m with a wind correction, then 500 m twice.
  Finished lessons get a ✓ and are saved.
- **Installed app:** in the installed window, the range opens fullscreen; installing asks the browser to keep your saved progress.
- Saves move to version 4 (Academy progress); older saves upgrade automatically.

## 0.10.0 — 2026-11-29

Phase 1, part 1.6: controls and assist tiers.

- **Settings** in the menu:
  - **Assist**: **Guided** shows a red dot where the bullet will land (at the target's range, in the wind along the way, with your dial) and the crosswind near, mid and far; **Standard** gives the range card and a wind meter where you lie; **Purist** gives no numbers, and your rifle's first shot from cold lands off. Assists change what you are shown, never where the bullet goes. Phones start on Guided, PCs on Standard.
  - **Controls (PC keys)**: every key can be remapped: click it, press the new one. Reset puts them back.
  - **Gyro aim** (phones): while scoped, turning the phone turns the view one-to-one, for fine aim. iPhones ask permission when you switch it on.
- **Gamepad**: right stick looks, left trigger scopes, right trigger fires (squeeze), LB holds breath, RB shifts your body, A stance, B support, X range card, Y data book, the d-pad dials, stick clicks zoom.
- Saves move to version 3 (key remaps and gyro); older saves upgrade automatically.

## 0.9.0 — 2026-11-29

Phase 1, part 1.5: optics and your data book.

- **Two scopes** (menu): **Lark**, a first-focal-plane scope whose marks are true at every magnification but thin at low power, and **Thrush**, a second-focal-plane scope with a bold reticle whose marks are true only at 10×. Your choice is remembered.
- **Focus** (Page Up / Page Down, FOC− and FOC+ on phones; the HUD shows it): set it to the distance you are shooting at. Set wrong, the reticle swims against the target as your head moves (parallax), and a shot breaks where you didn't mean it. Guided focuses for you.
- **Mirage:** with the focus close to the target's distance, heat shimmer shows in the lens and leans and runs with the wind out there; when the air is still it boils straight up.
- **Data book** (N, BOOK on phones): every time you ring steel, your book records the elevation and wind hold that hit at that range (including any hold on the reticle), in what wind, and how often, next to what the card says. On the purist tier it also learns your rifle's cold-bore shift. The book is saved with your progress and travels with your save file.
- Saves move to version 2 (rifle, scope and data book); older saves upgrade automatically.

## 0.8.0 — 2026-11-29

Phase 1, part 1.4: the trigger, the recoil and the sound of the shot.

- **Squeeze, don't stab.** Hold the left mouse button (or FIRE on phones) to take up the slack, and **release to break the shot**. Hold it at least a moment for a clean break; a quick click is a **jerk**, which pulls the shot low and to the left, the same way every time. Moving the rifle as the shot breaks throws it off too. The shot log says when you jerked.
- A gamepad's right trigger works like a real one: squeeze slowly past the break; snapping it is a jerk.
- **Recoil:** the scope jumps at the shot and settles back. Steadier positions settle faster. Hold still through the shot (follow through) and you are back on target in time to see where it went.
- **Sound:** the crack of the shot breaks the quiet and rolls back off the hills as echoes. At distance you hear the hit late, the ring of steel or the thud of a miss, after the bullet's flight and the sound's trip back. Follows the sound setting.
- A short vibration at the shot on phones and gamepads.

## 0.7.0 — 2026-11-29

Phase 1, part 1.3: your body behind the rifle.

- **Positions and supports:** C cycles standing, kneeling, sitting and prone; X cycles what you rest on (sticks, a tree, a pack, a bipod, or a bipod loaded with forward pressure). On phones: POS and SUP. Your eye height follows. The steadier the position, the smaller the wobble: a loaded bipod beats a pack, which beats sitting, which beats sticks, which beats standing.
- **Breathing** moves the reticle up and down. The bar under the HUD shows your breath; the bright end is the **natural pause** at the end of the exhale, the steadiest moment to break the shot (Standard and Guided).
- **Shift holds your breath** (BREATH on phones): steadier for about three seconds, then the view shakes and narrows. Breathe again to recover.
- Your **pulse** shows in the HUD; stress and a long hold raise it, and it adds a small beat to the reticle.
- **Natural point of aim:** in a settled position, swinging the rifle away from where your body points makes the reticle drift back and wobble. **Space shifts your body** to the new aim.
- The range card moved to **K**.

## 0.6.0 — 2026-11-29

Phase 1, part 1.2: wind.

- **Every visit to the range has its own wind**: its speed, direction and gustiness change from day to day.
- The wind is not the same everywhere: it is stronger higher up, shifts across the valley, and **gusts arrive as fronts** you can watch crossing the grass toward the targets. In the morning, air also creeps up the slopes.
- **Orange flags** at 50, 100 and every 100 m to 600 m show the wind where they stand, so the flag at 500 m can disagree with the one beside you.
- The **grass bends with the same wind** the bullet feels (checked by a test within 10°).
- The bullet drifts with the wind along its whole flight; a strong crosswind moves a 600 m shot by a plate's width or more. The range card shows how much per 1 m/s.
- On Standard and Guided, a **wind meter** shows the wind where you lie (left to right or right to left, head or tail). Out at the targets, read the flags and the grass. Purist has no meter.

## 0.5.0 — 2026-11-29

Phase 1, part 1.1: the range.

- **Go to the range** (menu): lie prone at the firing point with a Heron or Cairn rifle (choose in the menu). A paper board at 100 m, steel plates at 200, 300, 400, 500 and 600 m, and a steel deer silhouette at 250 m with its vital zone marked.
- Your rifle is **zeroed at 100 m**. Farther out, the bullet drops: **dial** the scope up with the arrow keys (0.1 mrad a click; the ◀ ▲ ▼ ▶ pad on phones), or **hold over** using the marks on the reticle. The reticle's marks are true mils at every magnification.
- **C** shows the range card: how much to dial for each range, how far a 1 m/s crosswind moves the shot, and the flight time.
- The bullet takes real time to arrive (almost a second at 600 m). Paper shows the hole, steel rings and swings, the ground puffs dust.
- The **shot log** tells you where each miss went, in mrad up and right of the target you aimed at, so you can correct the next one.
- On the purist assist tier, the first shot from a cold rifle lands slightly off (each rifle has its own offset).
- The copied readability summary now names the magnification.

## 0.4.0 — 2026-11-29

Phase 0, part 0.3: can you tell them apart? (spike B, readability).

- **Test: can you tell them apart?** (menu): twelve placeholder deer and boar, one at a time, 400 m away through a 12× scope at dawn. For each, choose deer or boar, female or male ("Can't tell" for young of the year), and young, yearling, adult or old. Takes about three minutes.
- No answers are shown until the end, so the test measures reading, not learning. The results screen shows your scores and every animal; **Download results** saves a small file to send to the developer. Nothing is sent anywhere by the game.
- A 20× option is a second test, to learn what magnification people need.
- The animals are simple shapes with slightly exaggerated clues: antlers (spikes on yearlings, more tines with age), a pale rump patch on deer, a pale shoulder crest and tusks on male boar, striped piglets, size by age, and a warm rim of light at dawn.
- Grass is now meadow height, so it no longer hides a boar.
- Fixed: entering the test valley a second time showed nothing.

## 0.3.0 — 2026-11-29

Phase 0, part 0.4: the living valley's numbers, tested without graphics (spike C).

- A first model of a valley's wildlife: deer and invasive boar by sex and age, wolves, habitat, browsing damage, and the District Health Index from Collapsing to Thriving, with a sentence saying what the biggest problem is.
- The Conservancy's cull plan works by sex and age class (mostly females and young, prime males and lead sows protected), and breaking the rules three times in a year suspends your licence.
- Tested on 1,000 simulated valleys: following the plan keeps a valley healthy for 50 years; culling only males, doing nothing, or shooting everything wears it down; shooting lead sows makes the boar problem worse. See docs/spikes/spike-c-ecology.md.
- Nothing new on screen yet; the valley's animals arrive in Phase 2.

## 0.2.0 — 2026-11-29

Phase 0, part 0.2: a test valley to measure performance on your device (spike A).

- **Test: greybox valley** (menu): a 2 × 2 km valley of hills, woods and grass with a scope. Walk with W A S D (or the Walk button on phones), look with the mouse (click first) or by dragging, hold the right mouse button or Z for the scope (Scope button on phones), and zoom from 4× to 20× with the wheel or + and −.
- The numbers in the top-right corner (frame rate, draw calls and triangles against the budget of your quality tier) are what we need from real phones and PCs. Tap them to shrink them; F3 hides them on PC.
- **Quality** (menu): Low and High for phones, Ultra for PC. The first launch picks one for your device.
- Detail follows what you look at, scope included, and the picture lowers its resolution automatically when frames get slow.
- Nothing to hunt yet: no animals, rifle or wind. The shooting range arrives with Phase 1.

## 0.1.0 — 2026-11-29

Phase 0, part 0.1: foundations. Nothing to play yet; the shooting range arrives with Phase 1.

- **Installs on PC through Chrome or Edge** ("Install app" in the menu or the address bar): its own window, fullscreen, a Start-menu or dock entry. On iPhone and iPad: Share, then Add to Home Screen.
- **Works offline** after the first visit, and **updates itself**: when a newer version is published, "Update ready" appears in the menu.
- **Saves** live on your device in a versioned format that future updates will always upgrade. Export your save to a file and import it on another device; the game reminds you to export now and then.
- Under the hood: the build, tests and GitHub Pages deployment from Sixth Sky, and seeded random streams per subsystem so every shot and season will replay exactly.
