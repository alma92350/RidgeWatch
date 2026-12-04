import { health } from '../sim/ecology';
import { adjustPlan, canGoOut, cells, cellValue, OTHERS_FILL, OUTINGS, planTotal, pressureWord, seasonContract, setCell, yearOf, type Cell, type SeasonState } from '../sim/season';
import { planOf } from '../sim/season';
import { proposePlan, seasonOf } from '../sim/ecology';
import { runSeasonJob } from '../game/seasonclient';
import { METHODS, type Method } from '../sim/census';
import { chart, reportHtml } from './report';
import { canUseTool, toolContract } from '../sim/season';
import { TOOL_COST, type Purpose } from '../sim/tools';
import { indicators, livestockAttacks, PREDATOR_TOOLS, toolCost, type PredatorTool } from '../sim/predators';

/**
 * The season board (plan part 3.2; PRD "The cull plan"): the valley's health and its cause, the cull plan by
 * sex and age class with the Conservancy's proposal, the player's adjustments within limits, a forecast,
 * the outings left, the licence. Ending the season runs in the Worker (ADR-05).
 */
const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const SEASON: Record<string, string> = { spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter' };
export const seasonName = (s: SeasonState): string => `${SEASON[seasonOf(s.district)]}, year ${yearOf(s.district)}`;

export interface BoardHooks {
  get(): SeasonState;
  set(s: SeasonState): void;
  goOut(purpose: Purpose | null): void;
  close(): void;
}

let hooks: BoardHooks | null = null;
let forecastToken = 0;

function planRow(c: Cell, s: SeasonState, editable: boolean): string {
  const v = cellValue(s.plan, c);
  const taken = cellValue(s.taken, c);
  const key = `${c.species}-${c.sex}-${c.age}`;
  const ctl = c.locked
    ? `<span class="locked">${c.locked}</span>`
    : `<span class="stepper"><button data-cell="${key}" data-d="-1" aria-label="One fewer" ${!editable || v <= 0 ? 'disabled' : ''}>−</button><b>${v}</b><button data-cell="${key}" data-d="1" aria-label="One more" ${!editable || v >= c.max ? 'disabled' : ''}>+</button></span>`;
  return `<tr class="${c.locked ? 'is-locked' : ''}"><th>${c.label.replace(/^(Deer|Boar), /, '')}</th><td>${c.locked ? '–' : c.proposed}</td><td>${ctl}</td><td>${taken || ''}</td></tr>`;
}

export function renderBoard(): void {
  if (!hooks) return;
  const s = hooks.get();
  const d = s.district;
  const h = health(d);
  const editable = s.outings === 0 && !d.suspended;
  $('board-title').textContent = `Pine Ridge · ${seasonName(s)}`;
  $('board-health').innerHTML = `<b class="rank ${h.rank.toLowerCase()}">Health ${h.index} · ${h.rank}</b> <span>${h.cause[0]?.toUpperCase()}${h.cause.slice(1)}.</span>`;
  $('board-status').textContent = `Outings ${s.outings} of ${OUTINGS} · the animals are ${pressureWord(s.pressure)} · ${d.suspended ? `licence suspended until ${SEASON[['spring', 'summer', 'autumn', 'winter'][d.suspendedUntil % 4] ?? 'spring']}, year ${Math.floor(d.suspendedUntil / 4) + 1}` : 'licence valid'} · rule breaks this year ${d.violations}${s.breaks ? ` (+${s.breaks} this season)` : ''}`;
  renderCensus(s);
  const all = cells(d);
  const group = (sp: 'deer' | 'boar') => `<tr class="sp"><th colspan="4">${sp === 'deer' ? 'Deer' : 'Boar (invasive)'}</th></tr>${all.filter((c) => c.species === sp).map((c) => planRow(c, s, editable)).join('')}`;
  $('board-plan').innerHTML = `<thead><tr><th>Class</th><th>Proposed</th><th>Your plan</th><th>Taken</th></tr></thead><tbody>${group('deer')}${group('boar')}</tbody>`;
  $('board-note').textContent = d.suspended
    ? 'Your licence is suspended after three rule breaks in a year. End the season to let time pass.'
    : s.outings > 0
      ? 'The plan is set for this season once you have gone out.'
      : `The Conservancy proposes ${planTotal(planOf(proposePlan(d)))} animals; your plan has ${planTotal(s.plan)}. Your outings are your share; other licensed hunters carry out about ${Math.round(OTHERS_FILL * 100)}% of the rest at the season's end. Numbers are controlled through females and young.`;
  const go = $<HTMLButtonElement>('board-go');
  const toolSel = $<HTMLSelectElement>('board-tool');
  for (const opt of Array.from(toolSel.options)) if (opt.value !== 'rifle') opt.disabled = !canUseTool(s, opt.value as Purpose);
  if (toolSel.selectedOptions[0]?.disabled) toolSel.value = 'rifle';
  const purpose = toolSel.value === 'rifle' ? null : (toolSel.value as Purpose);
  go.disabled = !canGoOut(s) || (purpose !== null && !canUseTool(s, purpose));
  const c = purpose ? toolContract(s, purpose) : seasonContract(s);
  go.textContent = !canGoOut(s) ? (d.suspended ? 'Licence suspended' : 'No outings left') : purpose ? `Go out with the Wren (${s.outings + 1} of ${OUTINGS})` : `Go out (${s.outings + 1} of ${OUTINGS})${c.allowed ? '' : ': watch only'}`;
  toolSel.title = purpose ? `Each animal worked costs ${TOOL_COST[purpose]}; funds ${s.funds}` : '';
  $<HTMLButtonElement>('board-reset').hidden = !editable;
  void renderForecast(s);
}

async function renderForecast(s: SeasonState): Promise<void> {
  const token = ++forecastToken;
  const el = $('board-forecast');
  el.classList.add('busy');
  const r = await runSeasonJob({ kind: 'forecast', district: s.district, plan: s.plan });
  if (token !== forecastToken || r.kind !== 'forecast') return;
  const f = r.forecast;
  el.classList.remove('busy');
  el.innerHTML = `<p><b>Forecast with this plan:</b> Health ${f.now} now → next season ${f.next.mean} (${f.next.lo}–${f.next.hi}) → in a year ${f.year.mean} (${f.year.lo}–${f.year.hi}).</p>${f.warnings.length ? `<ul class="warn">${f.warnings.map((w) => `<li>${w}</li>`).join('')}</ul>` : '<p class="ok">No warnings: the plan keeps the herd in shape.</p>'}`;
}

function onPlanClick(e: Event): void {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-cell]');
  if (!b || !hooks) return;
  const [species, sex, age] = (b.dataset.cell ?? '').split('-');
  const s = hooks.get();
  const cell = { species: species as 'deer' | 'boar', sex: sex as 'f' | 'm', age: Number(age) };
  const plan = adjustPlan(s.district, setCell(s.plan, cell, cellValue(s.plan, cell) + Number(b.dataset.d))).plan;
  hooks.set({ ...s, plan });
  renderBoard();
}

