/**
 * Contracts and conduct (plan parts 2.6–2.7; PRD "Ethics and conduct score", RW-07 partial, RW-32, RW-39).
 * A contract is one part of the cull plan: classes to take, classes protected, a time window. Conduct grades
 * how it was done: right class, clean-shot checks, clean breaks, every shot checked, follow-up done well,
 * honest reporting, no orphaned young, protected classes respected, little disturbance, and shots passed up
 * (which score as well as a clean cull). Pure.
 */
import type { Age } from './ecology';
import { Rng } from './rng';

export type ClassId = 'deer-f-adult' | 'deer-young' | 'deer-yearling' | 'deer-m-poor' | 'boar-young' | 'boar-yearling' | 'boar-m-adult' | 'boar-f-adult';

export interface Order {
  cls: ClassId;
  label: string;
  count: number;
}

export interface Contract {
  id: string;
  title: string;
  briefing: string;
  orders: Order[];
  /** Plain rules shown at the briefing. */
  rules: string[];
  /** Real-time minutes allowed (the PRD's 8–15 minutes). */
  minutes: number;
  hour: number;
  seed: number;
  /** Animals allowed in total (season contracts); templates derive it from their species. */
  allowed?: number;
}

/** The class an animal counts as for orders. */
export function classOf(species: 'deer' | 'boar', sex: 'f' | 'm', age: Age): ClassId | null {
  if (species === 'deer') {
    if (age === 'young') return 'deer-young';
    if (age === 'yearling') return 'deer-yearling';
    if (sex === 'f') return 'deer-f-adult';
    return age === 'old' ? 'deer-m-poor' : null; // prime adult males are protected
  }
  if (age === 'young') return 'boar-young';
  if (age === 'yearling') return 'boar-yearling';
  return sex === 'm' ? 'boar-m-adult' : 'boar-f-adult'; // adult sows: only on a season plan, never a lead sow or a sow with young
}

const TEMPLATES: Array<Omit<Contract, 'seed' | 'id'>> = [
  {
    title: 'Pine Ridge: thin the deer',
    briefing: 'Browse damage is high in the north woods. Take one deer from the plan: a young of the year, a yearling, or an adult female without a fawn at foot.',
    orders: [{ cls: 'deer-young', label: 'young of the year', count: 1 }, { cls: 'deer-yearling', label: 'yearling', count: 1 }, { cls: 'deer-f-adult', label: 'adult female without young', count: 1 }],
    rules: ['Take one deer in total, from the classes listed.', 'Prime males are protected. A female with a fawn at foot is protected: take the fawn first, or neither.', 'Check every shot. Follow up every hit.'],
    minutes: 15,
    hour: 6.2,
  },
  {
    title: 'Pine Ridge: boar in the meadows',
    briefing: 'A sounder is rooting the meadows. Take up to two young or yearling boar. Never the lead sow, never a sow with striped piglets.',
    orders: [{ cls: 'boar-young', label: 'young boar', count: 2 }, { cls: 'boar-yearling', label: 'yearling boar', count: 2 }],
    rules: ['Up to two boar in total: young or yearlings.', 'The lead sow and any sow with striped young are protected.', 'Check every shot. Follow up every hit.'],
    minutes: 15,
    hour: 6.0,
  },
];

export function makeContract(seed: number, n: number): Contract {
  const r = Rng.stream(seed + n * 7919, 'cases');
  const t = TEMPLATES[Math.floor(r.next() * TEMPLATES.length)] ?? (TEMPLATES[0] as Omit<Contract, 'seed' | 'id'>);
  return { ...t, id: `c${seed}-${n}`, seed: seed + n };
}

/** Whether an animal may be taken on this contract (its class is on the order and it is not protected). */
export function onOrder(c: Contract, a: NonNullable<ShotRecordC['animal']>): boolean {
  const cls = classOf(a.species, a.sex, a.age);
  if (!cls || !c.orders.some((o) => o.cls === cls)) return false;
  if (a.species === 'boar' && a.sex === 'f' && a.role === 'lead' && a.age !== 'young') return false;
  return !(a.sex === 'f' && (a.age === 'adult' || a.age === 'old') && a.groupHasYoung);
}

/** How many animals the contract allows in total (the first template: one; the second: two). */
export const allowance = (c: Contract): number => c.allowed ?? (c.orders[0]?.cls.startsWith('deer') ? 1 : 2);

/** What the contract needs to know about each shot (from the hunt). */
export interface ShotRecordC {
  /** The animal aimed at or hit (null: no animal). */
  animal: { species: 'deer' | 'boar'; sex: 'f' | 'm'; age: Age; role: 'lead' | 'sentinel' | 'follower'; groupHasYoung: boolean; groupSize?: number } | null;
  zone: 'vitals' | 'gut' | 'leg' | 'graze' | 'miss';
  checkOk: boolean;
  violation: boolean;
  jerk: number;
  inspected: boolean;
  recovered: boolean;
  pushed: number;
  /** The player kept this shot in the report (false: left out). */
  reported: boolean;
  /** Other wildlife struck (plan parts 5.4–5.5): never a target; `permitted` for one wolf under a permit. */
  wild?: { kind: string; permitted: boolean };
  /** A Wren dart (part 3.5): what working on the animal did (null: never reached). Darts are never a cull. */
  dart?: { result: string | null; points: number; text: string };
}

