# ADR-02: Scope rendering

Date: 2026-11-29 · Status: accepted (to be confirmed on real phones) · Plan: Phase 0, spike A · PRD: RW-47

## Decision

One scope module (`src/render/scope.ts`) with two backends sharing magnification, reticle and lens size:

- **`fov`** narrows the main camera's field of view. Default on Low and High (phones): one render, nothing extra.
- **`rtt`** renders a second camera into a square texture (512 / 768 / 1024 px by tier) and draws it as a round lens over a dimmed normal view. Default on Ultra (PC); offered on High; the Quest version comes in Phase 6.

While the lens is up, the world behind it is drawn at the lowest terrain detail, without grass, and with trees only within 300 m.

## Evidence (spike A, headless Chromium, draw calls / triangles at 20×)

| Tier | `fov` | `rtt` | Budget |
| --- | --- | --- | --- |
| Ultra | 26 / 303k | 77 / 368k | 250 / 1.5M |
| High | 26 / 242k | 78 / 276k | 90 / 350k |
| Low | 15 / 104k | not offered | 60 / 150k |

## Findings that shaped it

- Reusing the lens pass's terrain detail for the wide view behind it cost 952k triangles on High: each pass now picks its own detail.
- Bounding-sphere culling let a 3° scope view draw most of the district: chunks and tree cells now use a box-versus-view test.
- One instanced mesh for all trees drew every tree through the scope: trees are now grouped in cells (512 m, or 1024 m on Low to save draw calls).

## Open

Frame rate on real devices (an iPhone 13 class phone and a mid-range Android) is the gate; headless frame times are emulated.
