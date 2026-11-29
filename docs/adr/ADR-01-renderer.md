# ADR-01: Renderer

Date: 2026-11-29 · Status: accepted · Plan: Phase 0

## Decision

three.js `WebGLRenderer` (WebGL2), as in Sixth Sky. A WebGPU path may come later behind a flag, once visuals need it and it is tested on Safari for iOS 26 and the Quest browser.

## Why

- Same code and knowledge as Sixth Sky and IronVanguard; WebXR on Quest already works with it.
- Spike A (0.2.0) fits every tier's draw-call and triangle budget with plain WebGL2 and instancing.
- WebGPU would add a second shader path (TSL) before there is a visual reason for it.

## Consequences

- Budgets assume WebGL2 draw-call costs; instancing and cell grouping stay mandatory.
- Revisit at the Phase 2 art pass if lighting or foliage needs compute shaders.
