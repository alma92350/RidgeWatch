/**
 * Quality tiers and their budgets (PRD "Budgets by tier", RW-48). The performance probe checks every build
 * against `budget`. Low and High are the phone tiers, Ultra is PC. A Quest tier arrives with VR (Phase 6).
 */
export type Tier = 'low' | 'high' | 'ultra';
export type ScopeBackend = 'fov' | 'rtt';

export interface TierSpec {
  label: string;
  budget: { drawCalls: number; triangles: number };
  /** Cap on the device pixel ratio before dynamic resolution. */
  pixelRatioCap: number;
  /** Lowest render scale the governor may use. */
  minScale: number;
  antialias: boolean;
  /** Largest terrain error allowed on screen, in pixels. */
  terrainMaxPx: number;
  /** Finest terrain level this tier may use (0 = 4 m cells, 1 = 8 m, …). */
  terrainFinest: number;
  trees: number;
  grass: number;
  grassRadius: number;
  viewDistance: number;
  /** Side of the square cells trees are grouped in (one draw call per visible cell). */
  treeCellM: number;
  /** Render-to-texture lens resolution (square). */
  lensSize: number;
  scopeBackend: ScopeBackend;
}

export const TIERS: Record<Tier, TierSpec> = {
  low: { label: 'Low (phones, 30 fps)', budget: { drawCalls: 60, triangles: 150_000 }, pixelRatioCap: 1, minScale: 0.5, antialias: false, terrainMaxPx: 6, terrainFinest: 1, trees: 2200, grass: 1500, grassRadius: 22, viewDistance: 1300, treeCellM: 1024, lensSize: 512, scopeBackend: 'fov' },
  high: { label: 'High (phones, 60 fps)', budget: { drawCalls: 90, triangles: 350_000 }, pixelRatioCap: 2, minScale: 0.6, antialias: true, terrainMaxPx: 3, terrainFinest: 0, trees: 4000, grass: 4000, grassRadius: 32, viewDistance: 2500, treeCellM: 512, lensSize: 768, scopeBackend: 'fov' },
  ultra: { label: 'Ultra (PC)', budget: { drawCalls: 250, triangles: 1_500_000 }, pixelRatioCap: 2, minScale: 0.7, antialias: true, terrainMaxPx: 1.5, terrainFinest: 0, trees: 6000, grass: 9000, grassRadius: 48, viewDistance: 2500, treeCellM: 512, lensSize: 1024, scopeBackend: 'rtt' },
};

export interface DeviceHints {
  coarsePointer: boolean;
  deviceMemoryGb?: number;
  cores?: number;
}

/** First-launch guess; the player can change it in the menu. */
export function defaultTier(d: DeviceHints): Tier {
  if (!d.coarsePointer) return 'ultra';
  if ((d.deviceMemoryGb !== undefined && d.deviceMemoryGb <= 4) || (d.cores !== undefined && d.cores <= 4)) return 'low';
  return 'high';
}

export function withinBudget(tier: Tier, drawCalls: number, triangles: number): boolean {
  const b = TIERS[tier].budget;
  return drawCalls <= b.drawCalls && triangles <= b.triangles;
}
