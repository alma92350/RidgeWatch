import { FrameGovernor } from '../src/render/governor';

/** Feeds `seconds` of frames, where frame time may depend on the current scale (a fill-bound GPU). */
const run = (g: FrameGovernor, seconds: number, frameMs: (scale: number) => number): void => {
  let t = 0;
  while (t < seconds) {
    const ms = frameMs(g.scale);
    g.sample(ms);
    t += ms / 1000;
  }
};

describe('frame governor', () => {
  it('leaves a fast game alone at full resolution', () => {
    const g = new FrameGovernor();
    run(g, 20, () => 10);
    expect(g.scale).toBe(1);
  });

  it('lowers the resolution when the GPU is too slow, until frames fit the budget', () => {
    const g = new FrameGovernor();
    // Fill-bound: frame time scales with the pixel count (scale squared). 26 ms at full resolution.
    run(g, 30, (s) => 26 * s * s);
    expect(g.scale).toBeLessThan(1);
    expect(g.scale).toBeGreaterThanOrEqual(0.6);
    expect(26 * g.scale * g.scale).toBeLessThan(1000 / 60 * 1.25);
    expect(g.frozen).toBe(false);
  });

  it('does not blur the picture on a phone capped at 30 fps', () => {
    const g = new FrameGovernor();
    run(g, 30, () => 33.3); // Low Power Mode: same frame time whatever the resolution
    expect(g.scale).toBe(1); // tried a drop, saw no gain, undid it
    expect(g.frozen).toBe(true);
  });

  it('raises the resolution again when there is headroom', () => {
    const g = new FrameGovernor();
    run(g, 10, (s) => 26 * s * s); // drops
    const low = g.scale;
    run(g, 60, () => 8); // the phone cooled down / scene got simpler
    expect(g.scale).toBeGreaterThan(low);
  });

  it('ignores pauses and tab switches', () => {
    const g = new FrameGovernor();
    for (let i = 0; i < 20; i++) g.sample(5000);
    run(g, 10, () => 10);
    expect(g.scale).toBe(1);
  });
});
