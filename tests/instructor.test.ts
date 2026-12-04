import { describe, expect, it } from 'vitest';
import { compassWord, instructorStep, newInstructor, type InstructorGroup, type InstructorInput, type InstructorState } from '../src/sim/instructor';

const keys = { stance: 'C', support: 'X', act: 'E', binos: 'B', scent: 'Q' };
const group = (o: Partial<InstructorGroup> = {}): InstructorGroup => ({ id: 0, species: 'deer', n: 4, x: 200, z: 0, d: 200, state: 'unaware', heads: 0, fleeing: false, risk: { sight: 0, scent: 0, sound: 0 }, ...o });
const input = (o: Partial<InstructorInput> = {}): InstructorInput => ({
  t: 0,
  player: { x: 0, z: 0, speed: 0, posture: 0.6, glint: false },
  wind: { x: 0, z: 3 },
  groups: [],
  sign: null,
  signRead: null,
  shot: false,
  range: 200,
  hour: 7,
  keys,
  numbers: true,
  ...o,
});
/** A state past the intro, with the gap clear. */
const started = (): InstructorState => {
  const s = newInstructor();
  instructorStep(s, input());
  s.last = -100;
  return s;
};
const topics = (s: InstructorState, i: InstructorInput) => instructorStep(s, i).map((c) => c.topic);

