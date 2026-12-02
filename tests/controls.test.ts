import { actionFor, bindings, defaultBindings, keyName, rateToLook, rebind, stick } from '../src/ui/controls';

describe('controls (RW-15, RW-16)', () => {
  it('starts from defaults and takes valid saved keys only', () => {
    const b = bindings({ stance: 'KeyV', breath: '<script>', nonsense: 'KeyQ' });
    expect(b.stance).toBe('KeyV');
    expect(b.breath).toBe(defaultBindings().breath);
    expect(actionFor('KeyV', b)).toBe('stance');
    expect(actionFor('KeyQ', b)).toBeNull();
  });

  it('rebinding a key in use swaps the two actions', () => {
    const b = rebind(defaultBindings(), 'stance', 'KeyX'); // KeyX was support
    expect(b.stance).toBe('KeyX');
    expect(b.support).toBe('KeyC');
    expect(new Set(Object.values(b)).size).toBe(Object.values(b).length);
  });

  it('names keys readably', () => {
    expect(keyName('KeyC')).toBe('C');
    expect(keyName('ShiftLeft')).toBe('Shift left');
  });

  it('turns phone rotation into a 1:1 look change in every screen orientation', () => {
    // Portrait: turning left (positive gamma) looks left; tilting the top away (positive beta) looks up.
    expect(rateToLook({ gamma: 10 }, 0, 1).x).toBeLessThan(0);
    expect(rateToLook({ beta: 10 }, 0, 1).y).toBeGreaterThan(0);
    expect(rateToLook({ gamma: 57.29578 }, 0, 1).x).toBeCloseTo(-1, 4);
    // Landscape, top to the left (90) and to the right (270): the axes swap and flip.
    expect(rateToLook({ beta: 10 }, 90, 1).x).toBeLessThan(0);
    expect(rateToLook({ beta: 10 }, 270, 1).x).toBeGreaterThan(0);
    expect(rateToLook({ gamma: 10 }, 90, 1).y).toBeLessThan(0);
    expect(rateToLook({ gamma: 10 }, 270, 1).y).toBeGreaterThan(0);
  });

  it('gives sticks a dead zone and a fine-to-fast curve', () => {
    expect(stick(0.08)).toBe(0);
    expect(stick(1)).toBe(1);
    expect(stick(-1)).toBe(-1);
    expect(stick(0.5)).toBeLessThan(0.5);
  });
});

import { RIFLES } from '../src/content/gear';
import { rangeCard } from '../src/sim/ballistics';
import { aimPoint, cardAt } from '../src/sim/guided';

describe('guided aim point (RW-44)', () => {
  const card = rangeCard(RIFLES.heron);
  it('reads the card between rows', () => {
    const a = cardAt(card, 425);
    expect(a.elevation).toBeGreaterThan(card.find((c) => c.range === 400)!.elevation);
    expect(a.elevation).toBeLessThan(card.find((c) => c.range === 450)!.elevation);
  });
  it('sits below the centre by the drop, moves with the wind, and centres once dialled', () => {
    const p = aimPoint(card, 400, 0, { elev: 0, wind: 0 });
    expect(p.y).toBeCloseTo(-card.find((c) => c.range === 400)!.elevation, 6);
    expect(aimPoint(card, 400, 3, { elev: 0, wind: 0 }).x).toBeGreaterThan(p.x);
    const dialled = aimPoint(card, 400, 0, { elev: card.find((c) => c.range === 400)!.elevation, wind: p.x });
    expect(Math.hypot(dialled.x, dialled.y)).toBeLessThan(1e-9);
  });
});

describe('keyboard layouts (AZERTY, QWERTZ…)', () => {
  it('names keys as the player’s keyboard prints them; bindings stay physical', async () => {
    const { hintText, keyLabel, noteKey, setLayout, defaultBindings } = await import('../src/ui/controls');
    const b = defaultBindings();
    // AZERTY: the physical W key prints Z, Q prints A, A prints Q, Z prints W.
    setLayout({ KeyW: 'z', KeyA: 'q', KeyQ: 'a', KeyZ: 'w', KeyS: 's', KeyD: 'd' });
    expect(hintText('{KeyW} {KeyA} {KeyS} {KeyD} walk · {scope}: scope · {KeyQ}: scent', b)).toBe('Z Q S D walk · W: scope · A: scent');
    // No collision: walking forward and the scope are different physical keys.
    expect(b.scope).toBe('KeyZ');
    expect(keyLabel('ShiftLeft')).toBe('Shift left');
    // Without a layout map, the game learns from key presses.
    setLayout({});
    expect(keyLabel('KeyZ')).toBe('Z');
    noteKey({ code: 'KeyZ', key: 'w' });
    noteKey({ code: 'ShiftLeft', key: 'Shift' });
    expect(keyLabel('KeyZ')).toBe('W');
    expect(keyLabel('ShiftLeft')).toBe('Shift left');
    setLayout({});
  });
});
