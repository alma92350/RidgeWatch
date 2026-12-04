/**
 * The Daily Contract (plan part 6.5; PRD "Daily Contract", RW-18, RW-44). A seed from the calendar day (UTC)
 * gives every player the same valley, herd and order that day, with no server. The result is a short code
 * to paste in a chat: the day, the conduct grade and score, the order filled, the assist tier and how many
 * tries it took (the best try is kept, and the count shows it), and whether comfort settings steadied the aim
 * (a C after the tier: they change outcomes, unlike the assists). Its last
 * four characters are a check against typos, not a seal: there is no server to keep anyone honest, and the
 * game says so. Pure.
 */
/** The assist tiers (as in the save): recorded in every code. */
export type AssistTier = 'guided' | 'standard' | 'purist';
import { makeContract, type Contract } from './contract';

/** The UTC calendar day of a moment: "2026-12-04". */
export const dayOf = (now: Date): string => now.toISOString().slice(0, 10);

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** FNV-1a, 32 bits: a stable hash of a short string. */
function fnv(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** The day's seed (the same for everyone, inside the range contracts use). */
export const dailySeed = (day: string): number => 1 + (fnv(`ridgewatch-daily-${day}`) % 1_000_000);

/** "4 Dec 2026" */
export function dayLabel(day: string): string {
  const m = DAY_RE.exec(day);
  if (!m) return day;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${Number(m[3])} ${months[Number(m[2]) - 1] ?? ''} ${m[1]}`;
}

/** The Daily Contract for a day: one of the contract templates, seeded by the date. */
export function dailyContract(day: string): Contract {
  const c = makeContract(dailySeed(day), 0);
  return { ...c, id: `daily-${day}`, title: `Daily Contract, ${dayLabel(day)}: ${c.title.replace(/^Pine Ridge: /, '')}` };
}

export interface DailyResult {
  day: string;
  grade: 'A' | 'B' | 'C' | 'D' | 'E';
  score: number;
  filled: number;
  allowed: number;
  tier: AssistTier;
  /** Tries that day (the code keeps the best; 9 means nine or more). */
  tries: number;
  /** Comfort settings made the aim steadier (plan part 7.4). Absent when not. */
  comfort?: true;
}

const TIER_CODE: Record<AssistTier, string> = { guided: 'GUI', standard: 'STD', purist: 'PUR' };
const CODE_TIER: Record<string, AssistTier> = { GUI: 'guided', STD: 'standard', PUR: 'purist' };
export const TIER_LABEL: Record<AssistTier, string> = { guided: 'Guided', standard: 'Standard', purist: 'Purist' };
/** Crockford base 32: no I, L, O or U, so a code read aloud or retyped is not misread. */
const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

function check(body: string): string {
  let h = fnv(`rw-check-${body}`);
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += B32[h & 31];
    h >>>= 5;
  }
  return out;
}

/** "RWD-20261204-A87-1of1-STD-T1-7K2Q"; with comfort settings, "…-STDC-T1-…". */
export function encodeDaily(r: DailyResult): string {
  const tries = Math.max(1, Math.min(9, Math.floor(r.tries)));
  const body = `RWD-${r.day.replace(/-/g, '')}-${r.grade}${Math.round(r.score)}-${r.filled}of${r.allowed}-${TIER_CODE[r.tier]}${r.comfort ? 'C' : ''}-T${tries}`;
  return `${body}-${check(body)}`;
}

const CODE_RE = /^RWD-(\d{8})-([A-E])(\d{1,3})-(\d)OF(\d)-(GUI|STD|PUR)(C?)-T([1-9])-([0-9A-Z]{4})$/;

/** Reads a pasted code (case and stray spaces forgiven); null when it is not one or a character is wrong. */
export function decodeDaily(text: string): DailyResult | null {
  const t = text.trim().toUpperCase().replace(/\s+/g, '');
  const m = CODE_RE.exec(t);
  if (!m) return null;
  const [, d, grade, score, filled, allowed, tier, comfort, tries, sum] = m as unknown as [string, string, DailyResult['grade'], string, string, string, string, string, string, string];
  const body = t.slice(0, t.length - 5).replace(/OF/, 'of');
  if (check(body) !== sum) return null;
  const s = Number(score);
  if (s > 100) return null;
  return { day: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, grade, score: s, filled: Number(filled), allowed: Number(allowed), tier: CODE_TIER[tier] as AssistTier, tries: Number(tries), ...(comfort ? { comfort: true as const } : {}) };
}

/** One line comparing a friend's result with yours (same day only). */
export function compareLine(friend: DailyResult, mine: DailyResult | null): string {
  const tries = (n: number) => (n === 1 ? 'first try' : n >= 9 ? '9 or more tries' : `best of ${n} tries`);
  const them = `${friend.grade} ${friend.score}/100, order ${friend.filled} of ${friend.allowed}, ${TIER_LABEL[friend.tier]} tier${friend.comfort ? ' with a steadier aim (comfort settings)' : ''}, ${tries(friend.tries)}`;
  if (!mine || mine.day !== friend.day) return `${dayLabel(friend.day)}: ${them}.${mine ? '' : ' Play that day\'s contract to compare.'}`;
  const diff = mine.score - friend.score;
  const verdict = diff > 0 ? `you are ${diff} ahead` : diff < 0 ? `they are ${-diff} ahead` : 'level';
  const tierNote =
    !!mine.comfort !== !!friend.comfort
      ? ' (one of you had a steadier aim from the comfort settings)'
      : mine.tier !== friend.tier
        ? ` (different tiers: the assists change information, not outcomes)`
        : '';
  return `${dayLabel(friend.day)}: ${them}. You: ${mine.grade} ${mine.score}/100, ${tries(mine.tries)}. ${verdict[0]?.toUpperCase()}${verdict.slice(1)}${tierNote}.`;
}