describe('field instructor', () => {
  it('introduces itself once, first', () => {
    const s = newInstructor();
    const c = instructorStep(s, input());
    expect(c.map((x) => x.topic)).toEqual(['intro']);
    expect(c[0]?.text).toContain('B for the binoculars');
    expect(topics(s, input({ t: 100 }))).not.toContain('intro');
  });

  it('warns about the wind, and sends the player round to the downwind side', () => {
    const s = started();
    // The group is east; the wind blows south (toward +z). Downwind of the group is south-east of the player.
    const c = instructorStep(s, input({ t: 10, groups: [group({ risk: { sight: 0, scent: 0.3, sound: 0 } })] }));
    expect(c[0]?.topic).toBe('scent');
    expect(c[0]?.text).toContain('south-east');
  });

  it('tells a running player they can be heard', () => {
    const s = started();
    const c = instructorStep(s, input({ t: 10, player: { x: 0, z: 0, speed: 4, posture: 0.6, glint: false }, groups: [group({ d: 120, risk: { sight: 0, scent: 0, sound: 0.5 } })] }));
    expect(c[0]?.topic).toBe('sound');
    expect(c[0]?.text).toContain('120 m');
  });

  it('tells a standing player their outline shows, with the stance key', () => {
    const s = started();
    const c = instructorStep(s, input({ t: 10, player: { x: 0, z: 0, speed: 0, posture: 1, glint: false }, groups: [group({ risk: { sight: 0.2, scent: 0, sound: 0 } })] }));
    expect(c[0]?.topic).toBe('sight');
    expect(c[0]?.text).toContain('C to kneel');
  });

  it('says freeze when a head comes up, and move when the heads go down', () => {
    const s = started();
    const moving = { x: 0, z: 0, speed: 1, posture: 0.6, glint: false };
    expect(topics(s, input({ t: 10, player: moving, groups: [group({ state: 'curious', heads: 1 })] }))).toEqual(['freeze']);
    // Still watching, player still: no repeat, and no "move".
    expect(topics(s, input({ t: 12, groups: [group({ state: 'curious', heads: 1 })] }))).toEqual([]);
    expect(topics(s, input({ t: 20, groups: [group()] }))).toEqual(['move']);
  });

  it('does not say "move" when the watching group ran off instead', () => {
    const s = started();
    instructorStep(s, input({ t: 10, player: { x: 0, z: 0, speed: 1, posture: 0.6, glint: false }, groups: [group({ state: 'curious', heads: 1 })] }));
    instructorStep(s, input({ t: 12, groups: [group({ fleeing: true, state: 'panic' })] }));
    expect(topics(s, input({ t: 60, groups: [] }))).not.toContain('move');
    expect(topics(s, input({ t: 70, groups: [group({ id: 2, d: 590 })] }))).not.toContain('move');
  });

  it('a freeze cuts into the gap after another call', () => {
    const s = started();
    instructorStep(s, input({ t: 10, groups: [group({ risk: { sight: 0, scent: 0.3, sound: 0 } })] }));
    expect(topics(s, input({ t: 11, player: { x: 0, z: 0, speed: 1, posture: 0.6, glint: false }, groups: [group({ heads: 2, state: 'alert' })] }))).toEqual(['freeze']);
  });

  it('praises a good stalk once per group, inside the clean-shot range', () => {
    const s = started();
    expect(topics(s, input({ t: 10, groups: [group({ d: 150 })] }))).toEqual(['settle']);
    expect(topics(s, input({ t: 100, groups: [group({ d: 150 })] }))).not.toContain('settle');
    expect(topics(s, input({ t: 200, groups: [group({ id: 1, d: 150 })] }))).toEqual(['settle']);
  });

  it('points out sign and explains it once read', () => {
    const s = started();
    expect(topics(s, input({ t: 10, sign: { id: 3, d: 5 } }))).toEqual(['sign']);
    expect(topics(s, input({ t: 100, sign: { id: 3, d: 5 } }))).not.toContain('sign');
    // Read during the gap: the explanation waits, then comes.
    expect(topics(s, input({ t: 101, signRead: { species: 'boar', dir: 'toward the north' } }))).toEqual([]);
    const c = instructorStep(s, input({ t: 106 }));
    expect(c[0]?.topic).toBe('read');
    expect(c[0]?.text).toContain('rooting');
    expect(c[0]?.text).toContain('toward the north');
  });

  it('after a bolt, names the sense that gave the player away', () => {
    const s = started();
    instructorStep(s, input({ t: 10, groups: [group({ risk: { sight: 0.01, scent: 0.5, sound: 0 } })] }));
    const c = instructorStep(s, input({ t: 10.5, groups: [group({ fleeing: true, state: 'spooked' })] }));
    expect(c[0]?.topic).toBe('bolted');
    expect(c[0]?.text).toContain('winded you');
  });

  it('does not blame the stalk when the group runs from the shot', () => {
    const s = started();
    instructorStep(s, input({ t: 10, groups: [group({ risk: { sight: 0.5, scent: 0, sound: 0 } })] }));
    instructorStep(s, input({ t: 11, shot: true, groups: [group()] }));
    expect(topics(s, input({ t: 12, groups: [group({ fleeing: true, state: 'panic' })] }))).not.toContain('bolted');
  });

  it('keeps calls apart and rests each topic', () => {
    const s = started();
    const loud = (t: number) => input({ t, player: { x: 0, z: 0, speed: 4, posture: 0.6, glint: false }, groups: [group({ d: 100, risk: { sight: 0, scent: 0, sound: 0.5 } })] });
    let n = 0;
    for (let t = 10; t < 30; t += 0.5) n += topics(s, loud(t)).filter((x) => x === 'sound').length;
    expect(n).toBe(1);
  });

  it('gives tips when nothing is near, and no numbers to a purist', () => {
    const s = started();
    expect(topics(s, input({ t: 100, hour: 12 }))).toEqual(['tip']);
    const p = started();
    const c = instructorStep(p, input({ t: 10, numbers: false, player: { x: 0, z: 0, speed: 4, posture: 0.6, glint: false }, groups: [group({ d: 120, risk: { sight: 0, scent: 0, sound: 0.5 } })] }));
    expect(c[0]?.text).not.toMatch(/\d/);
  });

  it('names compass directions like the rest of the game (x east, z south)', () => {
    expect(compassWord(1, 0)).toBe('east');
    expect(compassWord(0, 1)).toBe('south');
    expect(compassWord(-1, -1)).toBe('north-west');
  });

  it('uses no real names', () => {
    const s = started();
    const all: string[] = [];
    for (let t = 0; t < 2000; t += 0.5) all.push(...instructorStep(s, input({ t, hour: (t / 80) % 24 })).map((c) => c.text));
    expect(all.length).toBeGreaterThan(5);
    for (const x of all) expect(x).not.toMatch(/Remington|Winchester|Leupold|Swarovski|Zeiss/i);
  });
});
