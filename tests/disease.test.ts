import { describe, expect, it } from 'vitest';
import { applyDeaths, carcassesFor, diseaseRisk, diseaseSeason, newDisease, normalizeDisease } from '../src/sim/disease';
import { health, newDistrict, total, type District } from '../src/sim/ecology';
import { endSeason, newSeasonState, reconcile } from '../src/sim/season';

const crowded = (seed: number): District => {
  const d = newDistrict(seed);
  return { ...d, habitat: 0.5, boar: { f: [40, 30, 30, 8], m: [40, 30, 20, 6] } };
};

describe('a fictional notifiable disease (part 5.6, RW-34)', () => {
  it('the risk rises with crowded boar in worn habitat, and is nil in a healthy valley', () => {
    expect(diseaseRisk(newDistrict(1))).toBeLessThan(0.1);
    expect(diseaseRisk(crowded(1))).toBeGreaterThan(0.3);
  });

  it('an outbreak starts unseen in a crowded valley; carcasses lie in the field only during one', () => {
    let started = 0;
    for (let seed = 0; seed < 50; seed++) if (diseaseSeason(newDisease(), crowded(seed), seed).state.outbreak) started++;
    expect(started).toBeGreaterThan(10);
    expect(carcassesFor(newDisease())).toBe(0);
    expect(carcassesFor({ ...newDisease(), outbreak: true, spread: 0.5 })).toBeGreaterThan(1);
  });

  it('unreported, it spreads and kills boar; reported, an alert and orders make it burn out', () => {
    const d = crowded(3);
    let hidden = { ...newDisease(), outbreak: true, spread: 0.15 };
    let deathsHidden = 0;
    for (let i = 0; i < 3; i++) {
      const r = diseaseSeason(hidden, d, 3 + i);
      deathsHidden += r.deaths;
      hidden = r.state;
    }
    expect(hidden.spread).toBeGreaterThan(0.5);
    expect(hidden.alert).toBe(false);
    expect(deathsHidden).toBeGreaterThan(5);

    let found = diseaseSeason({ ...newDisease(), outbreak: true, spread: 0.15, reported: 1 }, d, 3).state;
    expect(found.alert).toBe(true);
    expect(found.order).not.toBe('none');
    for (let i = 0; i < 4 && found.alert; i++) found = diseaseSeason(found, d, 10 + i).state;
    expect(found.outbreak).toBe(false);
    expect(found.alert).toBe(false);
  });

  it('positive samples come only from a real outbreak; a report without one raises no alert', () => {
    const d = crowded(4);
    const clean = diseaseSeason({ ...newDisease(), sampled: 6, reported: 1 }, { ...d, habitat: 1, boar: { f: [1, 1, 1, 1], m: [1, 1, 1, 1] } }, 4);
    expect(clean.positives).toBe(0);
    expect(clean.state.alert).toBe(false);
    const sick = diseaseSeason({ ...newDisease(), outbreak: true, spread: 0.6, sampled: 8 }, d, 4);
    expect(sick.positives).toBeGreaterThan(0);
    expect(sick.state.alert).toBe(true);
  });

  it('an open alert lowers the Health Index, and deaths come off the boar', () => {
    const d = newDistrict(5);
    expect(health({ ...d, diseaseAlert: true }).index).toBeLessThan(health(d).index);
    expect(health({ ...d, diseaseAlert: true }).cause).toMatch(/disease/);
    expect(total(applyDeaths(crowded(5), 40).boar)).toBeLessThan(total(crowded(5).boar));
  });

  it('the season books reports and samples, and its end runs the disease', () => {
    let s = newSeasonState(8);
    s = { ...s, district: crowded(8), disease: { ...newDisease(), outbreak: true, spread: 0.3 } };
    s = reconcile(s, { removed: [], breaks: 0, shots: 0, alarms: 0, reported: 1, sampled: 2 }).state;
    expect(s.disease.reported).toBe(1);
    expect(s.disease.sampled).toBe(2);
    const after = endSeason(s);
    expect(after.disease.alert).toBe(true);
    expect(after.district.diseaseAlert).toBe(true);
    expect(after.disease.reported).toBe(0);
    expect(after.disease.notes.length).toBeGreaterThan(0);
    expect(normalizeDisease(JSON.parse(JSON.stringify(after.disease)))).toEqual(after.disease);
    expect(normalizeDisease({ order: 'quarantine', spread: 9 })).toMatchObject({ order: 'none', spread: 1 });
  });
});
