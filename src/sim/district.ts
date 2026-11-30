/**
 * Districts (PRD: Alder Reach has four; Pine Ridge comes first). Pure description; the baked heightmap is
 * loaded by the game layer.
 */
export interface DistrictSpec {
  id: string;
  name: string;
  seed: number;
  size: number;
  /** Heightmap samples per side (4 m spacing for 2048 m). */
  samples: number;
  /** Lake level, m, or null. */
  lake: number | null;
}

export const PINE_RIDGE: DistrictSpec = { id: 'pine-ridge', name: 'Pine Ridge', seed: 1, size: 2048, samples: 513, lake: 60 };
