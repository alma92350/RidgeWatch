import { BACKUP_KEY, deserialize, exportText, importText, newSave, SAVE_KEY, SAVE_VERSION, SaveStore, serialize, shouldRemindExport } from '../src/core/save';
import type { KeyValueStore } from '../src/core/storage';

class MemoryStore implements KeyValueStore {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
}

describe('saves', () => {
  it('starts at the current version with the standard assist tier', () => {
    const s = newSave();
    expect(SAVE_VERSION).toBe(21);
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.settings.assist).toBe('standard');
  });

  it('round-trips through serialize / deserialize', () => {
    const s = newSave(new Date('2027-01-01T00:00:00Z'));
    s.profile.name = 'Alder';
    s.stats.sessions = 7;
    const r = deserialize(serialize(s));
    expect(r.ok && r.save).toEqual(s);
  });

  it('rejects empty, corrupt and future saves', () => {
    expect(deserialize(null)).toEqual({ ok: false, reason: 'empty' });
    expect(deserialize('{nope')).toEqual({ ok: false, reason: 'corrupt' });
    expect(deserialize('[1,2]')).toEqual({ ok: false, reason: 'corrupt' });
    expect(deserialize(JSON.stringify({ version: SAVE_VERSION + 1 }))).toEqual({ ok: false, reason: 'future' });
  });

  it('upgrades an unversioned save and fills missing fields', () => {
    const r = deserialize(JSON.stringify({ profile: { name: 'Heron' } }));
    if (!r.ok) throw new Error('should load');
    expect(r.save.version).toBe(SAVE_VERSION);
    expect(r.save.profile.name).toBe('Heron');
    expect(r.save.settings.assist).toBe('standard');
  });

  it('replaces junk values from a hand-edited import with defaults', () => {
    const junk = { version: 1, profile: { name: 42 }, settings: { assist: 'easy', quality: 'ultra-max', reducedMotion: 'yes', sound: 0 }, stats: { sessions: 'many', lastExportAt: 5 } };
    const r = deserialize(JSON.stringify(junk));
    if (!r.ok) throw new Error('should load');
    expect(r.save.profile.name).toBe('Marksman');
    expect(r.save.settings).toEqual({ assist: 'standard', quality: 'high', reducedMotion: false, sound: true, rifle: 'heron', optic: 'lark', keys: {}, gyro: false, scopeToggle: true, district: 'pine-ridge', conditions: 'dawn', ammo: 'standard', spotter: 'off', captions: true, lang: 'en', volume: 80, comfort: { sway: 1, hold: 3, vignette: false, contrast: false, touch: 'right', vrMove: 'teleport' }, instructor: true });
    expect(r.save.stats).toEqual({ sessions: 0, lastExportAt: null });
  });

  it('accepts every assist tier and quality, and clamps counters', () => {
    const r = deserialize(JSON.stringify({ version: 1, settings: { assist: 'purist', quality: 'low' }, stats: { sessions: -5 } }));
    if (!r.ok) throw new Error('should load');
    expect(r.save.settings.assist).toBe('purist');
    expect(r.save.settings.quality).toBe('low');
    expect(r.save.stats.sessions).toBe(0);
  });

  it('exports and imports a tagged file, and refuses other JSON', () => {
    const s = newSave();
    s.settings.assist = 'guided';
    const r = importText(exportText(s));
    expect(r.ok && r.save.settings.assist).toBe('guided');
    expect(importText(JSON.stringify({ hello: 1 }))).toEqual({ ok: false, reason: 'not-a-save' });
    expect(importText('not json')).toEqual({ ok: false, reason: 'corrupt' });
  });

  it('migrates a v1 save to v2: keeps everything, adds rifle, optic and an empty data book', () => {
    const v1 = { version: 1, createdAt: '2026-11-29T00:00:00.000Z', profile: { name: 'Alder' }, settings: { assist: 'purist', quality: 'low', reducedMotion: true, sound: false }, stats: { sessions: 4, lastExportAt: null } };
    const r = deserialize(JSON.stringify(v1));
    if (!r.ok) throw new Error('should load');
    expect(r.save.version).toBe(SAVE_VERSION);
    expect(r.save.profile.name).toBe('Alder');
    expect(r.save.academy).toEqual([]);
    expect(r.save.settings).toEqual({ assist: 'purist', quality: 'low', reducedMotion: true, sound: false, rifle: 'heron', optic: 'lark', keys: {}, gyro: false, scopeToggle: true, district: 'pine-ridge', conditions: 'dawn', ammo: 'standard', spotter: 'off', captions: true, lang: 'en', volume: 0, comfort: { sway: 1, hold: 3, vignette: false, contrast: false, touch: 'right', vrMove: 'teleport' }, instructor: true });
    expect(r.save.stats.sessions).toBe(4);
    expect(r.save.dataBook).toEqual({});
  });

  it('migrates a v2 save to v3: keeps rifle, optic and book, adds keys and gyro; cleans bad keys', () => {
    const v2 = { version: 2, settings: { assist: 'guided', rifle: 'cairn', optic: 'thrush' }, dataBook: {} };
    const r = deserialize(JSON.stringify(v2));
    if (!r.ok) throw new Error('should load');
    expect(r.save.settings).toMatchObject({ assist: 'guided', rifle: 'cairn', optic: 'thrush', keys: {}, gyro: false, scopeToggle: true, district: 'pine-ridge', conditions: 'dawn', ammo: 'standard', spotter: 'off', captions: true, lang: 'en' });
    const junk = deserialize(JSON.stringify({ version: 3, settings: { keys: { stance: 'KeyV', 'x y': 'KeyA', breath: '<b>' } }, academy: ['zero', 'zero', 42, 'BAD ID'] }));
    expect(junk.ok && junk.save.academy).toEqual(['zero']);
    expect(junk.ok && junk.save.settings.keys).toEqual({ stance: 'KeyV' });
  });

  it('migrates a v4 save to v5: keeps the academy, adds an empty contract record; cleans bad records', () => {
    const v4 = { version: 4, academy: ['zero', 'trigger'], settings: { assist: 'purist' } };
    const r = deserialize(JSON.stringify(v4));
    if (!r.ok) throw new Error('should load');
    expect(r.save.version).toBe(SAVE_VERSION);
    expect(r.save.academy).toEqual(['zero', 'trigger']);
    expect(r.save.contracts).toEqual([]);
    const good = { id: 'c1-0', title: 'Pine Ridge: thin the deer', at: '2026-11-30T06:00:00.000Z', grade: 'B', score: 78, filled: 1, allowed: 1, violations: [] };
    const junk = deserialize(JSON.stringify({ version: 5, contracts: [good, { id: 3 }, { ...good, grade: 'S', score: 900, violations: ['x', 7] }] }));
    expect(junk.ok && junk.save.contracts).toEqual([good, { ...good, grade: 'E', score: 100, violations: ['x'] }]);
  });

  it('migrates a v5 save to v6: keeps the contracts, adds no season; a saved season round-trips', async () => {
    const { newSeasonState } = await import('../src/sim/season');
    const v5 = { version: 5, contracts: [{ id: 'c1-0', title: 'T', at: '', grade: 'A', score: 90, filled: 1, allowed: 1, violations: [] }] };
    const r = deserialize(JSON.stringify(v5));
    if (!r.ok) throw new Error('should load');
    expect(r.save.version).toBe(SAVE_VERSION);
    expect(r.save.contracts.length).toBe(1);
    expect(r.save.season).toBeNull();
    const s = newSave();
    s.season = newSeasonState(3);
    const back = deserialize(serialize(s));
    expect(back.ok && back.save.season).toEqual(s.season);
  });

  it('migrates a v6 season to v7: keeps the district, plan and takes; adds methods, funds, tools and census bands', async () => {
    const { newSeasonState } = await import('../src/sim/season');
    const s = newSeasonState(4);
    // A v6 season had none of the v7 fields.
    const v6season: Record<string, unknown> = JSON.parse(JSON.stringify(s));
    for (const k of ['methods', 'census', 'funds', 'tools']) delete v6season[k];
    v6season.history = (v6season.history as Array<Record<string, unknown>>).map(({ deerEst, boarEst, impactPlot, funds, ...rest }) => (void [deerEst, boarEst, impactPlot, funds], rest));
    const r = deserialize(JSON.stringify({ version: 6, season: v6season }));
    if (!r.ok || !r.save.season) throw new Error('should load');
    expect(r.save.version).toBe(SAVE_VERSION);
    expect(r.save.season.district).toEqual(s.district);
    expect(r.save.season.plan).toEqual(s.plan);
    expect(r.save.season.methods).toEqual([]);
    expect(r.save.season.funds).toBe(100);
    expect(r.save.season.tools.collared).toEqual({ deer: 0, boar: 0 });
    expect(r.save.season.census.deer.hi).toBeGreaterThan(0);
  });

  it('migrates a v7 season to v8: adds relocations and missing counts, keeps the rest', async () => {
    const { newSeasonState } = await import('../src/sim/season');
    const s = newSeasonState(5);
    const v7: Record<string, unknown> = JSON.parse(JSON.stringify(s));
    delete v7.moved;
    v7.history = (v7.history as Array<Record<string, unknown>>).map(({ missing, ...rest }) => (void missing, rest));
    const r = deserialize(JSON.stringify({ version: 7, season: v7 }));
    if (!r.ok || !r.save.season) throw new Error('should load');
    expect(r.save.version).toBe(SAVE_VERSION);
    expect(r.save.season.moved).toEqual({ deer: { f: [0, 0, 0, 0], m: [0, 0, 0, 0] }, boar: { f: [0, 0, 0, 0], m: [0, 0, 0, 0] } });
    expect(r.save.season.history[0]?.missing).toBe(0);
    expect(r.save.season.district).toEqual(s.district);
  });

  it('migrates a v8 save to v9: adds the Quiet Bench with no Exposure; cleans bad case files', () => {
    const r = deserialize(JSON.stringify({ version: 8, academy: ['zero'] }));
    if (!r.ok) throw new Error('should load');
    expect(r.save.version).toBe(SAVE_VERSION);
    expect(r.save.bench).toEqual({ exposure: 0, cases: {} });
    expect(r.save.academy).toEqual(['zero']);
    const junk = deserialize(JSON.stringify({ version: 9, bench: { exposure: 250, cases: { 'snare-1': { status: 'closed', score: 81, attempts: 2 }, 'BAD ID!': {}, x: { status: 'weird', score: 'a' } } } }));
    expect(junk.ok && junk.save.bench).toEqual({ exposure: 100, cases: { 'snare-1': { status: 'closed', score: 81, attempts: 2 }, x: { status: 'open', score: 0, attempts: 0 } } });
  });

  it('migrates a v9 save to v10: the scope key toggles by default; a saved choice is kept', () => {
    const r = deserialize(JSON.stringify({ version: 9, settings: { assist: 'purist' } }));
    expect(r.ok && r.save.version).toBe(SAVE_VERSION);
    expect(r.ok && r.save.settings.scopeToggle).toBe(true);
    expect(r.ok && r.save.settings.assist).toBe('purist');
    const hold = deserialize(JSON.stringify({ version: 10, settings: { scopeToggle: false } }));
    expect(hold.ok && hold.save.settings.scopeToggle).toBe(false);
  });

  it('migrates a v10 save to v11: the valley is Pine Ridge; a saved valley is kept, an unknown one is not', () => {
    const r = deserialize(JSON.stringify({ version: 10, settings: { scopeToggle: false } }));
    expect(r.ok && r.save.version).toBe(SAVE_VERSION);
    expect(r.ok && r.save.settings.district).toBe('pine-ridge');
    expect(r.ok && r.save.settings.scopeToggle).toBe(false);
    const w = deserialize(JSON.stringify({ version: 11, settings: { district: 'winter-valley' } }));
    expect(w.ok && w.save.settings.district).toBe('winter-valley');
    const bad = deserialize(JSON.stringify({ version: 11, settings: { district: 'atlantis' } }));
    expect(bad.ok && bad.save.settings.district).toBe('pine-ridge');
  });

  it('migrates a v11 season to v12: predator conflict starts empty, the district is kept', async () => {
    const { newSeasonState } = await import('../src/sim/season');
    const s = newSeasonState(6);
    const v11: Record<string, unknown> = JSON.parse(JSON.stringify(s));
    delete v11.predators;
    delete v11.wolvesTaken;
    delete v11.permitWolves;
    const r = deserialize(JSON.stringify({ version: 11, season: v11 }));
    if (!r.ok || !r.save.season) throw new Error('should load');
    expect(r.save.version).toBe(SAVE_VERSION);
    expect(r.save.season.predators).toEqual({ tools: { guard: false, fence: false, attractants: false }, attacks: [], permit: false, permitUsed: false });
    expect(r.save.season.wolvesTaken).toBe(0);
    expect(r.save.season.district).toEqual(s.district);
  });

  it('migrates a v12 save to v13: clear dawn by default, no disease on record', async () => {
    const { newSeasonState } = await import('../src/sim/season');
    const s: Record<string, unknown> = JSON.parse(JSON.stringify(newSeasonState(9)));
    delete s.disease;
    const r = deserialize(JSON.stringify({ version: 12, settings: { district: 'marsh-flats' }, season: s }));
    if (!r.ok || !r.save.season) throw new Error('should load');
    expect(r.save.version).toBe(SAVE_VERSION);
    expect(r.save.settings.conditions).toBe('dawn');
    expect(r.save.settings.district).toBe('marsh-flats');
    expect(r.save.season.disease.outbreak).toBe(false);
    expect(r.save.season.disease.order).toBe('none');
  });

  it('migrates a v13 save to v14: standard ammunition, an empty journal, raptors in the season', async () => {
    const { newSeasonState } = await import('../src/sim/season');
    const s: Record<string, unknown> = JSON.parse(JSON.stringify(newSeasonState(4)));
    delete s.raptors;
    delete s.leadShots;
    const r = deserialize(JSON.stringify({ version: 13, settings: { conditions: 'rain' }, season: s }));
    if (!r.ok || !r.save.season) throw new Error('should load');
    expect(r.save.version).toBe(SAVE_VERSION);
    expect(r.save.settings.ammo).toBe('standard');
    expect(r.save.settings.conditions).toBe('rain');
    expect(r.save.journal).toEqual({ photos: 0, classes: [], best: 0 });
    expect(r.save.season.raptors).toBe(0.8);
    expect(r.save.season.leadShots).toBe(0);
  });

  it('migrates a v14 save to v15: the AI spotter starts off; a chosen one is kept', () => {
    const r = deserialize(JSON.stringify({ version: 14, settings: { ammo: 'lead-free' } }));
    if (!r.ok) throw new Error('should load');
    expect(r.save.version).toBe(SAVE_VERSION);
    expect(r.save.settings.spotter).toBe('off');
    expect(r.save.settings.ammo).toBe('lead-free');
    const kept = deserialize(JSON.stringify({ version: 15, settings: { spotter: 'shaky' } }));
    expect(kept.ok && kept.save.settings.spotter).toBe('shaky');
    const bad = deserialize(JSON.stringify({ version: 15, settings: { spotter: 'psychic' } }));
    expect(bad.ok && bad.save.settings.spotter).toBe('off');
  });

  it('migrates a v20 save to v21: VR players start on teleport; a saved walking choice is kept', () => {
    const r = deserialize(JSON.stringify({ version: 20, settings: { comfort: { sway: 0.5, hold: 6, vignette: true, contrast: false, touch: 'left' } } }));
    expect(r.ok && r.save.settings.comfort).toEqual({ sway: 0.5, hold: 6, vignette: true, contrast: false, touch: 'left', vrMove: 'teleport' });
    const walk = deserialize(JSON.stringify({ version: 21, settings: { comfort: { vrMove: 'smooth' } } }));
    expect(walk.ok && walk.save.settings.comfort.vrMove).toBe('smooth');
    const junk = deserialize(JSON.stringify({ version: 21, settings: { comfort: { vrMove: 'fly' } } }));
    expect(junk.ok && junk.save.settings.comfort.vrMove).toBe('teleport');
  });

  it('migrates a v19 save to v20: the field instructor on; a saved choice is kept, junk becomes on', () => {
    const r = deserialize(JSON.stringify({ version: 19, settings: { volume: 40 } }));
    expect(r.ok && r.save.settings.instructor).toBe(true);
    expect(r.ok && r.save.settings.volume).toBe(40);
    const off = deserialize(JSON.stringify({ version: 20, settings: { instructor: false } }));
    expect(off.ok && off.save.settings.instructor).toBe(false);
    const junk = deserialize(JSON.stringify({ version: 20, settings: { instructor: 'no' } }));
    expect(junk.ok && junk.save.settings.instructor).toBe(true);
  });

  it('migrates a v18 save to v19: standard comfort; saved comfort is kept, clamped and rounded', () => {
    const r = deserialize(JSON.stringify({ version: 18, settings: { volume: 40 } }));
    expect(r.ok && r.save.settings.comfort).toEqual({ sway: 1, hold: 3, vignette: false, contrast: false, touch: 'right', vrMove: 'teleport' });
    expect(r.ok && r.save.settings.volume).toBe(40);
    const kept = deserialize(JSON.stringify({ version: 19, settings: { comfort: { sway: 0.5, hold: 6, vignette: true, contrast: true, touch: 'one-left' } } }));
    expect(kept.ok && kept.save.settings.comfort).toEqual({ sway: 0.5, hold: 6, vignette: true, contrast: true, touch: 'one-left', vrMove: 'teleport' });
    const odd = deserialize(JSON.stringify({ version: 19, settings: { comfort: { sway: 0.1, hold: 40, vignette: 'yes', contrast: 1, touch: 'feet' } } }));
    expect(odd.ok && odd.save.settings.comfort).toEqual({ sway: 0.5, hold: 6, vignette: false, contrast: false, touch: 'right', vrMove: 'teleport' });
    const junk = deserialize(JSON.stringify({ version: 19, settings: { comfort: 'easy' } }));
    expect(junk.ok && junk.save.settings.comfort).toEqual({ sway: 1, hold: 3, vignette: false, contrast: false, touch: 'right', vrMove: 'teleport' });
  });

  it('migrates a v17 save to v18: volume 80, or 0 where sound was off; a saved volume is kept and clamped', () => {
    const on = deserialize(JSON.stringify({ version: 17, settings: { captions: false } }));
    expect(on.ok && on.save.settings.volume).toBe(80);
    expect(on.ok && on.save.settings.sound).toBe(true);
    expect(on.ok && on.save.settings.captions).toBe(false);
    const off = deserialize(JSON.stringify({ version: 17, settings: { sound: false } }));
    expect(off.ok && off.save.settings.volume).toBe(0);
    expect(off.ok && off.save.settings.sound).toBe(false);
    const kept = deserialize(JSON.stringify({ version: 18, settings: { volume: 35 } }));
    expect(kept.ok && kept.save.settings.volume).toBe(35);
    const silent = deserialize(JSON.stringify({ version: 18, settings: { volume: 0, sound: true } }));
    expect(silent.ok && silent.save.settings.sound).toBe(false);
    const loud = deserialize(JSON.stringify({ version: 18, settings: { volume: 400 } }));
    expect(loud.ok && loud.save.settings.volume).toBe(100);
  });

  it('migrates a v16 save to v17: captions on, English kept; saved choices are kept, unknown languages are not', () => {
    const r = deserialize(JSON.stringify({ version: 16, settings: { spotter: 'fair' } }));
    expect(r.ok && r.save.settings.captions).toBe(true);
    expect(r.ok && r.save.settings.lang).toBe('en');
    const off = deserialize(JSON.stringify({ version: 17, settings: { captions: false, lang: 'fr' } }));
    expect(off.ok && off.save.settings.captions).toBe(false);
    expect(off.ok && off.save.settings.lang).toBe('fr');
    const bad = deserialize(JSON.stringify({ version: 17, settings: { lang: 'klingon' } }));
    expect(bad.ok && bad.save.settings.lang).toBe('en');
  });

  it('migrates a v15 save to v16: no Daily Contracts yet; bad rows are dropped', () => {
    const r = deserialize(JSON.stringify({ version: 15, settings: { spotter: 'fair' } }));
    expect(r.ok && r.save.daily).toEqual([]);
    expect(r.ok && r.save.settings.spotter).toBe('fair');
    const kept = deserialize(JSON.stringify({ version: 16, daily: [{ day: '2026-12-04', grade: 'B', score: 77, code: 'RWD-20261204-B77-1of1-STD-ABCD', attempts: 2 }, { day: 'yesterday', code: 'x' }, { day: '2026-12-03', grade: 'Z', score: 400, code: 'c' }] }));
    expect(kept.ok && kept.save.daily).toEqual([
      { day: '2026-12-04', grade: 'B', score: 77, code: 'RWD-20261204-B77-1of1-STD-ABCD', attempts: 2 },
      { day: '2026-12-03', grade: 'E', score: 100, code: 'c', attempts: 1 },
    ]);
  });

  it('keeps a valid data book and drops malformed rows', () => {
    const s = newSave();
    s.dataBook = { heron: { zero: 100, rows: { '400': { elev: 2.6, wind: 0.3, windSpeed: 1.2, hits: 3, at: 'x' } }, coldBore: [{ x: 0.1, y: -0.2 }] } };
    const r = deserialize(serialize(s));
    expect(r.ok && r.save.dataBook).toEqual(s.dataBook);
    const junk = deserialize(JSON.stringify({ ...s, dataBook: { heron: { rows: { abc: { elev: 1 }, '300': { elev: 'x' }, '200': { elev: 0.7, wind: 0 } } }, 'BAD KEY': {} } }));
    expect(junk.ok && Object.keys(junk.save.dataBook.heron?.rows ?? {})).toEqual(['200']);
    expect(junk.ok && junk.save.dataBook['BAD KEY']).toBeUndefined();
  });

  it('refuses a Sixth Sky export (different tag)', () => {
    expect(importText(JSON.stringify({ tag: 'sixthsky-save', save: {} }))).toEqual({ ok: false, reason: 'not-a-save' });
  });

  it('reminds to export after 3 sessions and 14 days without one', () => {
    const s = newSave(new Date('2027-01-01T00:00:00Z'));
    const later = new Date('2027-01-20T00:00:00Z');
    expect(shouldRemindExport(s, later)).toBe(false); // too few sessions
    s.stats.sessions = 3;
    expect(shouldRemindExport(s, later)).toBe(true);
    s.stats.lastExportAt = '2027-01-19T00:00:00Z';
    expect(shouldRemindExport(s, later)).toBe(false);
  });
});

