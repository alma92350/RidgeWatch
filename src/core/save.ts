import { normalizeBook, type DataBook } from '../sim/databook';
import { normalizeConditions, type Conditions } from '../sim/weather';
import { newJournal, normalizeJournal, type Journal } from '../sim/observe';
import type { Ammo } from '../content/gear';
import type { Reliability } from '../sim/aispotter';
import { normalizeSeason, type SeasonState } from '../sim/season';
import { newBench, normalizeBench, type BenchState } from '../sim/bench';
import { defaultStore, readKey, writeKey, type KeyValueStore } from './storage';

/**
 * Everything the player earns lives in one versioned save.
 * Bump SAVE_VERSION whenever the shape changes, and add a migration below:
 * an old save must always load in a new build (tested in tests/save.test.ts).
 */
export const SAVE_VERSION = 21;
export const SAVE_KEY = 'ridgewatch.save';
export const BACKUP_KEY = 'ridgewatch.save.backup';
const EXPORT_TAG = 'ridgewatch-save';

/** Assist tiers change information, never outcomes (PRD, RW-44). */
export type AssistTier = 'guided' | 'standard' | 'purist';
export type Quality = 'low' | 'high' | 'ultra';

export interface SaveData {
  version: number;
  createdAt: string;
  updatedAt: string;
  profile: { name: string };
  settings: { assist: AssistTier; quality: Quality; reducedMotion: boolean; sound: boolean; rifle: 'heron' | 'cairn'; optic: 'lark' | 'thrush'; keys: Record<string, string>; gyro: boolean; scopeToggle: boolean; district: string; conditions: Conditions; ammo: Ammo; spotter: Reliability; captions: boolean; lang: 'en' | 'fr'; volume: number; comfort: ComfortSettings; instructor: boolean };
  stats: { sessions: number; lastExportAt: string | null };
  /** The player's own observed corrections, per rifle (v2). */
  dataBook: DataBook;
  /** Academy lessons completed (lesson ids, v4). */
  academy: string[];
  /** Contracts finished, newest first, at most 30 (v5). */
  contracts: ContractRecord[];
  /** Season mode in Pine Ridge: the district, the plan, the season so far and its history (v6). */
  season: SeasonState | null;
  /** The Quiet Bench: persistent Exposure and case files (v9). */
  bench: BenchState;
  /** Observation mode's field journal (v14). */
  journal: Journal;
  /** Daily Contracts played, newest day first, at most 14: the best result of each day and its code (v16). */
  daily: DailyRecord[];
}

export interface DailyRecord {
  day: string;
  grade: 'A' | 'B' | 'C' | 'D' | 'E';
  score: number;
  code: string;
  attempts: number;
}
export const MAX_DAILY = 14;

export interface ContractRecord {
  id: string;
  title: string;
  at: string;
  grade: 'A' | 'B' | 'C' | 'D' | 'E';
  score: number;
  filled: number;
  allowed: number;
  violations: string[];
}
export const MAX_CONTRACTS = 30;

export function newSave(now: Date = new Date()): SaveData {
  const iso = now.toISOString();
  return {
    version: SAVE_VERSION,
    createdAt: iso,
    updatedAt: iso,
    profile: { name: 'Marksman' },
    settings: { assist: 'standard', quality: 'high', reducedMotion: false, sound: true, rifle: 'heron', optic: 'lark', keys: {}, gyro: false, scopeToggle: true, district: 'pine-ridge', conditions: 'dawn', ammo: 'standard', spotter: 'off', captions: true, lang: 'en', volume: 80, comfort: { ...STANDARD_COMFORT }, instructor: true },
    stats: { sessions: 0, lastExportAt: null },
    dataBook: {},
    academy: [],
    contracts: [],
    season: null,
    bench: newBench(),
    journal: newJournal(),
    daily: [],
  };
}

type AnyRecord = Record<string, unknown>;

/**
 * Comfort and accessibility (plan part 7.4; PRD accessibility and VR comfort). `sway` and `hold` change the
 * aim (0.5–1 and 3–6 s); `vignette` darkens the edge of a headset's view; `contrast` outlines the reticle;
 * `touch` is the phone layout (RW-15): right- or left-handed, both thumbs or one. `vrMove` is how a headset
 * player moves: teleport (the default) or walking with the left stick.
 * The steady view (sway moves the reticle, not the world) is the older `reducedMotion` setting.
 */
