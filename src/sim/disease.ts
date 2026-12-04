/**
 * A fictional notifiable disease (plan part 5.6; PRD "Disease", RW-34). Crowded boar in poor habitat raise the
 * risk; an outbreak starts unseen and shows first as dead boar found in the field and through falling
 * condition. Reporting a carcass, or a positive sample from a culled boar, raises an alert, which forces
 * special orders: every boar culled is sampled, and with more positives a movement ban stops game leaving the
 * district (income falls). Under the orders the outbreak burns out; unreported, it spreads and kills boar.
 * The disease is invented; it stands for no real illness. Pure and seeded.
 */
import { boarK, type District, type Herd } from './ecology';
import { Rng, streamSeed } from './rng';

export type Order = 'none' | 'sampling' | 'ban';

export interface DiseaseState {
  /** An outbreak is under way (hidden until found). */
  outbreak: boolean;
  /** How far it has spread, 0–1. */
  spread: number;
  /** An alert is open (raised by a report or a positive sample). */
  alert: boolean;
  order: Order;
  /** This season so far: carcasses reported, boar sampled. */
  reported: number;
  sampled: number;
  /** Positive samples, all time (for the board). */
  positives: number;
  /** Seasons the alert has been open. */
  alertSeasons: number;
  /** What happened at the last season's end, for the report. */
  notes: string[];
}

export const newDisease = (): DiseaseState => ({ outbreak: false, spread: 0, alert: false, order: 'none', reported: 0, sampled: 0, positives: 0, alertSeasons: 0, notes: [] });

const sumH = (h: { f: number[]; m: number[] }): number => [...h.f, ...h.m].reduce((a, b) => a + b, 0);

/** The chance an outbreak starts this season: boar crowding above their carrying capacity and worn habitat. */
export function diseaseRisk(d: District): number {
  const crowd = sumH(d.boar) / Math.max(1, boarK(d));
  return Math.max(0, Math.min(0.6, (crowd - 0.75) * 0.6 + (0.8 - d.habitat) * 0.3));
}

/** Dead boar lying in the field on an outing: none without an outbreak, more as it spreads. */
export const carcassesFor = (s: DiseaseState): number => (s.outbreak ? 1 + Math.round(s.spread * 3) : 0);

export interface DiseaseSeason {
  state: DiseaseState;
  /** Boar dead of the disease this season. */
  deaths: number;
  /** Samples that came back positive this season. */
  positives: number;
  /** Events for the season report. */
  notes: string[];
}

/** The season's end: samples come back, the alert and orders are decided, the outbreak spreads or fades. */
export function diseaseSeason(s: DiseaseState, d: District, seed: number): DiseaseSeason {
  const r = new Rng(streamSeed(seed + d.t * 7919, 'disease'));
  const notes: string[] = [];
  let { outbreak, spread, alert, order, alertSeasons } = s;
  let positives = 0;
  for (let i = 0; i < s.sampled; i++) if (outbreak && r.next() < 0.25 + spread * 0.6) positives++;
  if (s.sampled > 0) notes.push(`${s.sampled} boar sample${s.sampled === 1 ? '' : 's'} tested: ${positives} positive.`);
  if (!alert && (s.reported > 0 || positives > 0)) {
    alert = outbreak || positives > 0;
    if (alert) notes.push('The Conservancy vet confirms the disease: an alert is open, and every boar culled must be sampled.');
    else notes.push('The reported carcass tested negative: no alert.');
  }
  if (alert) {
    alertSeasons++;
    order = s.positives + positives >= 3 || spread > 0.45 ? 'ban' : 'sampling';
  }
  let deaths = 0;
  if (outbreak) {
    const boar = sumH(d.boar);
    deaths = Math.round(boar * spread * 0.18);
    // Under the orders the outbreak fades; unreported it spreads.
    spread = alert ? spread - (order === 'ban' ? 0.3 : 0.2) : Math.min(1, spread + 0.2 + r.next() * 0.1);
    if (spread <= 0) {
      outbreak = false;
      spread = 0;
      notes.push('No new cases: the outbreak has burnt out.');
    }
  } else if (r.next() < diseaseRisk(d)) {
    outbreak = true;
    spread = 0.15;
  }
  // The alert lifts after a clear season under the orders.
  if (alert && !outbreak && alertSeasons >= 2) {
    alert = false;
    order = 'none';
    alertSeasons = 0;
    notes.push('The alert is lifted and the special orders end.');
  }
  return { state: { outbreak, spread, alert, order, reported: 0, sampled: 0, positives: s.positives + positives, alertSeasons, notes }, deaths, positives, notes };
}

/** Removes the season's disease deaths from the boar, spread over the classes in proportion. */
export function applyDeaths(d: District, deaths: number): District {
  const total = sumH(d.boar);
  if (deaths <= 0 || total <= 0) return d;
  const k = Math.max(0, 1 - deaths / total);
  const cut = (a: Herd['f']): Herd['f'] => [Math.floor(a[0] * k), Math.floor(a[1] * k), Math.floor(a[2] * k), Math.floor(a[3] * k)];
  return { ...d, boar: { f: cut(d.boar.f), m: cut(d.boar.m) } };
}

export function normalizeDisease(v: unknown): DiseaseState {
  const r = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  const n = (x: unknown, lo: number, hi: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : lo);
  const order = r.order === 'sampling' || r.order === 'ban' ? r.order : 'none';
  return { outbreak: r.outbreak === true, spread: n(r.spread, 0, 1), alert: r.alert === true, order, reported: Math.round(n(r.reported, 0, 99)), sampled: Math.round(n(r.sampled, 0, 99)), positives: Math.round(n(r.positives, 0, 999)), alertSeasons: Math.round(n(r.alertSeasons, 0, 99)), notes: (Array.isArray(r.notes) ? r.notes : []).filter((x): x is string => typeof x === 'string').slice(0, 6) };
}
