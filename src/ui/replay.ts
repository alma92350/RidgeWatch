import type { Trace } from '../sim/replay';

/**
 * Draws the shot replay (RW-45): the flight from the side and from above, wind arrows per third,
 * hold used against the ideal, and the trigger and timing grades. Lines and numbers only: no animal, no wound.
 */
const fmt = (v: number) => `${v >= 0 ? '' : '−'}${Math.abs(v).toFixed(1)}`;

function plot(points: Array<[number, number]>, range: number, label: string, unit: string, arrows?: number[]): string {
  const W = 640;
  const H = 150;
  const pad = 28;
  const maxY = Math.max(0.05, ...points.map((p) => Math.abs(p[1]))) * 1.25;
  const x = (d: number) => pad + (d / range) * (W - pad * 2);
  const y = (v: number) => H / 2 - (v / maxY) * (H / 2 - 16);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join('');
  const end = points.at(-1) ?? [range, 0];
  const arrowsSvg = (arrows ?? [])
    .map((w, i) => {
      const cx = x(((i + 0.5) / 3) * range);
      const len = Math.max(-40, Math.min(40, w * 8));
      return `<g class="wind"><line x1="${cx - len / 2}" y1="18" x2="${cx + len / 2}" y2="18" /><circle cx="${cx + len / 2}" cy="18" r="3" /><text x="${cx}" y="34" text-anchor="middle">${fmt(w)} m/s</text></g>`;
    })
    .join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="replay-plot" role="img" aria-label="${label}">
    <text x="${pad}" y="${H - 6}" class="lbl">${label}</text>
    <line x1="${pad}" y1="${H / 2}" x2="${W - pad}" y2="${H / 2}" class="los" />
    ${[1, 2].map((k) => `<line x1="${x((k / 3) * range)}" y1="10" x2="${x((k / 3) * range)}" y2="${H - 18}" class="third" />`).join('')}
    ${arrowsSvg}
    <path d="${d}" class="flight" />
    <circle cx="${x(end[0])}" cy="${y(end[1])}" r="4" class="end" />
    <text x="${W - pad}" y="${H - 6}" text-anchor="end" class="lbl">${Math.round(range)} m · ${fmt(end[1] * 100)} ${unit}</text>
  </svg>`;
}

export function renderReplay(el: HTMLElement, t: Trace): void {
  const row = (k: string, v: string) => `<tr><th>${k}</th><td>${v}</td></tr>`;
  el.innerHTML = `<h2>Shot replay</h2>
    ${plot(t.side, t.range, 'From the side: the flight against your line of sight', 'cm')}
    ${plot(t.top, t.range, 'From above: drift, and the crosswind in each third', 'cm', [t.zones.near, t.zones.mid, t.zones.far])}
    <table class="replay-table">
      ${row('Range', `${Math.round(t.range)} m`)}
      ${row('Drop at the aim point', `${t.drop.toFixed(1)} mrad below the bore line`)}
      ${row('Your hold (up · right)', `${fmt(t.hold.elev)} · ${fmt(t.hold.wind)} mrad`)}
      ${row('Ideal hold (up · right)', `${fmt(t.ideal.elev)} · ${fmt(t.ideal.wind)} mrad`)}
      ${row('Impact against the aim', `${fmt(t.actual.up)} up · ${fmt(t.actual.right)} right (mrad)`)}
      ${row('Trigger', t.trigger.grade)}
      ${row('Timing', t.timing.grade)}
    </table>
    <div class="row"><button id="replay-close" class="primary">Close (R)</button></div>`;
}