export interface ComfortSettings {
  sway: number;
  hold: number;
  vignette: boolean;
  contrast: boolean;
  touch: TouchLayout;
  vrMove: 'teleport' | 'smooth';
}

export type TouchLayout = 'right' | 'left' | 'one-right' | 'one-left';
export const STANDARD_COMFORT: ComfortSettings = { sway: 1, hold: 3, vignette: false, contrast: false, touch: 'right', vrMove: 'teleport' };

function normalizeComfort(v: unknown): ComfortSettings {
  const c = (v && typeof v === 'object' ? v : {}) as AnyRecord;
  const num = (x: unknown, d: number, lo: number, hi: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d);
  return {
    sway: Math.round(num(c.sway, 1, 0.5, 1) * 20) / 20,
    hold: Math.round(num(c.hold, 3, 3, 6) * 2) / 2,
    vignette: typeof c.vignette === 'boolean' ? c.vignette : false,
    contrast: typeof c.contrast === 'boolean' ? c.contrast : false,
    touch: (['right', 'left', 'one-right', 'one-left'] as const).find((t) => t === c.touch) ?? 'right',
    vrMove: c.vrMove === 'smooth' ? 'smooth' : 'teleport',
  };
}

/** migrations[n] upgrades a save from version n to n + 1. */
const migrations: Record<number, (d: AnyRecord) => void> = {
  // v1 -> v2 (0.9.0): chosen rifle and optic, and the data book.
  1: (d) => {
    const s = (d.settings && typeof d.settings === 'object' ? d.settings : {}) as AnyRecord;
    if (s.rifle !== 'heron' && s.rifle !== 'cairn') s.rifle = 'heron';
    if (s.optic !== 'lark' && s.optic !== 'thrush') s.optic = 'lark';
    d.settings = s;
    if (!d.dataBook || typeof d.dataBook !== 'object') d.dataBook = {};
  },
  // v2 -> v3 (0.10.0): remapped PC keys and gyro aim.
  2: (d) => {
    const s = (d.settings && typeof d.settings === 'object' ? d.settings : {}) as AnyRecord;
    if (!s.keys || typeof s.keys !== 'object') s.keys = {};
    if (typeof s.gyro !== 'boolean') s.gyro = false;
    d.settings = s;
  },
  // v3 -> v4 (0.11.0): Academy lessons completed.
  3: (d) => {
    if (!Array.isArray(d.academy)) d.academy = [];
  },
  // v4 -> v5 (0.15.0): contracts finished.
  4: (d) => {
    if (!Array.isArray(d.contracts)) d.contracts = [];
  },
  // v5 -> v6 (0.18.0): season mode.
  5: (d) => {
    if (!('season' in d)) d.season = null;
  },
  // v6 -> v7 (0.19.0): the season gains census methods, funds and the toolbox's state; history records gain
  // the census bands. Missing fields take their defaults in normalizeSeason (no methods, 100 funds, no tools).
  6: (d) => {
    const s = d.season;
    if (s && typeof s === 'object') {
      const r = s as AnyRecord;
      if (!Array.isArray(r.methods)) r.methods = [];
      if (typeof r.funds !== 'number') r.funds = 100;
    }
  },
  // v7 -> v8 (0.20.0): relocated animals this season (`moved`) and collars' missing-animal counts in the history.
  7: (d) => {
    const s = d.season;
    if (s && typeof s === 'object') {
      const r = s as AnyRecord;
      if (!r.moved || typeof r.moved !== 'object') r.moved = { deer: { f: [0, 0, 0, 0], m: [0, 0, 0, 0] }, boar: { f: [0, 0, 0, 0], m: [0, 0, 0, 0] } };
    }
  },
  // v8 -> v9 (0.21.0): the Quiet Bench (Exposure, case files).
  8: (d) => {
    if (!d.bench || typeof d.bench !== 'object') d.bench = { exposure: 0, cases: {} };
  },
  // v9 -> v10 (0.24.0): the scope key toggles by default (players without a mouse); holding stays an option.
  9: (d) => {
    const s = (d.settings && typeof d.settings === 'object' ? d.settings : {}) as AnyRecord;
    if (typeof s.scopeToggle !== 'boolean') s.scopeToggle = true;
    d.settings = s;
  },
  // v10 -> v11 (0.30.0): the valley chosen for the practice hunt and the field course.
  10: (d) => {
    const s = (d.settings && typeof d.settings === 'object' ? d.settings : {}) as AnyRecord;
    if (typeof s.district !== 'string') s.district = 'pine-ridge';
    d.settings = s;
  },
  // v11 -> v12 (0.31.0): the season's predator conflict (tools, attacks, permit) and wolves taken.
  11: (d) => {
    const s = d.season;
    if (s && typeof s === 'object') {
      const r = s as AnyRecord;
      if (!r.predators || typeof r.predators !== 'object') r.predators = { tools: { guard: false, fence: false, attractants: false }, attacks: [], permit: false, permitUsed: false };
      if (typeof r.wolvesTaken !== 'number') r.wolvesTaken = 0;
      if (typeof r.permitWolves !== 'number') r.permitWolves = 0;
    }
  },
  // v12 -> v13 (0.32.0): the weather and light chosen for a hunt, and the season's disease record.
  12: (d) => {
    const s = (d.settings && typeof d.settings === 'object' ? d.settings : {}) as AnyRecord;
    if (typeof s.conditions !== 'string') s.conditions = 'dawn';
    d.settings = s;
    const season = d.season;
    if (season && typeof season === 'object') {
      const r = season as AnyRecord;
      if (!r.disease || typeof r.disease !== 'object') r.disease = { outbreak: false, spread: 0, alert: false, order: 'none', reported: 0, sampled: 0, positives: 0, alertSeasons: 0, notes: [] };
    }
  },
  // v13 -> v14 (0.34.0): ammunition, the observation journal, and the season's raptors.
  13: (d) => {
    const s = (d.settings && typeof d.settings === 'object' ? d.settings : {}) as AnyRecord;
    if (typeof s.ammo !== 'string') s.ammo = 'standard';
    d.settings = s;
    if (!d.journal || typeof d.journal !== 'object') d.journal = { photos: 0, classes: [], best: 0 };
    const season = d.season;
    if (season && typeof season === 'object') {
      const r = season as AnyRecord;
      if (typeof r.raptors !== 'number') r.raptors = 0.8;
      if (typeof r.leadShots !== 'number') r.leadShots = 0;
    }
  },
  // v14 -> v15 (0.37.0): the AI spotter for solo hunts, off until the player picks one.
  14: (d) => {
    const s = (d.settings && typeof d.settings === 'object' ? d.settings : {}) as AnyRecord;
    if (typeof s.spotter !== 'string') s.spotter = 'off';
    d.settings = s;
  },
  // v15 -> v16 (0.39.0): the Daily Contract's results.
  15: (d) => {
    if (!Array.isArray(d.daily)) d.daily = [];
  },
  // v16 -> v17 (0.40.0): captions for sounds, on by default; the language stays English for an existing player.
  16: (d) => {
    const s = (d.settings && typeof d.settings === 'object' ? d.settings : {}) as AnyRecord;
    if (typeof s.captions !== 'boolean') s.captions = true;
    if (typeof s.lang !== 'string') s.lang = 'en';
    d.settings = s;
  },
  // v17 -> v18 (0.43.0): a volume (0-100); sound off becomes volume 0.
  17: (d) => {
    const s = (d.settings && typeof d.settings === 'object' ? d.settings : {}) as AnyRecord;
    if (typeof s.volume !== 'number') s.volume = s.sound === false ? 0 : 80;
    d.settings = s;
  },
  // v18 -> v19 (0.44.0): comfort and accessibility settings, all at the standard values.
  18: (d) => {
    const s = (d.settings && typeof d.settings === 'object' ? d.settings : {}) as AnyRecord;
    if (!s.comfort || typeof s.comfort !== 'object') s.comfort = { ...STANDARD_COMFORT };
    d.settings = s;
  },
  // v19 -> v20 (0.46.0): the field instructor, on for everyone (it can be turned off in the hunt panel).
  19: (d) => {
    const s = (d.settings && typeof d.settings === 'object' ? d.settings : {}) as AnyRecord;
    if (typeof s.instructor !== 'boolean') s.instructor = true;
    d.settings = s;
  },
  // v20 -> v21 (0.49.0): how a headset player moves; everyone starts on teleport.
  20: (d) => {
    const s = (d.settings && typeof d.settings === 'object' ? d.settings : {}) as AnyRecord;
    if (s.comfort && typeof s.comfort === 'object' && (s.comfort as AnyRecord).vrMove === undefined) (s.comfort as AnyRecord).vrMove = 'teleport';
    d.settings = s;
  },
};

