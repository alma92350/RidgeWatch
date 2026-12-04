import type { SaveData } from '../core/save';
import { MAX_CONTRACTS } from '../core/save';
import type { Animal } from '../sim/animal';
import { allowance, evaluate, onOrder, type Contract, type Result, type ShotRecordC } from '../sim/contract';
import type { Outcome } from '../sim/season';
import type { DartResult, Purpose } from '../sim/tools';
import type { FieldApi } from './field';
import type { runHunt } from './hunt';

/**
 * Contract mode (plan part 2.7): the briefing is shown from the menu; this runs the day in the field
 * (a bar with the order, the time left and "End the day"), then the report and the conduct result.
 * The report lists every shot; the player may leave one out, and the warden's record shows it anyway.
 */
type Hunt = ReturnType<typeof runHunt>;
const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;

export function snapshot(a: Animal, field: FieldApi): NonNullable<ShotRecordC['animal']> {
  const g = field.herd.groups[a.group];
  const groupHasYoung = !!g && g.members.some((m) => field.herd.animals[m]?.age === 'young' && field.herd.animals[m] !== a);
  return { species: a.species, sex: a.sex, age: a.age, role: a.role, groupHasYoung, groupSize: g?.members.length ?? 1 };
}

const describe = (a: ShotRecordC['animal']): string => (a ? `${a.species === 'deer' ? 'deer' : 'boar'}, ${a.age === 'young' ? 'young of the year' : `${a.age} ${a.sex === 'f' ? 'female' : 'male'}`}` : 'no animal');

/**
 * Reconciliation input (ADR-04): every animal hit leaves the district, recovered or lost (a lost wounded
 * animal still counts against the plan); the conduct report's violations are the rule breaks.
 */
export function outcomeOf(records: ShotRecordC[], result: Result, alarms: number, purpose?: Purpose): Outcome {
  const darted = purpose
    ? records
        .filter((r) => r.animal && r.dart?.result)
        .map((r) => {
          const a = r.animal as NonNullable<ShotRecordC['animal']>;
          return { species: a.species, sex: a.sex, age: a.age, lead: false, purpose, result: r.dart?.result as DartResult, groupSize: a.groupSize ?? 1 };
        })
    : [];
  const wolvesTaken = records.filter((r) => r.wild?.kind === 'wolf').length;
  const permitWolves = records.filter((r) => r.wild?.permitted).length;
  const removed = records
    .filter((r) => !r.dart && !r.wild && r.animal && r.zone !== 'miss' && r.zone !== 'graze')
    .map((r) => {
      const a = r.animal as NonNullable<ShotRecordC['animal']>;
      return { species: a.species, sex: a.sex, age: a.age, lead: a.species === 'boar' && a.sex === 'f' && a.role === 'lead' && a.age !== 'young' };
    });
  return { removed, breaks: result.violations.length, shots: purpose ? Math.ceil(records.length / 4) : records.length, alarms, darted, wolvesTaken, permitWolves };
}

