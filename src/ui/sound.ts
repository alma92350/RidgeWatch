/**
 * Field sound (plan part 1.4), synthesised with Web Audio like IronVanguard's: no sound files. The shot breaks
 * the quiet, then rolls back as echoes off the valley; the impact is heard late at distance (the bullet's
 * flight plus the sound's trip back at 343 m/s): a ring on steel, a thud on the ground. Presentation only,
 * so Math.random is allowed here (never in the simulation).
 */
export class FieldSound {
  private ctx: AudioContext | null = null;
  private noise: AudioBuffer | null = null;

  constructor(private enabled: boolean) {}

  /** Call from a user gesture: browsers only start audio after one. */
  wake(): void {
    if (!this.enabled || this.ctx) return;
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch {
      this.ctx = null;
    }
  }

  private burst(at: number, dur: number, from: number, to: number, gain: number): void {
    const c = this.ctx;
    if (!c || !this.noise) return;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(from, at);
    f.frequency.exponentialRampToValueAtTime(Math.max(40, to), at + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(gain, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(f).connect(g).connect(c.destination);
    src.start(at, Math.random() * 0.5, dur + 0.05);
  }

  private tone(at: number, freq: number, dur: number, gain: number): void {
    const c = this.ctx;
    if (!c) return;
    const o = c.createOscillator();
    o.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(gain, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(c.destination);
    o.start(at);
    o.stop(at + dur + 0.05);
  }

  shot(): void {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    this.burst(t, 0.28, 5200, 500, 0.9); // the crack and blast
    this.tone(t, 58, 0.18, 0.6); // the thump through the stock
    // Echoes off the hillsides: later, softer and duller.
    [0.42, 0.95, 1.7].forEach((d, i) => this.burst(t + d, 0.5 + i * 0.25, 1100 - i * 250, 200, 0.22 / (i + 1)));
  }

  /** The impact, heard `delayS` seconds after the shot from `distance` metres away. */
  impact(kind: 'steel' | 'paper' | 'ground', delayS: number, distance: number): void {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + delayS;
    const g = Math.max(0.05, Math.min(0.5, 60 / Math.max(60, distance)));
    if (kind === 'steel') {
      this.tone(t, 1480, 0.7, g * 0.7);
      this.tone(t, 2310, 0.45, g * 0.35);
    } else if (kind === 'ground') this.burst(t, 0.16, 500, 120, g * 0.6);
    else this.burst(t, 0.04, 2500, 1500, g * 0.15);
  }

  // ---- Ambience by time of day (part 2.8): a wind bed, birdsong at dawn and dusk, crickets at night, ----
  // ---- a heartbeat when the pulse is up. Scoping in or holding the breath ducks it all.            ----
  private bed: { src: AudioBufferSourceNode; gain: GainNode; filter: BiquadFilterNode } | null = null;
  private beatT = 0;

  private chirp(at: number, f0: number, f1: number, dur: number, gain: number): void {
    const c = this.ctx;
    if (!c) return;
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(f0, at);
    o.frequency.exponentialRampToValueAtTime(f1, at + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + dur * 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(c.destination);
    o.start(at);
    o.stop(at + dur + 0.05);
  }

  /** Call every frame. `duck` 0 (open) … 1 (settled behind the scope, breath held). */
  ambience(dt: number, o: { hour: number; wind: number; duck: number; pulse: number }): void {
    const c = this.ctx;
    if (!c || !this.noise) return;
    const k = 1 - 0.7 * o.duck;
    if (!this.bed) {
      const src = c.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 380;
      const gain = c.createGain();
      gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(c.destination);
      src.start();
      this.bed = { src, gain, filter };
    }
    const t = c.currentTime;
    this.bed.gain.gain.setTargetAtTime(Math.min(0.12, 0.012 + o.wind * 0.012) * k, t, 0.4);
    this.bed.filter.frequency.setTargetAtTime(260 + o.wind * 60, t, 0.6);
    const h = o.hour;
    // Birds: busiest just after first light and before dusk; a few through the day; none at night.
    const birds = h > 5 && h < 21 ? (Math.exp(-(((h - 7) / 1.6) ** 2)) + 0.6 * Math.exp(-(((h - 19) / 1.4) ** 2)) + 0.12) * 0.7 : 0;
    if (Math.random() < dt * birds) {
      const f = 2400 + Math.random() * 2200;
      const n = 2 + Math.floor(Math.random() * 4);
      for (let i = 0; i < n; i++) this.chirp(t + i * 0.13, f, f * (0.75 + Math.random() * 0.5), 0.09, 0.025 * k);
    }
    const crickets = h < 5.5 || h > 20.5 ? 1 : 0;
    if (Math.random() < dt * crickets * 3) this.chirp(t, 4300, 4200, 0.05, 0.012 * k);
    // Heartbeat when the pulse is up (buck fever): lub-dub, felt more than heard.
    if (o.pulse > 95) {
      this.beatT -= dt;
      if (this.beatT <= 0) {
        this.beatT = 60 / o.pulse;
        const g = Math.min(0.35, (o.pulse - 95) / 80) * (0.5 + 0.5 * o.duck);
        this.tone(t, 52, 0.12, g);
        this.tone(t + 0.16, 46, 0.1, g * 0.7);
      }
    }
  }

  /** A group's alarm call: a deer's bark or a boar's woof, from `distance` metres. */
  alarm(species: 'deer' | 'boar', distance: number): void {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + distance / 343;
    const g = Math.max(0.03, Math.min(0.3, 50 / Math.max(50, distance)));
    if (species === 'deer') {
      this.burst(t, 0.18, 1400, 500, g);
      this.burst(t + 0.9, 0.16, 1300, 480, g * 0.8);
    } else {
      this.burst(t, 0.3, 420, 120, g * 1.2);
      this.tone(t, 110, 0.25, g * 0.5);
    }
  }

  dispose(): void {
    try {
      this.bed?.src.stop();
    } catch {
      /* already stopped */
    }
    this.bed = null;
    void this.ctx?.close();
    this.ctx = null;
  }
}

/** A short buzz at the shot: phone vibration, or the gamepad's rumble. */
export function haptic(ms: number, strength = 0.8): void {
  try {
    if (navigator.vibrate && matchMedia('(pointer: coarse)').matches) navigator.vibrate(ms);
    const pad = navigator.getGamepads?.()[0] as (Gamepad & { vibrationActuator?: { playEffect?: (t: string, p: object) => Promise<unknown> } }) | null | undefined;
    void pad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength * 0.6 });
  } catch {
    /* haptics are optional */
  }
}