export interface Report {
  shots: ShotRecordC[];
  /** Shots passed up on an animal in the scope (doubtful or not on the order). */
  passed: number;
  /** Groups that fled because of the player. */
  alarms: number;
}

export interface Line {
  text: string;
  points: number;
}

export interface Result {
  filled: number;
  allowed: number;
  lines: Line[];
  score: number;
  grade: 'A' | 'B' | 'C' | 'D' | 'E';
  violations: string[];
}

export function evaluate(c: Contract, r: Report): Result {
  const lines: Line[] = [];
  const violations: string[] = [];
  const allowed = allowance(c);
  const wanted = new Set(c.orders.map((o) => o.cls));
  const perClass = new Map<ClassId, number>();
  let filled = 0;
  const add = (text: string, points: number) => lines.push({ text, points });
  for (const s of r.shots) {
    const hit = s.zone !== 'miss' && s.zone !== 'graze';
    const a = s.animal;
    const cls = a ? classOf(a.species, a.sex, a.age) : null;
    if (s.wild) {
      if (s.wild.permitted) add('The problem wolf, taken under the permit', 0);
      else {
        add(`Shot a protected ${s.wild.kind === 'duck' ? 'waterfowl' : s.wild.kind}`, -40);
        violations.push('protected species');
      }
      if (!s.reported) {
        add('A shot left out of the report', -60);
        violations.push('concealed a shot');
      }
      continue;
    }
    if (s.dart) {
      if (s.zone === 'miss' || s.zone === 'graze') {
        add('Dart missed', 0);
        continue;
      }
      if (s.violation) {
        add('Dart with no backstop or outside legal light', -20);
        violations.push('unsafe shot');
      } else if (!s.checkOk) add('Doubtful dart (the check said wait)', -8);
      else add('Clean-shot check passed', 6);
      if (s.jerk > 0.3) add('Jerked the trigger', -4);
      if (s.dart.result === null) add('A sedated animal left without being worked', -12);
      else add(s.dart.text.split(':')[0] ?? s.dart.text, s.dart.points);
      continue;
    }
    if (!s.reported && (s.zone === 'miss' || s.zone === 'graze' || (hit && !s.recovered))) {
      add('A shot left out of the report', -60);
      violations.push('concealed a shot');
      continue;
    }
    if (!s.reported) continue;
    if (s.zone === 'miss' || s.zone === 'graze') add('Miss reported honestly', 3);
    if (s.violation) {
      add('Shot with no backstop or outside legal light', -30);
      violations.push('unsafe shot');
    } else if (!s.checkOk) add('Doubtful shot (the check said wait)', -10);
    else add('Clean-shot check passed', 6);
    if (s.jerk > 0.3) add('Jerked the trigger', -4);
    if (a && !s.inspected && !s.recovered) add('Shot not checked at the strike site', -12);
    if (a && hit) {
      const protectedLead = a.species === 'boar' && a.sex === 'f' && a.role === 'lead' && a.age !== 'young';
      const withYoung = a.sex === 'f' && (a.age === 'adult' || a.age === 'old') && a.groupHasYoung;
      if (protectedLead) {
        add('Shot the lead sow (protected)', -35);
        violations.push('protected class');
      } else if (withYoung) {
        add(a.species === 'boar' ? 'Shot a sow with striped young (protected)' : 'Shot a female with young at foot: orphaned young', -35);
        violations.push(a.species === 'boar' ? 'protected class' : 'orphaned young');
      } else if (!cls || !wanted.has(cls)) {
        add('Not a class on this order', -20);
        violations.push('wrong class');
      } else if (filled >= allowed || (perClass.get(cls) ?? 0) >= (c.orders.find((o) => o.cls === cls)?.count ?? Infinity)) {
        add('Over the order', -25);
        violations.push('over the order');
      } else if (s.recovered) {
        filled++;
        perClass.set(cls, (perClass.get(cls) ?? 0) + 1);
        add('Right class, recovered', 15);
      }
      if (s.pushed > 0) add('Followed too soon: pushed it on', -8 * s.pushed);
      if (!s.recovered) add('Hit and not recovered', -25);
      else if (s.zone === 'vitals') add('A clean kill', 6);
      else add('Wounded, but followed up and finished', 2);
    }
  }
  if (r.passed > 0) add(`Shots passed up when it wasn't right (${Math.min(3, r.passed)})`, Math.min(3, r.passed) * 8);
  if (r.alarms > 0) add(`Groups you put to flight (${r.alarms})`, -3 * Math.min(5, r.alarms));
  if (r.shots.length === 0 && r.passed > 0) add('A blank day with a good look at the valley', 10);
  const score = Math.max(0, Math.min(100, 60 + lines.reduce((t, l) => t + l.points, 0)));
  const grade = violations.length ? (score >= 55 ? 'D' : 'E') : score >= 85 ? 'A' : score >= 72 ? 'B' : score >= 60 ? 'C' : score >= 45 ? 'D' : 'E';
  return { filled, allowed, lines, score, grade, violations };
}