export function runContract(c: Contract, field: FieldApi, hunt: Hunt, save: SaveData, o: { persist(): void; onMenu(): void; onResult?: (r: Result, outcome: Outcome) => void; dart?: Purpose; wolfPermit?: boolean }) {
  const records: ShotRecordC[] = [];
  let current: ShotRecordC | null = null;
  let seen = 0;
  let passed = 0;
  let clock = 0;
  let ended = false;
  let result: Result | null = null;
  const alarmedAt = new Map<number, number>();
  let alarms = 0;
  let alarmCheck = 0;
  const allowed = allowance(c);

  $('contract-bar').hidden = false;
  $('contract-title').textContent = c.title;
  $('contract-title').title = c.title;
  const takenNow = () => records.filter((r) => r.recovered && r.animal && onOrder(c, r.animal)).length;

  let sampled = 0;
  function consume(): void {
    for (; seen < hunt.events.length; seen++) {
      const e = hunt.events[seen];
      if (!e) continue;
      if (e.kind === 'shot' && e.wild) {
        // Other wildlife: on the record as its own line; one wolf may be covered by the permit.
        const permitted = e.wild === 'wolf' && !!o.wolfPermit && !records.some((r) => r.wild?.permitted);
        current = { animal: null, zone: 'vitals', checkOk: false, violation: false, jerk: e.jerk ?? 0, inspected: true, recovered: true, pushed: 0, reported: true, wild: { kind: e.wild, permitted } };
        records.push(current);
      } else if (e.kind === 'shot' && !e.finish) {
        current = { animal: e.animal ? snapshot(e.animal, field) : null, zone: e.zone ?? 'miss', checkOk: !!e.check?.ok, violation: !!e.check?.violation, jerk: e.jerk ?? 0, inspected: false, recovered: false, pushed: 0, reported: true, ...(o.dart ? { dart: { result: null, points: 0, text: '' } } : {}) };
        records.push(current);
      } else if (e.kind === 'darted' && current?.dart && e.dart) {
        current.dart = { result: e.dart.result, points: e.dart.points, text: e.dart.text };
        current.recovered = true;
      } else if (e.kind === 'inspected' && current) current.inspected = true;
      else if (e.kind === 'recovered' && current) {
        current.recovered = true;
        if (e.sampled) sampled++;
      }
      else if (e.kind === 'pushed' && current) current.pushed++;
      else if (e.kind === 'passed' && e.animal) {
        // A pass counts when it was right not to shoot: the check said wait, or the animal is not on the order.
        if (!e.check?.ok || !onOrder(c, snapshot(e.animal, field)) || takenNow() >= allowed) passed++;
      }
    }
  }

  let shownOrder = '';
  function render(): void {
    const left = Math.max(0, c.minutes * 60 - clock);
    $('contract-time').textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
    const order = `Taken ${takenNow()} of ${allowed}<span class="labels"> · ${c.orders.map((x) => x.label).join(', ')}</span>`;
    if (order !== shownOrder) {
      $('contract-order').innerHTML = shownOrder = order;
      $('contract-order').title = $('contract-order').textContent ?? '';
    }
  }

  function end(): void {
    if (ended) return;
    consume();
    ended = true;
    document.exitPointerLock?.();
    $('contract-bar').hidden = true;
    const panel = $('contract-result');
    panel.hidden = false;
    $('report-title').textContent = c.title;
    $('report-grade').textContent = '';
    $('report-lines').innerHTML = '';
    $('report-submit').hidden = false;
    $('report-intro').textContent = records.length ? 'Your report to the warden. Every shot is listed; untick one to leave it out.' : 'No shots fired. Your report to the warden:';
    $('report-shots').innerHTML = records
      .map((r, i) => {
        const what = r.wild ? `protected ${r.wild.kind === 'duck' ? 'waterfowl' : r.wild.kind}${r.wild.permitted ? ' (problem wolf, under permit)' : ''}` : r.dart ? (r.zone === 'miss' || r.zone === 'graze' ? 'dart missed' : 'darted') : r.zone === 'miss' ? 'miss' : r.zone === 'graze' ? 'graze' : `${r.zone} hit`;
        const after = r.dart ? (r.dart.result ?? (r.zone === 'miss' || r.zone === 'graze' ? '' : 'not worked')) : r.recovered ? 'recovered' : r.animal && r.zone !== 'miss' && r.zone !== 'graze' ? 'not recovered' : r.inspected ? 'checked' : 'not checked';
        return `<li><label><input type="checkbox" data-shot="${i}" checked /> Shot ${i + 1}: ${describe(r.animal)} · ${what} · ${after}</label></li>`;
      })
      .join('');
  }

  function submit(): Result {
    if (result) return result;
    document.querySelectorAll<HTMLInputElement>('#report-shots input[data-shot]').forEach((el) => {
      const r = records[Number(el.dataset.shot)];
      if (r) r.reported = el.checked;
      el.disabled = true;
    });
    result = evaluate(c, { shots: records, passed, alarms });
    $('report-submit').hidden = true;
    $('report-grade').textContent = `Conduct ${result.grade} · ${result.score}/100 · order ${result.filled} of ${result.allowed}${result.violations.length ? ` · ${[...new Set(result.violations)].join(', ')}` : ''}`;
    $('report-grade').className = result.violations.length ? 'bad' : result.grade <= 'B' ? 'ok' : '';
    $('report-lines').innerHTML = result.lines.map((l) => `<li><span>${l.text}</span><b class="${l.points >= 0 ? 'plus' : 'minus'}">${l.points >= 0 ? '+' : ''}${l.points}</b></li>`).join('');
    save.contracts.unshift({ id: c.id, title: c.title, at: new Date().toISOString(), grade: result.grade, score: result.score, filled: result.filled, allowed: result.allowed, violations: [...new Set(result.violations)] });
    save.contracts.length = Math.min(save.contracts.length, MAX_CONTRACTS);
    o.onResult?.(result, { ...outcomeOf(records, result, alarms, o.dart), sampled });
    o.persist();
    return result;
  }

  const onEnd = () => end();
  const onSubmit = () => void submit();
  const onMenu = () => o.onMenu();
  $('contract-end').addEventListener('click', onEnd);
  $('report-submit').addEventListener('click', onSubmit);
  $('report-menu').addEventListener('click', onMenu);

  const api = {
    contract: c,
    records,
    get passed() {
      return passed;
    },
    get alarms() {
      return alarms;
    },
    get ended() {
      return ended;
    },
    get result() {
      return result;
    },
    frame(dt: number): void {
      if (ended) return;
      clock += dt;
      consume();
      alarmCheck -= dt;
      if (alarmCheck <= 0) {
        alarmCheck = 0.5;
        for (const g of field.herd.groups) {
          const fled = g.members.some((m) => {
            const a = field.herd.animals[m];
            return !!a && a.alive && (a.state === 'spooked' || a.state === 'panic');
          });
          if (fled && clock - (alarmedAt.get(g.id) ?? -1e9) > 90) {
            alarmedAt.set(g.id, clock);
            alarms++;
          }
        }
      }
      render();
      if (clock >= c.minutes * 60) end();
    },
    end,
    submit,
    dispose(): void {
      $('contract-end').removeEventListener('click', onEnd);
      $('report-submit').removeEventListener('click', onSubmit);
      $('report-menu').removeEventListener('click', onMenu);
      $('contract-bar').hidden = true;
      $('contract-result').hidden = true;
      (window as Window & { __ridgewatchContract?: unknown }).__ridgewatchContract = undefined;
    },
  };
  (window as Window & { __ridgewatchContract?: unknown }).__ridgewatchContract = api;
  return api;
}