export type LoadResult = { ok: true; save: SaveData } | { ok: false; reason: 'empty' | 'corrupt' | 'future' | 'not-a-save' };

/** Keeps a value only if it has the right type (or is one of the allowed values); otherwise the default. */
const pickBool = (v: unknown, dflt: boolean): boolean => (typeof v === 'boolean' ? v : dflt);
const pickNum = (v: unknown, dflt: number, lo = -Infinity, hi = Infinity): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : dflt);
const pickStr = (v: unknown, dflt: string): string => (typeof v === 'string' && v.length > 0 && v.length <= 40 ? v : dflt);
const pickOne = <T extends string>(v: unknown, allowed: readonly T[], dflt: T): T => (allowed.includes(v as T) ? (v as T) : dflt);
/** Only short key codes for known-looking action names survive (the controls module checks the rest). */
const cleanKeys = (v: unknown): Record<string, string> => {
  const out: Record<string, string> = {};
  if (v && typeof v === 'object' && !Array.isArray(v)) for (const [k, c] of Object.entries(v as AnyRecord)) if (/^[a-zA-Z]{1,20}$/.test(k) && typeof c === 'string' && /^[A-Za-z0-9]{2,20}$/.test(c)) out[k] = c;
  return out;
};
const GRADES = ['A', 'B', 'C', 'D', 'E'] as const;
const cleanContracts = (v: unknown): ContractRecord[] =>
  (Array.isArray(v) ? v : [])
    .map(rec)
    .filter((c) => typeof c.id === 'string' && typeof c.title === 'string')
    .slice(0, MAX_CONTRACTS)
    .map((c) => ({
      id: String(c.id).slice(0, 40),
      title: String(c.title).slice(0, 80),
      at: typeof c.at === 'string' ? c.at : '',
      grade: pickOne(c.grade, GRADES, 'E'),
      score: Math.round(pickNum(c.score, 0, 0, 100)),
      filled: Math.floor(pickNum(c.filled, 0, 0, 10)),
      allowed: Math.floor(pickNum(c.allowed, 0, 0, 10)),
      violations: Array.isArray(c.violations) ? c.violations.filter((x): x is string => typeof x === 'string').slice(0, 10).map((x) => x.slice(0, 40)) : [],
    }));
