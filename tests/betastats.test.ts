import { describe, expect, it } from 'vitest';
import { aggregate, betaStats, feedbackUrl, STATS_TAG } from '../src/core/betastats';
import { newSave } from '../src/core/save';

describe('beta stats (plan part 7.1)', () => {
  it('summarizes play without the name, dates or codes', () => {
    const s = newSave(new Date('2026-12-04T10:00:00Z'));
    s.profile.name = 'Alex Example';
    s.contracts = [
      { id: 'c1', title: 'Pine Ridge: thin the deer', at: '2026-12-04T10:30:00Z', grade: 'A', score: 90, filled: 1, allowed: 1, violations: [] },
      { id: 'c2', title: 'Pine Ridge: boar', at: '2026-12-04T11:00:00Z', grade: 'D', score: 50, filled: 2, allowed: 2, violations: ['protected class', 'protected class'] },
    ];
    s.daily = [{ day: '2026-12-04', grade: 'B', score: 77, code: 'RWD-20261204-B77-1of1-STD-T2-ABCD', attempts: 2 }];
    const st = betaStats(s, '0.41.0', 'phone');
    expect(st.tag).toBe(STATS_TAG);
    expect(st.contracts).toMatchObject({ n: 2, grades: { A: 1, D: 1 }, meanScore: 70, filled: 3, violations: { 'protected class': 2 } });
    expect(st.daily).toEqual({ days: 1, meanScore: 77, meanTries: 2 });
    expect(st.season).toBeNull();
    const text = JSON.stringify(st);
    for (const secret of ['Alex', '2026-12-04', 'RWD-', 'T10:']) expect(text).not.toContain(secret);
  });

  it('links to the playtest form with the version and platform filled in', () => {
    const u = new URL(feedbackUrl('owner/Repo', '0.41.0', 'vr', 'quest3'));
    expect(u.origin + u.pathname).toBe('https://github.com/owner/Repo/issues/new');
    expect(Object.fromEntries(u.searchParams)).toEqual({ template: 'playtest.yml', title: 'Playtest: v0.41.0', version: '0.41.0', platform: 'vr', tier: 'quest3' });
  });

  it('aggregates many stats files for the balance pass (plan part 7.2)', () => {
    const a = newSave(new Date('2026-12-04T10:00:00Z'));
    a.contracts = [
      { id: 'c1', title: 't', at: '2026-12-04T10:30:00Z', grade: 'A', score: 90, filled: 1, allowed: 1, violations: [] },
      { id: 'c2', title: 't', at: '2026-12-04T11:00:00Z', grade: 'D', score: 50, filled: 2, allowed: 2, violations: ['skyline', 'skyline'] },
    ];
    a.daily = [{ day: '2026-12-04', grade: 'B', score: 80, code: 'x', attempts: 3 }];
    const b = newSave(new Date('2026-12-04T10:00:00Z'));
    b.settings.assist = 'purist';
    b.contracts = [{ id: 'c3', title: 't', at: '2026-12-04T10:30:00Z', grade: 'B', score: 75, filled: 1, allowed: 1, violations: ['skyline', 'protected class'] }];
    b.daily = [{ day: '2026-12-04', grade: 'C', score: 60, code: 'y', attempts: 1 }];
    const r = aggregate([betaStats(a, '0.42.0', 'pc'), betaStats(b, '0.42.0', 'phone')]);
    expect(r.files).toBe(2);
    expect(r.versions).toEqual({ '0.42.0': 2 });
    expect(r.platforms).toEqual({ pc: 1, phone: 1 });
    expect(r.tiers[a.settings.assist]).toEqual({ contracts: 2, meanScore: 70, grades: { A: 1, D: 1 } });
    expect(r.tiers.purist).toEqual({ contracts: 1, meanScore: 75, grades: { B: 1 } });
    expect(r.violations[0]).toEqual(['skyline', 3]);
    expect(r.dailyDays).toBe(2);
    expect(r.dailyMeanScore).toBe(70);
    expect(r.dailyMeanTries).toBe(2);
    expect(aggregate([]).files).toBe(0);
  });
});
