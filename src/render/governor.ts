/**
 * Dynamic resolution (PRD: "automatic quality drop when the phone gets hot"). Watches frame times and
 * lowers the render scale when frames are too slow, raises it again when there is headroom.
 *
 * Guard against a trap: some phones cap the frame rate (iOS Low Power Mode runs at 30 fps). There,
 * frames stay slow whatever the resolution, so if a drop does not make frames at least 10% faster the
 * governor undoes it and stops adjusting, instead of blurring the picture for nothing.
 * Pure logic (no DOM), so it is unit-tested.
 */
export interface GovernorOptions {
  targetMs: number; // frame budget (16.7 ms for 60 fps)
  minScale: number;
  maxScale: number;
  windowS: number; // seconds of frames averaged per decision
}

export const DEFAULT_GOVERNOR: GovernorOptions = { targetMs: 1000 / 60, minScale: 0.6, maxScale: 1, windowS: 2 };

export class FrameGovernor {
  scale: number;
  frozen = false;
  private sum = 0;
  private count = 0;
  private elapsed = 0;
  private fastWindows = 0;
  private pendingCheck: { before: number; previous: number } | null = null;

  constructor(private readonly o: GovernorOptions = DEFAULT_GOVERNOR) {
    this.scale = o.maxScale;
  }

  /** Feed one frame time (ms). Returns the new scale when it changes, otherwise null. */
  sample(frameMs: number): number | null {
    if (this.frozen || !(frameMs > 0) || frameMs > 250) return null; // ignore pauses and tab switches
    this.sum += frameMs;
    this.count += 1;
    this.elapsed += frameMs / 1000;
    if (this.elapsed < this.o.windowS) return null;
    const avg = this.sum / this.count;
    this.sum = 0;
    this.count = 0;
    this.elapsed = 0;

    if (this.pendingCheck) {
      const { before, previous } = this.pendingCheck;
      this.pendingCheck = null;
      if (avg > before * 0.9) {
        // Lowering the resolution did not help: frames are capped or slow for another reason.
        this.frozen = true;
        return this.set(previous);
      }
    }
    if (avg > this.o.targetMs * 1.25 && this.scale > this.o.minScale) {
      this.fastWindows = 0;
      this.pendingCheck = { before: avg, previous: this.scale };
      return this.set(Math.max(this.o.minScale, this.scale - 0.15));
    }
    if (avg < this.o.targetMs * 0.85) {
      this.fastWindows += 1;
      if (this.fastWindows >= 3 && this.scale < this.o.maxScale) {
        this.fastWindows = 0;
        return this.set(Math.min(this.o.maxScale, this.scale + 0.1));
      }
    } else this.fastWindows = 0;
    return null;
  }

  private set(s: number): number | null {
    const rounded = Math.round(s * 100) / 100;
    if (rounded === this.scale) return null;
    this.scale = rounded;
    return rounded;
  }
}