const cleanDaily = (v: unknown): DailyRecord[] =>
  (Array.isArray(v) ? v : [])
    .map(rec)
    .filter((r) => typeof r.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.day) && typeof r.code === 'string')
    .slice(0, MAX_DAILY)
    .map((r) => ({
      day: String(r.day),
      grade: pickOne(r.grade, GRADES, 'E'),
      score: Math.round(pickNum(r.score, 0, 0, 100)),
      code: String(r.code).slice(0, 40),
      attempts: Math.floor(pickNum(r.attempts, 1, 1, 999)),
    }));
function rec(v: unknown): AnyRecord {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as AnyRecord) : {};
}

/**
 * Builds a clean save from whatever was loaded: missing fields get defaults, and fields of the wrong type
 * or with unknown values (a hand-edited or corrupted import) are replaced, so the game never runs on junk.
 */
function normalize(d: AnyRecord): SaveData {
  const base = newSave();
  const p = rec(d.profile);
  const s = rec(d.settings);
  const st = rec(d.stats);
  return {
    version: SAVE_VERSION,
    createdAt: typeof d.createdAt === 'string' ? d.createdAt : base.createdAt,
    updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : base.updatedAt,
    profile: { name: pickStr(p.name, base.profile.name) },
    settings: {
      assist: pickOne(s.assist, ['guided', 'standard', 'purist'] as const, base.settings.assist),
      quality: pickOne(s.quality, ['low', 'high', 'ultra'] as const, base.settings.quality),
      reducedMotion: pickBool(s.reducedMotion, base.settings.reducedMotion),
      sound: pickBool(s.sound, base.settings.sound) && pickNum(s.volume, 80, 0, 100) > 0,
      rifle: pickOne(s.rifle, ['heron', 'cairn'] as const, base.settings.rifle),
      optic: pickOne(s.optic, ['lark', 'thrush'] as const, base.settings.optic),
      keys: cleanKeys(s.keys),
      gyro: pickBool(s.gyro, base.settings.gyro),
      scopeToggle: pickBool(s.scopeToggle, base.settings.scopeToggle),
      district: pickOne(s.district, ['pine-ridge', 'marsh-flats', 'canyon-rim', 'winter-valley'] as const, 'pine-ridge'),
      conditions: normalizeConditions(s.conditions),
      ammo: pickOne(s.ammo, ['standard', 'lead-free'] as const, 'standard'),
      spotter: pickOne(s.spotter, ['off', 'steady', 'fair', 'shaky'] as const, 'off'),
      captions: pickBool(s.captions, true),
      lang: pickOne(s.lang, ['en', 'fr'] as const, 'en'),
      volume: Math.round(pickNum(s.volume, pickBool(s.sound, true) ? 80 : 0, 0, 100)),
      comfort: normalizeComfort(s.comfort),
      instructor: pickBool(s.instructor, true),
    },
    stats: {
      sessions: Math.floor(pickNum(st.sessions, 0, 0)),
      lastExportAt: typeof st.lastExportAt === 'string' ? st.lastExportAt : null,
    },
    dataBook: normalizeBook(d.dataBook),
    academy: Array.isArray(d.academy) ? [...new Set(d.academy.filter((a): a is string => typeof a === 'string' && /^[a-z]{1,20}$/.test(a)))] : [],
    contracts: cleanContracts(d.contracts),
    season: normalizeSeason(d.season),
    bench: normalizeBench(d.bench),
    journal: normalizeJournal(d.journal),
    daily: cleanDaily(d.daily),
  };
}

