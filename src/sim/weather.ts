/**
 * Weather and night (plan part 5.7; PRD "Lighting, time of day and weather", RW-51). A day's conditions as
 * plain numbers the rest of the game reads: how well animals see, hear and smell the player, how cold the
 * shooter's hands are, and how the cartridge's speed shifts with the temperature. Rendering reads `sky` and
 * `night`. Pure and seeded. All numbers are gameplay values, not real ballistics or biology.
 */
import { Rng } from './rng';

export type Sky = 'clear' | 'rain' | 'snow' | 'fog';
/** What the player picks in the Hunt panel; 'forecast' rolls the day from the seed and the season. */
export type Conditions = 'dawn' | 'rain' | 'snow' | 'fog' | 'night' | 'forecast';
export type SeasonName = 'spring' | 'summer' | 'autumn' | 'winter';

export interface Weather {
  sky: Sky;
  night: boolean;
  /** Air temperature, °C. */
  temp: number;
  /** Hour of the day the outing starts. */
  hour: number;
  label: string;
  /** Multipliers on how well animals notice the player. */
  sightMul: number;
  hearMul: number;
  scentMul: number;
  /** 0 warm … 1 numb fingers: more sway, a slower bolt. */
  cold: number;
  /** Muzzle-velocity factor from the temperature (zeroed at 15 °C): cold shots strike low at long range. */
  mvFactor: number;
}

export const CONDITIONS: Record<Exclude<Conditions, 'forecast'>, string> = {
  dawn: 'Clear dawn',
  rain: 'Rain',
  snow: 'Snow',
  fog: 'Fog',
  night: 'Night (thermal optic)',
};

/** Builds a day from its sky, light and temperature. */
export function makeWeather(sky: Sky, night: boolean, temp: number): Weather {
  // Rain drums on leaves and masks footsteps; snow muffles them; fog and darkness hide the outline.
  const hearMul = sky === 'rain' ? 0.55 : sky === 'snow' ? 0.7 : 1;
  const sightMul = (sky === 'fog' ? 0.45 : sky === 'rain' ? 0.8 : sky === 'snow' ? 0.85 : 1) * (night ? 0.45 : 1);
  // Rain knocks scent down; still, damp night air pools it.
  const scentMul = sky === 'rain' ? 0.7 : night ? 1.1 : 1;
  const cold = Math.max(0, Math.min(1, (6 - temp) / 16 + (sky === 'rain' ? 0.25 : 0)));
  const mvFactor = 1 + 0.0011 * (temp - 15);
  const word = sky === 'clear' ? (night ? 'Clear night' : 'Clear') : sky[0]?.toUpperCase() + sky.slice(1) + (night ? ' at night' : '');
  return { sky, night, temp, hour: night ? 22.5 : 6.5, label: `${word} · ${Math.round(temp)} °C`, sightMul, hearMul, scentMul, cold, mvFactor };
}

const BASE_TEMP: Record<SeasonName, number> = { spring: 9, summer: 17, autumn: 7, winter: -3 };

/** A season's weather, rolled from a seed: autumn rains, winter snows, fog in the low valleys. */
export function forecast(seed: number, season: SeasonName, winterDistrict = false): Weather {
  const r = Rng.stream(seed, 'weather');
  const temp = BASE_TEMP[season] + (winterDistrict ? -6 : 0) + r.range(-4, 4);
  const roll = r.next();
  const wet = season === 'autumn' ? 0.35 : season === 'spring' ? 0.25 : season === 'summer' ? 0.12 : 0.2;
  const sky: Sky = roll < wet ? (temp <= 1 ? 'snow' : 'rain') : roll < wet + 0.12 ? 'fog' : 'clear';
  return makeWeather(sky, false, temp);
}

/** The day for a Hunt-panel choice. */
export function weatherFor(c: Conditions, seed: number, season: SeasonName, winterDistrict = false): Weather {
  const f = forecast(seed, season, winterDistrict);
  switch (c) {
    case 'forecast':
      return f;
    case 'dawn':
      return makeWeather('clear', false, winterDistrict ? -6 : 8);
    case 'rain':
      return makeWeather('rain', false, Math.max(3, f.temp));
    case 'snow':
      return makeWeather('snow', false, Math.min(-1, f.temp));
    case 'fog':
      return makeWeather('fog', false, f.temp);
    case 'night':
      return makeWeather('clear', true, f.temp - 4);
  }
}

export const normalizeConditions = (v: unknown): Conditions => (typeof v === 'string' && (v === 'forecast' || v in CONDITIONS) ? (v as Conditions) : 'dawn');