async function onEnd(): Promise<void> {
  if (!hooks) return;
  const before = hooks.get();
  const btn = $<HTMLButtonElement>('board-end');
  btn.disabled = true;
  const r = await runSeasonJob({ kind: 'end', state: before });
  btn.disabled = false;
  if (r.kind !== 'end') return;
  hooks.set(r.state);
  showReport(before, r.state);
  renderBoard();
}

/** The season report (part 3.4): what changed, why, what was done, and the valley over time. */
export function showReport(before: SeasonState, after: SeasonState): void {
  const el = $('board-report');
  el.hidden = false;
  el.innerHTML = reportHtml(before, after);
  el.scrollIntoView({ block: 'start' });
  $('report-close').addEventListener('click', () => (el.hidden = true), { once: true });
}

/** The census as estimates (part 3.3): bands, the browse plots, the methods for next season, the funds. */
function renderCensus(s: SeasonState): void {
  const c = s.census;
  const band = (e: { mid: number; lo: number; hi: number }) => `<b>${e.mid}</b> <span class="band">(${e.lo}–${e.hi})</span>`;
  const used = c.deer.methods.map((m) => METHODS[m].label.toLowerCase()).join(', ');
  $('board-census').innerHTML = `<tbody>
    <tr><th>Deer</th><td>${band(c.deer)}</td></tr>
    <tr><th>Boar</th><td>${band(c.boar)}</td></tr>
    <tr><th>Wolves</th><td><b>${c.wolves}</b> <span class="band">(tracked pack)</span></td></tr>
    <tr><th>Browse plots</th><td><b class="${c.impact > 0.95 ? 'over' : ''}">${c.impact.toFixed(2)}</b> <span class="band">(${c.impactBand[0].toFixed(2)}–${c.impactBand[1].toFixed(2)}; limit 0.95)</span></td></tr>
    <tr><th>Boar disease</th><td>${s.disease.alert ? `<b class="over">Alert open</b> · ${s.disease.order === 'ban' ? 'movement ban: no game leaves the valley, the grant is cut by 20' : 'sampling order: every boar culled is sampled'} · ${s.disease.positives} positive so far` : 'No alert. Report any boar found dead (E); the vet tests it.'}</td></tr>
    <tr><th>Small game</th><td>${indicators(s.district).map((i) => `${i.label} <b class="${i.good ? '' : 'over'}">${i.word}</b>`).join(' · ')}</td></tr>
    <tr><th>Birds of prey</th><td><b class="${s.raptors < 0.5 ? 'over' : ''}">${s.raptors > 0.75 ? 'thriving' : s.raptors > 0.5 ? 'steady' : s.raptors > 0.3 ? 'thin' : 'scarce'}</b> <span class="band">(lead in remains poisons them; lead-free ammunition leaves none)</span></td></tr>
    ${s.tools.collared.deer + s.tools.collared.boar > 0 ? `<tr><th>Collared</th><td>${s.tools.collared.deer} deer, ${s.tools.collared.boar} boar</td></tr>` : ''}
  </tbody>`;
  $('board-census-note').textContent = `Estimates with a 95% band from: ${used}. Better methods narrow the band.`;
  $('board-methods').innerHTML = `<p class="note">Next season's census (paid at the season's end) · funds <b>${s.funds}</b></p>${(['dung', 'camera'] as Method[])
    .map((m) => `<label class="check"><input type="checkbox" data-method="${m}" ${s.methods.includes(m) ? 'checked' : ''} /> ${METHODS[m].label} (${METHODS[m].cost}) <small>${METHODS[m].note}</small></label>`)
    .join('')}`;
  renderPredators(s);
  const hist = s.history;
  $('board-trend').innerHTML = hist.length > 1 ? chart('Deer estimate by season', hist, (r) => r.deerEst[1], { band: (r) => [r.deerEst[0], r.deerEst[2]] }) + chart('Browse plots by season', hist, (r) => r.impactPlot, { limit: 0.95 }) : '';
}

