import { health } from '../sim/ecology';
import { causeLines, ZONES, zoneShades } from '../sim/report';
import { planTotal, type SeasonRecord, type SeasonState } from '../sim/season';

/**
 * The season report (plan part 3.4): what changed, why (cause lines with the points each moved), what the
 * player and the other hunters did, and the valley over time: Health, the census bands, the browse plots,
 * and a small map of the valley's four zones for each season.
 */
const SEASON: Record<string, string> = { spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter' };
const label = (r: SeasonRecord) => `${SEASON[r.season]?.[0] ?? ''}${r.year}`;

/** A small line chart; `band` draws a shaded range (lo/hi) under the line. */
export function chart(title: string, rows: SeasonRecord[], line: (r: SeasonRecord) => number, o: { band?: (r: SeasonRecord) => [number, number]; limit?: number; max?: number; unit?: string } = {}): string {
  const W = 320;
  const H = 120;
  const L = 34;
  const B = 18;
  const n = rows.length;
  if (n === 0) return '';
  const vals = rows.flatMap((r) => [line(r), ...(o.band ? o.band(r) : []), ...(o.limit !== undefined ? [o.limit] : [])]);
  const dataMax = Math.max(1, ...vals);
  const top = o.max ?? dataMax * 1.1;
  const topLabel = o.max ?? (dataMax >= 10 ? Math.round(dataMax) : Math.round(dataMax * 100) / 100);
  const x = (i: number) => L + (n === 1 ? (W - L) / 2 : (i / (n - 1)) * (W - L - 8));
  const y = (v: number) => H - B - (v / top) * (H - B - 14);
  const path = rows.map((r, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(line(r)).toFixed(1)}`).join('');
  const band = o.band ? `<path class="band" d="${rows.map((r, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(o.band!(r)[1]).toFixed(1)}`).join('')}${[...rows].reverse().map((r, j) => `L${x(n - 1 - j).toFixed(1)},${y(o.band!(r)[0]).toFixed(1)}`).join('')}Z" />` : '';
  const limit = o.limit !== undefined ? `<line class="limit" x1="${L}" x2="${W - 4}" y1="${y(o.limit)}" y2="${y(o.limit)}" /><text class="lbl" x="${W - 6}" y="${y(o.limit) - 3}" text-anchor="end">limit ${o.limit}</text>` : '';
  const ticks = rows.map((r, i) => (n <= 8 || i % Math.ceil(n / 8) === 0 || i === n - 1 ? `<text class="lbl" x="${x(i)}" y="${H - 4}" text-anchor="middle">${label(r)}</text>` : '')).join('');
  const last = rows[n - 1] as SeasonRecord;
  return `<figure class="chart"><figcaption>${title}</figcaption><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${title}">
    <line class="axis" x1="${L}" x2="${W - 4}" y1="${H - B}" y2="${H - B}" />
    <text class="lbl" x="${L - 4}" y="${y(topLabel) + 4}" text-anchor="end">${topLabel}</text>
    <text class="lbl" x="${L - 4}" y="${H - B}" text-anchor="end">0</text>
    ${band}${limit}<path class="line" d="${path}" /><circle class="dot" cx="${x(n - 1)}" cy="${y(line(last))}" r="3.5" />${ticks}</svg></figure>`;
}

/** The valley's four zones for each season, shaded from healthy (green) to damaged (brown). */
export function valleyMap(rows: SeasonRecord[]): string {
  const shade = (v: number) => {
    const g = [78, 140, 74];
    const b = [150, 98, 50];
    const c = g.map((gv, i) => Math.round(gv + ((b[i] ?? 0) - gv) * v));
    return `rgb(${c.join(',')})`;
  };
  // A stylised valley: woods to the north, meadows in the middle, the lake shore to the east, the ridge to the west.
  const tile = (r: SeasonRecord) => {
    const z = zoneShades(r);
    return `<figure class="tile"><svg viewBox="0 0 60 60" role="img" aria-label="${label(r)}: ${ZONES.map((n, i) => `${n} ${Math.round((z[i] ?? 0) * 100)}% damaged`).join(', ')}">
      <path d="M2 2 H58 V22 C40 26 20 26 2 22 Z" fill="${shade(z[0] ?? 0)}" />
      <path d="M2 22 C20 26 40 26 58 22 V40 C40 44 22 44 2 40 Z" fill="${shade(z[1] ?? 0)}" />
      <path d="M38 40 C44 42 52 41 58 40 V58 H34 Z" fill="${shade(z[2] ?? 0)}" /><ellipse cx="50" cy="51" rx="7" ry="4" fill="#3d6b8a" />
      <path d="M2 40 C14 43 26 44 34 42 L34 58 H2 Z" fill="${shade(z[3] ?? 0)}" />
    </svg><figcaption>${label(r)}</figcaption></figure>`;
  };
  return `<div class="vmap">${rows.slice(-8).map(tile).join('')}</div><p class="note vmap-key">North woods (top) · meadows · ridge (bottom left) · lake shore. Green is healthy; brown is browsed or rooted.</p>`;
}

function toolsLine(before: SeasonState, after: SeasonState): string {
  const moved = planTotal(before.moved);
  const parts: string[] = [];
  if (moved) parts.push(`${moved} deer relocated`);
  if (before.tools.fertility.treated) parts.push(`${before.tools.fertility.treated} females under fertility control (${after.tools.fertility.seasons} season${after.tools.fertility.seasons === 1 ? '' : 's'} left)`);
  if (before.tools.collared.deer + before.tools.collared.boar) parts.push(`${before.tools.collared.deer} deer and ${before.tools.collared.boar} boar in collared groups`);
  return parts.length ? `<p>Toolbox: ${parts.join('; ')}.</p>` : '';
}

export function reportHtml(before: SeasonState, after: SeasonState): string {
  const h0 = health(before.district);
  const h1 = health(after.district);
  const delta = h1.index - h0.index;
  const rec = after.history.at(-1) as SeasonRecord;
  const prevRec = before.history.at(-1) as SeasonRecord;
  const lines = causeLines(before.district, after.district);
  const yours = rec.yours;
  const others = rec.taken - rec.yours;
  const fined = rec.violations;
  const rows = after.history;
  return `<h3>${SEASON[prevRec.season]}, year ${prevRec.year} is over</h3>
    <p class="big">Health ${h0.index} → <b>${h1.index}</b> (${delta >= 0 ? '+' : ''}${delta}) · <span class="rank ${h1.rank.toLowerCase()}">${h1.rank}</span></p>
    <h4>Why it changed</h4>
    ${lines.length ? `<ul class="causes">${lines.map((l) => `<li><b class="${l.points >= 0 ? 'plus' : 'minus'}">${l.points > 0 ? '+' : ''}${l.points || ''}</b> ${l.text}</li>`).join('')}</ul>` : '<p>Little changed: the valley held steady.</p>'}
    <h4>What was done</h4>
    <p>You took ${yours} in ${before.outings} outing${before.outings === 1 ? '' : 's'}; other licensed hunters took ${others}: ${rec.taken} of the ${planTotal(before.plan)} on the plan. ${fined ? `${fined} rule break${fined === 1 ? '' : 's'}: fined ${fined * 15}.` : 'No rule breaks.'}${after.district.suspended ? ' <b>Your licence is suspended for a year.</b>' : ''} Funds now ${after.funds}.</p>
    ${toolsLine(before, after)}
    ${before.leadShots > 0 ? `<p>You took ${before.leadShots} animal${before.leadShots === 1 ? '' : 's'} with lead-core ammunition: scavenging birds of prey feed on the remains. Birds of prey ${after.raptors < before.raptors ? 'fell' : 'held'} this season.</p>` : ''}
    ${after.disease.notes.length ? `<p class="${after.disease.alert ? 'alert' : ''}"><b>Boar disease:</b> ${after.disease.notes.join(' ')}</p>` : ''}
    ${after.predators.attacks.length ? `<p>Wolves and the farms: <b>${after.predators.attacks.at(-1)}</b> livestock attack${after.predators.attacks.at(-1) === 1 ? '' : 's'} reported this season${before.wolvesTaken ? `; ${before.wolvesTaken} wolf${before.wolvesTaken === 1 ? '' : 'ves'} shot${before.permitWolves ? ` (${before.permitWolves} under the permit)` : ''}` : ''}.${after.predators.permit ? ' <b>A problem-animal permit is granted for next season.</b>' : ''}</p>` : ''}
    ${rec.missing > 0 ? `<p class="alert"><b>Collared groups: ${rec.missing} animal${rec.missing === 1 ? '' : 's'} missing</b> with no cull, predator, disease or habitat cause on record. Someone may be taking animals unseen.</p>` : ''}
    <h4>The valley over time</h4>
    ${valleyMap(rows)}
    <div class="charts">
      ${chart('Health Index', rows, (r) => r.health, { max: 100 })}
      ${chart('Deer: census estimate and 95% band', rows, (r) => r.deerEst[1], { band: (r) => [r.deerEst[0], r.deerEst[2]] })}
      ${chart('Boar: census estimate and 95% band', rows, (r) => r.boarEst[1], { band: (r) => [r.boarEst[0], r.boarEst[2]] })}
      ${chart('Browse-impact plots (lead the Health Index)', rows, (r) => r.impactPlot, { limit: 0.95 })}
    </div>
    <button id="report-close" class="primary">On to ${SEASON[rec.season]}, year ${rec.year}</button>`;
}
