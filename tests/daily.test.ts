import { describe, expect, it } from 'vitest';
import { compareLine, dailyContract, dailySeed, dayLabel, dayOf, decodeDaily, encodeDaily, type DailyResult } from '../src/sim/daily';

describe('Daily Contract (plan part 6.5; RW-18)', () => {
  it('gives everyone the same contract on the same UTC day, and another one the next day', () => {
    expect(dayOf(new Date('2026-12-04T23:59:00Z'))).toBe('2026-12-04');
    expect(dayOf(new Date('2026-12-05T00:01:00Z'))).toBe('2026-12-05');
    const a = dailyContract('2026-12-04');
    expect(dailyContract('2026-12-04')).toEqual(a);
    expect(a.id).toBe('daily-2026-12-04');
    expect(a.title.startsWith('Daily Contract, 4 Dec 2026: ')).toBe(true);
    const seeds = new Set(Array.from({ length: 30 }, (_, i) => dailySeed(`2026-12-${String(i + 1).padStart(2, '0')}`)));
    expect(seeds.size).toBe(30);
    for (const s of seeds) expect(s >= 1 && s <= 1_000_000).toBe(true);
    // Over a month, both contract templates come up.
    const titles = new Set(Array.from({ length: 30 }, (_, i) => dailyContract(`2026-11-${String(i + 1).padStart(2, '0')}`).orders[0]?.cls.slice(0, 4)));
    expect(titles).toEqual(new Set(['deer', 'boar']));
    expect(dayLabel('2027-01-09')).toBe('9 Jan 2027');
  });

  it('writes a short code with the assist tier, and reads it back', () => {
    const r: DailyResult = { day: '2026-12-04', grade: 'A', score: 87, filled: 1, allowed: 1, tier: 'standard', tries: 1 };
    const code = encodeDaily(r);
    expect(code).toMatch(/^RWD-20261204-A87-1of1-STD-T1-[0-9A-Z]{4}$/);
    expect(decodeDaily(code)).toEqual(r);
    // Pasted from a chat: lower case, spaces.
    expect(decodeDaily(` ${code.toLowerCase()} `)).toEqual(r);
    const p = encodeDaily({ ...r, tier: 'purist', grade: 'E', score: 12, filled: 0, allowed: 2, tries: 14 });
    expect(decodeDaily(p)).toMatchObject({ tier: 'purist', tries: 9 });
  });

  it('refuses a mistyped or edited code', () => {
    const code = encodeDaily({ day: '2026-12-04', grade: 'C', score: 64, filled: 1, allowed: 2, tier: 'guided', tries: 3 });
    expect(decodeDaily(code.replace('T3', 'T1'))).toBeNull();
    expect(decodeDaily(code.replace('C64', 'A94'))).toBeNull();
    expect(decodeDaily(code.replace('GUI', 'PUR'))).toBeNull();
    expect(decodeDaily(code.slice(0, -1))).toBeNull();
    expect(decodeDaily('hello')).toBeNull();
  });

  it('marks a result played with a steadier aim (comfort settings), and still reads older codes', () => {
    const r: DailyResult = { day: '2026-12-04', grade: 'B', score: 81, filled: 1, allowed: 1, tier: 'standard', tries: 2, comfort: true };
    const code = encodeDaily(r);
    expect(code).toMatch(/-STDC-T2-/);
    expect(decodeDaily(code)).toEqual(r);
    expect(decodeDaily(code.replace('STDC', 'STD'))).toBeNull();
    const plain = { ...r };
    delete plain.comfort;
    expect(decodeDaily(encodeDaily(plain))).toEqual(plain);
    expect(compareLine(r, null)).toContain('steadier aim');
    expect(compareLine(r, { ...plain, score: 90 })).toContain('comfort settings');
  });

  it('compares a friend\'s result with yours, naming the tiers', () => {
    const friend: DailyResult = { day: '2026-12-04', grade: 'B', score: 76, filled: 1, allowed: 1, tier: 'purist', tries: 2 };
    expect(compareLine(friend, null)).toContain('best of 2 tries');
    expect(compareLine(friend, { ...friend, grade: 'A', score: 88, tier: 'purist' })).toContain('You are 12 ahead');
    expect(compareLine(friend, { ...friend, score: 70, tier: 'guided' })).toMatch(/They are 6 ahead \(different tiers/);
    expect(compareLine(friend, null)).toContain('Play that day');
  });
});