/** Predator conflict (part 5.4): livestock attacks, the non-lethal tools, the problem-animal permit. */
function renderPredators(s: SeasonState): void {
  const p = s.predators;
  const last = p.attacks.length ? p.attacks.slice(-4).join(' → ') : 'none reported yet';
  const expect = livestockAttacks(s.district, p.tools);
  const permit = p.permit
    ? '<p class="ok"><b>Problem-animal permit granted:</b> one wolf that keeps taking sheep may be shot this season. Any other wolf is still a rule break.</p>'
    : '<p class="note">Wolves are protected. A permit for one problem wolf is granted only if attacks stay at 4 or more for two seasons with tools in place.</p>';
  $('board-predators').innerHTML = `<p class="note"><b>Wolves and the farms</b> · attacks on livestock: ${last} · expected next season ${expect} · tools cost ${toolCost(p.tools)} a season</p>${(Object.keys(PREDATOR_TOOLS) as PredatorTool[])
    .map((t) => `<label class="check"><input type="checkbox" data-ptool="${t}" ${p.tools[t] ? 'checked' : ''} /> ${PREDATOR_TOOLS[t].label} (${PREDATOR_TOOLS[t].cost}) <small>${PREDATOR_TOOLS[t].note}</small></label>`)
    .join('')}${permit}`;
}

export function openBoard(h: BoardHooks): void {
  hooks = h;
  $('board').hidden = false;
  $('menu').hidden = true;
  renderBoard();
}

export function closeBoard(): void {
  $('board').hidden = true;
  $('board-report').hidden = true;
  $('menu').hidden = false;
  hooks?.close();
}

let wired = false;
export function wireBoard(): void {
  if (wired) return;
  wired = true;
  $('board-plan').addEventListener('click', onPlanClick);
  $('board-methods').addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement;
    if (!hooks || !el.dataset.method) return;
    const s = hooks.get();
    const m = el.dataset.method as Method;
    hooks.set({ ...s, methods: el.checked ? [...new Set([...s.methods, m])] : s.methods.filter((x) => x !== m) });
    renderBoard();
  });
  $('board-predators').addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement;
    if (!hooks || !el.dataset.ptool) return;
    const s = hooks.get();
    hooks.set({ ...s, predators: { ...s.predators, tools: { ...s.predators.tools, [el.dataset.ptool]: el.checked } } });
    renderBoard();
  });
  $('board-end').addEventListener('click', () => void onEnd());
  $('board-go').addEventListener('click', () => {
    const v = $<HTMLSelectElement>('board-tool').value;
    hooks?.goOut(v === 'rifle' ? null : (v as Purpose));
  });
  $('board-tool').addEventListener('change', () => renderBoard());
  $('board-close').addEventListener('click', closeBoard);
  $('board-reset').addEventListener('click', () => {
    if (!hooks) return;
    const s = hooks.get();
    hooks.set({ ...s, plan: adjustPlan(s.district, planOf(proposePlan(s.district))).plan });
    renderBoard();
  });
}
