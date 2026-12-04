/**
 * Seeded random numbers (mulberry32). The simulation never uses Math.random, so a shot, a contract or a
 * season replays exactly from its seed: in tests, in headless ecology runs and on the co-op host.
 * The whole generator state is one integer, so it can be saved and restored with a snapshot.
 *
 * Each subsystem draws from its own stream (`Rng.stream(seed, 'wind')`), derived from the session seed and
 * a fixed label. Adding draws to one subsystem never shifts another's sequence, so old replays and
 * balance results stay valid (docs/DEVELOPMENT-PLAN.md, section 2.3).
 */
export type StreamLabel = 'wind' | 'animals' | 'ecology' | 'census' | 'cases' | 'ballistics' | 'terrain' | 'body' | 'placement' | 'weather' | 'disease';

/** A 32-bit seed for one subsystem: FNV-1a of the label, mixed with the session seed. */
export function streamSeed(seed: number, label: StreamLabel): number {
  let h = 0x811c9dc5 ^ (seed >>> 0);
  for (let i = 0; i < label.length; i++) {
    h ^= label.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return h >>> 0;
}

export class Rng {
  state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  /** The generator for one subsystem of a session. */
  static stream(seed: number, label: StreamLabel): Rng {
    return new Rng(streamSeed(seed, label));
  }

  /** Uniform in [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Uniform in [lo, hi). */
  range(lo: number, hi: number): number {
    return lo + (hi - lo) * this.next();
  }
}
