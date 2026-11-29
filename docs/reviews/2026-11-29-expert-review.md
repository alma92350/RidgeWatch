# Expert review of PRD v0.1 — 2026-11-29

Three independent reviews of [`PRD.md`](../PRD.md) v0.1, each from one point of view, run at the owner's request. Reviewers kept their advice at game-design level: no real-world shooting tactics, ballistic tables or weapon specifications. Everything below was applied in PRD v0.2 unless marked otherwise.

## 1. Game graphics and technical art

**Top findings**

1. LOD ignored zoom: at 20× a 400 m animal fills the screen, so distance-based LOD would pop at the worst moment → zoom-aware LOD by on-screen size; scoped view distances (RW-46).
2. Two scope backends with no cost cap; "parallax-free reticle" contradicted parallax elsewhere → one scope module, two backends, capped lens resolution per tier, world drops a tier while scoped (RW-47).
3. No visual spec for species/sex/age identification → exaggerated ID cues, rim light, a readability gate on a phone (RW-09).
4. Wind visuals not tied to the simulated wind → one `wind.ts` field drives grass, trees, mist, mirage; a test within 10° (RW-03).
5. Performance given only as fps → per-tier budgets for draw calls, triangles, texture memory, shadows, render scale, enforced in CI (RW-48); district packs ≤ 8 MB (RW-50); night by thermal optic shader (RW-51).

**Proposals applied:** stylised-realistic painterly style; 2×2 km districts with 128 m quadtree chunks and a baked heightmap; instanced foliage with impostors; skinned / vertex-animation / impostor animal LODs (RW-49); time-of-day lookup lighting; cheap water; per-tier shadows; glTF + meshopt + KTX2; a 25 MB first-playable breakdown; a no-wound-assets test (RW-22).

## 2. Professional hunter and wildlife-management practitioner

**What was right:** management as work with rules; "not shooting is often right"; three-sense awareness with sentinels; predator–prey feedback; mandatory follow-up; cases opened from field clues and census anomalies.

**Top findings**

1. The cull plan was backwards (prime stags, no does) → plans by sex and age class, mostly females and young, prime adults protected; young before mother (RW-07, RW-32).
2. Census shown as certain → estimates with confidence bands; browse impact as a leading indicator (RW-33).
3. "Boar: remove all" teaches indiscriminate shooting → lead sow and sows with striped piglets protected; invasive species never relocated (RW-32, RW-10).
4. A follow-up countdown teaches rushing → mark, wait, then follow; strike-site inspection; tracking-dog handler; every shot checked (RW-08).
5. No backstop rule → clean-shot check with backstop, skyline, overlap, posture, legal light (RW-08).
6. No recovery or inspection → recover, tag, inspect checklist; a fictional notifiable disease from reports and samples; density through condition instead of a scripted die-off (RW-34).
7. Predators oversimplified → protected, non-lethal tools, problem-animal permits, landscape of fear (RW-36).
8. Thin poaching sign and evidence work → authentic sign, chain of custody, watching a snare, live animals first (RW-40).

**Also applied:** per-species behaviour table; hunting-pressure memory (RW-35); field sign and alarm birds (RW-30); hare and waterfowl never targets (RW-37); conduct rewards passed shots, blank days and honest reports (RW-39); the natural respiratory pause over long held breath (RW-04); movement and contrast instead of "bright clothing"; dart realism; optional lead-free ammunition (RW-38); safe disabling only (RW-41).

## 3. Professional marksman and instructor

**What was right:** the find–read–settle–decide–shoot–follow-up loop; passing a shot as a valid choice; three-zone wind; gradual awareness shared with Exposure; graded follow-up; sidegrades; stationary VR.

**Top findings**

1. Positions were only a sway multiplier → supports, loaded bipod, natural point of aim (RW-24).
2. No trigger control → slack, break, and a deterministic jerk error (RW-25).
3. No recoil, follow-through or seeing your own impact; time of flight invisible (RW-26).
4. No moving targets or lead (RW-27).
5. Wind lacked a workflow → weighted three-zone call, gust fronts, mirage gated by focus, angle correction, spin drift (RW-03, RW-02).
6. Scope features not gameplay → focal plane sidegrade, parallax/focus dial, magnification against field of view, eye box (RW-28).
7. Thin zeroing → paper zeroing, cold bore, data book (RW-29).
8. Glassing, hides and stress underspecified → glassing method, hides, buck fever (RW-30, RW-31, RW-04).

**Also applied:** spotter/shooter workflow and call language, call wheel and pin caret (RW-42); AI spotter (RW-43); sound, haptics and "the moment after"; replay as a teaching trace (RW-45); assist tiers that change information, not outcomes (RW-44); hold-over alternative to dialling; safety radius and backstop for disabling shots (RW-22, RW-41).

## Not applied, or left open

- A dart at a fleeing suspect: left as an open question; all reviewers' safety points favour keeping humans strictly out of every shot.
- Voice in co-op: offered as an option, decision open.
