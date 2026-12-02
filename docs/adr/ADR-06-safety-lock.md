# ADR-06: The person-safety lock and the shared detection model

Date: 2026-12-01 · Status: accepted · Plan: Phase 4, parts 4.1–4.2 · PRD: RW-12, RW-22, RW-41

## Decision

**Safety lock** (`src/sim/safety.ts`): one pure function, `safetyLock({ aim, path, impact, persons, terrain })`, decides every shot in a scene with people. The field passes the **predicted** path (the same `fireShot` the real shot uses, stopped by the ground), so the lock and the shot cannot disagree. It refuses when:

- the aim point is on a person ("people are never targets");
- a person is within the 30 m safety radius of the aim point;
- the path, all the way to where the bullet would come to rest, passes within 30 m of a person;
- the path does not meet the ground within 80 m behind the aim point (no backstop).

It always returns its reasons in words. The scope shows them and the shot does not happen.

**Gate test** (`tests/safety.test.ts`): 10,000 randomised scenes, with eyes, aim points and people near the target, near the line, behind it or anywhere. An **independent** dense-sampling check confirms that no allowed shot comes within the radius of a person or lacks a backstop. The test also requires more than 500 allowed shots, so the lock cannot pass by refusing everything.

**No gore** (`tests/content.test.ts`): no shipped file name or text describes wounds or gore (lines stating the rule are allowed), and no real firearm, optic or agency names appear.

**Shared detection** (`src/sim/detect.ts`): `detectRate(observer, seen, terrain, wind, t)` covers sight (movement, outline, glint, distance, line of sight, an optional field-of-view cone) and scent (a cone downwind). `hearRate` covers sounds. Animals (`senseRate`) and watchers (`watcherRate`: spotters, dogs, patrols, drones) both call them, so a watcher detects by exactly the same rules as an animal with the same senses (tested). Animals keep their old numbers exactly.

**Exposure** persists in the save (`bench.exposure`, 0–100). Being seen adds 25, being suspected 5, and a shot heard near a watcher 10. A clean case lowers it by 10 and each season by 8. At 70 or more the Bench pauses.

## Consequences

- Every intervention in Phase 4 (tag round, disabling, rescue shot) goes through the same lock; no mode can skip it.
- People are never in the bullet collision list. The lock makes hitting one impossible, and the test proves it for the scenes it samples.