export function serialize(s: SaveData): string {
  return JSON.stringify(s);
}

export function deserialize(text: string | null): LoadResult {
  if (!text) return { ok: false, reason: 'empty' };
  let d: unknown;
  try {
    d = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'corrupt' };
  }
  if (!d || typeof d !== 'object' || Array.isArray(d)) return { ok: false, reason: 'corrupt' };
  const r = d as AnyRecord;
  let v = typeof r.version === 'number' ? r.version : 0;
  if (v > SAVE_VERSION) return { ok: false, reason: 'future' };
  while (v < SAVE_VERSION) {
    const m = migrations[v];
    if (m) m(r);
    v += 1;
    r.version = v;
  }
  return { ok: true, save: normalize(r) };
}

/** The exported file wraps the save with a tag so a random JSON file is not mistaken for one. */
export function exportText(s: SaveData, now: Date = new Date()): string {
  return JSON.stringify({ tag: EXPORT_TAG, exportedAt: now.toISOString(), save: s }, null, 2);
}

export function importText(text: string): LoadResult {
  let d: unknown;
  try {
    d = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'corrupt' };
  }
  const r = d as AnyRecord | null;
  if (!r || r.tag !== EXPORT_TAG || typeof r.save !== 'object') return { ok: false, reason: 'not-a-save' };
  return deserialize(JSON.stringify(r.save));
}

/**
 * Never destroys a save it could not read:
 * - a save from a newer build ("future") is left untouched and writes are refused until the player
 *   updates, or explicitly replaces it (import);
 * - a corrupt save is copied to BACKUP_KEY before a fresh one takes its place.
 */
export class SaveStore {
  /** Why the stored save could not be used, or null when it loaded fine (or there was none). */
  problem: 'future' | 'corrupt' | null = null;

  constructor(private readonly store: KeyValueStore | null = defaultStore()) {}

  load(): SaveData {
    const raw = readKey(this.store, SAVE_KEY);
    const r = deserialize(raw);
    if (r.ok) {
      this.problem = null;
      return r.save;
    }
    if (r.reason === 'future') this.problem = 'future';
    else if (r.reason === 'corrupt') {
      this.problem = 'corrupt';
      if (raw) writeKey(this.store, BACKUP_KEY, raw);
    } else this.problem = null;
    return newSave();
  }

  /** Returns false when nothing was written (storage failed, or a newer save is protected). */
  write(s: SaveData, now: Date = new Date()): boolean {
    if (this.problem === 'future') return false;
    s.updatedAt = now.toISOString();
    return writeKey(this.store, SAVE_KEY, serialize(s));
  }

  /** Deliberate replacement (the player imported a save): lifts the protection and writes. */
  replace(s: SaveData, now: Date = new Date()): boolean {
    this.problem = null;
    return this.write(s, now);
  }
}

const DAY_MS = 86_400_000;

/** Remind players to export every two weeks of play, since browsers may clear site data. */
export function shouldRemindExport(s: SaveData, now: Date = new Date()): boolean {
  if (s.stats.sessions < 3) return false;
  const last = s.stats.lastExportAt ? Date.parse(s.stats.lastExportAt) : Date.parse(s.createdAt);
  return now.getTime() - last > 14 * DAY_MS;
}
