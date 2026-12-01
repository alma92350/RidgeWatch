/**
 * The season report's reasoning (plan part 3.4; PRD "District Health Index", RW-06): which parts of the
 * Health Index moved this season, by how many points, and why, in words with the numbers behind them.
 * Also the valley map's shading: four zones whose state follows what lives there. Pure.
 */
import { deerK, health, total, type District, type Health } from './ecology';
import type { SeasonRecord } from './season';

export type Part = keyof Health['parts'];
export const WEIGHTS: Record<Part, number> = { deerBand: 0.15, impact: 0.2, boar: 0.2, wolves: 0.1, habitat: 0.25, structure: 0.1 };

export interface CauseLine {
  part: Part;
  /** Points of the Health Index this part moved (before any cap). */
  points: number;
  text: string;
}

const pct = (v: number): string => `${Math.round(v * 100)}%`;
const ratio = (d: District): number => {
  const f = d.deer.f[2] + d.deer.f[3];
  const m = d.deer.m[2] + d.deer.m[3];
  return m > 0 ? f / m : 9;
};

export function causeLines(a: District, b: District): CauseLine[] {
  const ha = health(a);
  const hb = health(b);
  const densA = total(a.deer) / deerK(a);
  const densB = total(b.deer) / deerK(b);
  const lines: CauseLine[] = [];
  for (const part of Object.keys(WEIGHTS) as Part[]) {
    const points = Math.round(100 * WEIGHTS[part] * (hb.parts[part] - ha.parts[part]));
    if (Math.abs(points) < 1) continue;
    const up = points > 0;
    let text = '';
    if (part === 'deerBand') text = `Deer at ${pct(densA)} → ${pct(densB)} of what the habitat can carry: ${up ? 'closer to' : 'further from'} the target band (70–100%).`;
    else if (part === 'impact') text = `Browse and rooting impact ${a.impact.toFixed(2)} → ${b.impact.toFixed(2)}: ${up ? 'saplings are recovering' : 'saplings and bark are being eaten faster than they grow'} (the limit is 0.95).`;
    else if (part === 'boar') {
      const ch = total(a.boar) > 0 ? (total(b.boar) - total(a.boar)) / total(a.boar) : 1;
      text = `Invasive boar ${ch >= 0 ? 'up' : 'down'} about ${pct(Math.abs(ch))}: ${up ? 'less rooting in the meadows' : 'more rooting, and more piglets next season'}${b.sounderBreak > 0 ? ' (a broken sounder breeds faster)' : ''}.`;
    } else if (part === 'wolves') text = `Wolves ${a.wolves} → ${b.wolves}: ${up ? 'the pack keeps grazers moving' : 'fewer wolves to keep grazers off the young trees'}.`;
    else if (part === 'habitat') text = `Habitat quality ${pct(a.habitat)} → ${pct(b.habitat)}: ${up ? 'recovering while the impact stays low' : 'worn down by browsing and rooting'}.`;
    else text = `Adult females per adult male ${ratio(a).toFixed(1)} → ${ratio(b).toFixed(1)}: ${up ? 'a more natural herd' : 'the herd is getting lopsided'}.`;
    lines.push({ part, points, text });
  }
  lines.sort((x, y) => Math.abs(y.points) - Math.abs(x.points));
  if (densB < 0.25) lines.unshift({ part: 'deerBand', points: 0, text: 'The deer herd is gutted: the Health Index is capped until it recovers.' });
  return lines;
}

/** The valley map: four zones, shaded 0 (healthy) … 1 (damaged), from a season record. */
export const ZONES = ['North woods', 'Meadows', 'Lake shore', 'High ridge'] as const;
export function zoneShades(r: SeasonRecord): number[] {
  const k = 300 * Math.max(0.2, r.habitat);
  const browse = r.deer / k; // deer browse the woods hardest
  const rooting = r.boar / 70; // boar root the meadows
  const fear = r.wolves >= 4 ? 0.85 : 1; // wolves keep grazers off the open shore
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  return [clamp((browse * 1.1 - 0.7) / 0.7), clamp((rooting + r.impact * 0.3 - 0.6) / 0.8), clamp(((r.impact * fear) - 0.7) / 0.6), clamp((1 - r.habitat) * 1.3 - 0.1)];
}
