/**
 * The data book (PRD "The data book", RW-29; plan part 1.5): a diegetic notebook of the player's own
 * observed corrections, per rifle: what elevation and wind hold actually hit at each range (rounded to the
 * nearest 50 m), in what wind, and how often; plus cold-bore misses. Pure; saved with the progress.
 */
export interface BookRow {
  /** Elevation that hit (dial + hold), mrad. */
  elev: number;
  /** Wind correction that hit (dial + hold, + right), mrad. */
  wind: number;
  /** Crosswind felt at the firing point then (m/s, + toward the right). */
  windSpeed: number;
  hits: number;
  at: string;
}

export interface RifleBook {
  zero: number;
  rows: Record<string, BookRow>;
  coldBore: Array<{ x: number; y: number }>;
}

export type DataBook = Record<string, RifleBook>;

export const bucket = (rangeM: number): number => Math.round(rangeM / 50) * 50;
const r2 = (v: number) => Math.round(v * 100) / 100;

function rifleBook(book: DataBook, rifle: string): RifleBook {
  return book[rifle] ?? { zero: 100, rows: {}, coldBore: [] };
}

/** Records a hit: the newest correction replaces the old one; hits are counted. Returns a new book. */
export function recordHit(book: DataBook, rifle: string, rangeM: number, elev: number, wind: number, windSpeed: number, now: Date): DataBook {
  const rb = rifleBook(book, rifle);
  const key = String(bucket(rangeM));
  const prev = rb.rows[key];
  return { ...book, [rifle]: { ...rb, rows: { ...rb.rows, [key]: { elev: r2(elev), wind: r2(wind), windSpeed: r2(windSpeed), hits: (prev?.hits ?? 0) + 1, at: now.toISOString() } } } };
}

/** Records where a cold-bore shot went against its point of aim (mrad). Keeps the last 5. */
export function recordColdBore(book: DataBook, rifle: string, miss: { x: number; y: number }): DataBook {
  const rb = rifleBook(book, rifle);
  return { ...book, [rifle]: { ...rb, coldBore: [...rb.coldBore, { x: r2(miss.x), y: r2(miss.y) }].slice(-5) } };
}

/** The average cold-bore offset recorded so far, or null. */
export function coldBoreAverage(book: DataBook, rifle: string): { x: number; y: number } | null {
  const list = book[rifle]?.coldBore ?? [];
  if (!list.length) return null;
  return { x: r2(list.reduce((a, b) => a + b.x, 0) / list.length), y: r2(list.reduce((a, b) => a + b.y, 0) / list.length) };
}

/** Rows sorted by range. */
export function rows(book: DataBook, rifle: string): Array<{ range: number } & BookRow> {
  const rb = book[rifle];
  if (!rb) return [];
  return Object.entries(rb.rows)
    .map(([k, v]) => ({ range: Number(k), ...v }))
    .sort((a, b) => a.range - b.range);
}

/** Cleans a loaded data book: drops anything malformed (saves and imports are untrusted). */
export function normalizeBook(v: unknown): DataBook {
  const out: DataBook = {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  for (const [rifle, raw] of Object.entries(v as Record<string, unknown>)) {
    if (!/^[a-z]{1,20}$/.test(rifle) || !raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const rowsIn = r.rows && typeof r.rows === 'object' ? (r.rows as Record<string, unknown>) : {};
    const rowsOut: Record<string, BookRow> = {};
    for (const [k, row] of Object.entries(rowsIn)) {
      const n = Number(k);
      const x = row as Record<string, unknown>;
      if (!Number.isFinite(n) || n <= 0 || n > 2000 || !x || typeof x !== 'object') continue;
      const num = (f: unknown) => (typeof f === 'number' && Number.isFinite(f) ? f : null);
      const elev = num(x.elev);
      const wind = num(x.wind);
      if (elev === null || wind === null) continue;
      rowsOut[String(bucket(n))] = { elev, wind, windSpeed: num(x.windSpeed) ?? 0, hits: Math.max(0, Math.floor(num(x.hits) ?? 0)), at: typeof x.at === 'string' ? x.at.slice(0, 40) : '' };
    }
    const cb = Array.isArray(r.coldBore) ? r.coldBore.filter((c): c is { x: number; y: number } => !!c && typeof c.x === 'number' && typeof c.y === 'number').slice(-5) : [];
    out[rifle] = { zero: typeof r.zero === 'number' ? r.zero : 100, rows: rowsOut, coldBore: cb };
  }
  return out;
}