describe('SaveStore', () => {
  it('loads a fresh save when nothing is stored, and persists writes', () => {
    const mem = new MemoryStore();
    const store = new SaveStore(mem);
    const s = store.load();
    s.stats.sessions = 2;
    expect(store.write(s)).toBe(true);
    expect(new SaveStore(mem).load().stats.sessions).toBe(2);
  });

  it('never overwrites a save from a newer build, until it is deliberately replaced', () => {
    const mem = new MemoryStore();
    const future = JSON.stringify({ version: SAVE_VERSION + 5, secret: 'keep me' });
    mem.setItem(SAVE_KEY, future);
    const store = new SaveStore(mem);
    const s = store.load();
    expect(store.problem).toBe('future');
    expect(store.write(s)).toBe(false);
    expect(mem.getItem(SAVE_KEY)).toBe(future);
    expect(store.replace(s)).toBe(true);
    expect(store.problem).toBeNull();
  });

  it('backs up a corrupt save before starting a fresh one', () => {
    const mem = new MemoryStore();
    mem.setItem(SAVE_KEY, '{broken');
    const store = new SaveStore(mem);
    store.load();
    expect(store.problem).toBe('corrupt');
    expect(mem.getItem(BACKUP_KEY)).toBe('{broken');
  });

  it('survives missing storage (private mode)', () => {
    const store = new SaveStore(null);
    expect(store.load().version).toBe(SAVE_VERSION);
    expect(store.write(newSave())).toBe(false);
  });
});
