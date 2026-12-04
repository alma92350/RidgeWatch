# ADR-08: Co-op authority and pairing

Date: 2026-12-04 · Status: accepted · Plan: Phase 6, parts 6.1–6.2 · PRD: RW-17, RW-42

## Decision

**Roles.** The host is the shooter, and the guest is the spotter. The shooter's browser runs the whole outing, as in solo play: the herd, the wildlife, the shooter's body and trigger, and every shot. So the shooter's scope and trigger have no lag, and no shot is ever decided by the network.

**Same valley, two browsers.** The host sends `start`, which holds the district, the seed, the conditions, the rifle and the ammunition. The spotter's browser builds the same valley from them: the same baked terrain and wind field, the same weather, and the same herd and wildlife spawn. It runs `runField` in `puppet` mode, so it never steps the animals itself.

**Snapshots at 10 Hz, not 30.** The herd steps at 10 Hz, so a faster snapshot would carry no new information. A snapshot carries five numbers per animal and per wild creature (x, z, heading, activity, alive), the shooter's pose and the host's wind clock. The spotter eases the drawn animals toward the last snapshot every frame; an animal more than 25 m off jumps. The wind clock keeps the spotter's reading of the gusts in step with the gusts the round will meet.

**What the spotter sends:** its pose (5 Hz), the calls, and the mark. The firing solution (range, dial, wind hold) is computed on the spotter's side by `firingSolution`, from the shooter's last pose to the mark, with the same ballistics and wind as the shot. The call is therefore right at the moment it is made; if the wind changes before the shot, the call goes stale, as a real one does.

**Pairing** is by hand, as in Sixth Sky. The host's WebRTC offer and the guest's answer are packed as short codes (`RC` + deflated SDP) and QR codes. There is no signalling server. A public STUN server is asked only for each browser's own address. Networks that need a TURN relay will not connect; the AI spotter (part 6.3) is the fallback.

**Versions.** Both sides send `hello` with their app version. Different builds can spawn different valleys, so a mismatch closes the link with a message asking both players to update.

## Consequences

- The spotter's view of the animals is up to about 0.1 s late. This does not matter for calls made at 100–600 m.
- If the host leaves, the spotter goes back to the menu. If the spotter leaves, the shooter carries on alone.
- Voice is not included. The call wheel and subtitles carry every call. Voice over the same link stays an open owner decision in the PRD.
- `e2e/coop.mjs` pairs two browser windows and checks: the herd matches; the mark, the calls, the caret, the trace and the miss call all work; leaving works. Set `PHONE=1` to run the spotter on a phone layout.
