/**
 * Districts of Alder Reach (PRD: four; plan parts 2.1 and 5.1–5.3). Pure description: shape, look, herd,
 * water. The baked heightmap is loaded by the game layer; every district bakes from its seed and kind.
 * All names are invented.
 */
export type DistrictKind = 'ridge' | 'marsh' | 'canyon' | 'winter';

export interface DistrictLook {
  /** Ground colours by height and slope, and the height where snow starts on gentle ground. */
  grass: number;
  dry: number;
  rock: number;
  snow: number;
  /** Snow covers gentle ground above this height (m); very low means snow everywhere. */
  snowLine: number;
  /** Heights where grass turns to dry ground (m). */
  dryFrom: number;
  /** Multipliers on the tier's tree and grass counts. */
  trees: number;
  grass2: number;
  /** Sky (and fog) colour at day, and the water's colour. */
  sky: number;
  water: number;
}

export interface DistrictSpec {
  id: string;
  name: string;
  kind: DistrictKind;
  seed: number;
  size: number;
  /** Heightmap samples per side (4 m spacing for 2048 m). */
  samples: number;
  /** Water level, m, or null. */
  lake: number | null;
  /** One line for the menu. */
  blurb: string;
  look: DistrictLook;
  /** The herd an ordinary hunt draws here. */
  herd: { deerGroups: number; boarGroups: number; solitary: number };
  /** Other wildlife here (plan parts 5.4–5.5): never rifle targets. */
  wild: { wolves: number; bears: number; foxes: number; hares: number; ducks: number };
}

export const PINE_RIDGE: DistrictSpec = {
  id: 'pine-ridge',
  name: 'Pine Ridge',
  kind: 'ridge',
  seed: 1,
  size: 2048,
  samples: 513,
  lake: 60,
  blurb: 'Wooded ridges, meadows and a lake: deer and boar.',
  look: { grass: 0x4f6b3a, dry: 0x8a8452, rock: 0x6f6a62, snow: 0xd9ddd6, snowLine: 300, dryFrom: 120, trees: 1, grass2: 1, sky: 0xa9c2cf, water: 0x3d5c63 },
  herd: { deerGroups: 3, boarGroups: 2, solitary: 2 },
  wild: { wolves: 4, bears: 0, foxes: 1, hares: 5, ducks: 8 },
};

export const MARSH_FLATS: DistrictSpec = {
  id: 'marsh-flats',
  name: 'Marsh Flats',
  kind: 'marsh',
  seed: 2,
  size: 2048,
  samples: 513,
  lake: 38,
  blurb: 'Low reed beds between shallow pools, few trees, long open views: boar country.',
  look: { grass: 0x5d6f3e, dry: 0x8b8552, rock: 0x5d5a50, snow: 0xd9ddd6, snowLine: 999, dryFrom: 45, trees: 0.3, grass2: 1, sky: 0xb4c4c4, water: 0x45605a },
  herd: { deerGroups: 2, boarGroups: 3, solitary: 2 },
  wild: { wolves: 0, bears: 0, foxes: 2, hares: 4, ducks: 18 },
};

export const CANYON_RIM: DistrictSpec = {
  id: 'canyon-rim',
  name: 'Canyon Rim',
  kind: 'canyon',
  seed: 3,
  size: 2048,
  samples: 513,
  lake: null,
  blurb: 'Dry terraces cut by steep canyons: long shots across the gaps, wind that funnels.',
  look: { grass: 0x8c7d4e, dry: 0xae7d50, rock: 0xa0603e, snow: 0xe6ddd2, snowLine: 999, dryFrom: 90, trees: 0.25, grass2: 0.55, sky: 0xc9c4b2, water: 0x4a6a70 },
  herd: { deerGroups: 3, boarGroups: 1, solitary: 2 },
  wild: { wolves: 0, bears: 1, foxes: 1, hares: 5, ducks: 0 },
};

export const WINTER_VALLEY: DistrictSpec = {
  id: 'winter-valley',
  name: 'Winter Valley',
  kind: 'winter',
  seed: 4,
  size: 2048,
  samples: 513,
  lake: 48,
  blurb: 'High, snowbound hills and a frozen lake: deer on the move, tracks in the snow.',
  look: { grass: 0xdfe5e8, dry: 0xd3d9dc, rock: 0x5e6267, snow: 0xf4f6f7, snowLine: -999, dryFrom: 200, trees: 0.8, grass2: 0.15, sky: 0xc8d4de, water: 0xbfd3dd },
  herd: { deerGroups: 4, boarGroups: 0, solitary: 2 },
  wild: { wolves: 5, bears: 0, foxes: 1, hares: 4, ducks: 0 },
};

export const DISTRICTS: DistrictSpec[] = [PINE_RIDGE, MARSH_FLATS, CANYON_RIM, WINTER_VALLEY];
export const districtById = (id: string): DistrictSpec => DISTRICTS.find((d) => d.id === id) ?? PINE_RIDGE;
