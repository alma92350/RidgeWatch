/**
 * Captions for sounds (plan part 6.6; RW-23): what the player would hear, written at the top of the view
 * (an alarm call and where it came from, a round striking). Spotter and AI spotter calls already show as
 * subtitles in their own strip. Each caption stays a few seconds; at most two at a time.
 */
export class Captions {
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();

  constructor(private readonly el: HTMLElement | null, private readonly enabled: boolean) {}

  /** Shows `text` after `delay` seconds (a sound that travels: the strike of a far round). */
  say(text: string, delay = 0): void {
    if (!this.enabled || !this.el) return;
    const el = this.el;
    const show = () => {
      const line = document.createElement('div');
      line.textContent = text;
      el.prepend(line);
      while (el.children.length > 2) el.lastElementChild?.remove();
      el.hidden = false;
      const t = setTimeout(() => {
        this.timers.delete(t);
        line.remove();
        el.hidden = el.children.length === 0;
      }, 3500);
      this.timers.add(t);
    };
    if (delay <= 0) return show();
    const t = setTimeout(() => {
      this.timers.delete(t);
      show();
    }, delay * 1000);
    this.timers.add(t);
  }

  dispose(): void {
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
    if (this.el) {
      this.el.replaceChildren();
      this.el.hidden = true;
    }
  }
}

/** "far off", "nearby": a distance as heard. */
export const heardAt = (m: number): string => (m < 120 ? 'close' : m < 400 ? 'nearby' : 'far off');
