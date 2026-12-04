/**
 * Interventions (plan part 4.4; PRD "What the shooter can do"; RW-11, RW-41). No person is ever a target or
 * at risk: every shot goes through the safety lock first (`safety.ts`), and equipment counts as unoccupied
 * only with nobody within 8 m of it.
 * - **Tag:** a tag round marks a parked, empty truck so the rangers can follow it (preferred over disabling).
 * - **Disable:** a tyre of an empty truck, a generator, a floodlight, a radio mast; shatter a poison bait.
 * - **Rescue:** free a snared animal that is still alive (by hand, calling the vet team): it costs time and
 *   disturbs the scene, but it is always the right thing, and conduct rewards it.
 * - **Block:** close a gate across the track. **Signal:** call the ranger team, who arrive later.
 * Pure: the field reports the hit (prop and part) and the lock; this decides and changes the scene.
 */
import type { Lock } from './safety';
import { peopleNear, type CaseScene, type Prop } from './scene';

export type ShotPart = 'body' | 'tyre' | 'lamp';
export const OCCUPIED_M = 8;
export const RANGERS_S = 90;

export interface Result {
  ok: boolean;
  text: string;
  /** Conduct points for the debrief. */
  points: number;
  /** A loud event near the scene (watchers may hear it). */
  noisy: boolean;
}

const no = (text: string, points = 0): Result => ({ ok: false, text, points, noisy: false });

/** A shot that struck a prop. `lock` is the safety lock's verdict on this very shot (it must have allowed it). */
export function shootProp(s: CaseScene, p: Prop, part: ShotPart, lock: Lock, purpose: 'tag' | 'disable'): Result {
  if (!lock.allowed) return no(`Safety lock: ${lock.reasons.join(' ')}`);
  if (peopleNear(s, p.x, p.z, OCCUPIED_M).length) return no(`Someone is in or beside the ${p.kind}: never.`, 0);
  if (p.kind === 'truck') {
    if (purpose === 'tag') {
      if (p.tagged) return no('Already tagged.');
      p.tagged = true;
      return { ok: true, text: 'Tag round in: the rangers can follow the truck now.', points: 10, noisy: false };
    }
    if (part !== 'tyre') return no('Aim for a tyre: anything else could wreck the truck or start a fire.', -5);
    p.disabled = true;
    p.disturbed = true;
    return { ok: true, text: p.tagged ? 'Tyre out: the tagged truck is going nowhere.' : 'Tyre out. A tag round would have done the job and left no trace.', points: p.tagged ? 6 : 2, noisy: true };
  }
  if (purpose === 'tag') return no('Tag rounds are for vehicles.');
  if (p.kind === 'generator' || p.kind === 'floodlight' || p.kind === 'mast') {
    if (p.disabled) return no('Already out.');
    p.disabled = true;
    p.disturbed = true;
    return { ok: true, text: `The ${p.kind} is out.`, points: 6, noisy: true };
  }
  if (p.kind === 'boat') {
    if (p.disabled) return no('The outboard is already out.');
    p.disabled = true;
    p.disturbed = true;
    return { ok: true, text: 'The outboard is out: the empty boat goes nowhere.', points: 6, noisy: true };
  }
  if (p.kind === 'bait') {
    if (p.disabled) return no('Already shattered.');
    p.disabled = true;
    p.disturbed = true;
    return { ok: true, text: 'The poison bait is shattered: no more raptors will take it.', points: 8, noisy: true };
  }
  return no(`Nothing to do to the ${p.kind} with a rifle.`, -3);
}

export type Action = 'free' | 'camera' | 'scale' | 'close-gate';

/** Things done by hand at a prop (the player must be within 3 m). */
export function actAt(s: CaseScene, p: Prop, a: Action): Result {
  if (a === 'camera') {
    if (p.camera) return no('A camera trap already watches it.');
    p.camera = true;
    return { ok: true, text: `Camera trap set, hidden, watching the ${p.kind}. Now leave it as you found it.`, points: 2, noisy: false };
  }
  if (a === 'scale') {
    if (p.scale) return no('The scale card is already there.');
    p.scale = true;
    return { ok: true, text: 'Scale card placed beside it, without touching anything.', points: 1, noisy: false };
  }
  if (a === 'close-gate') {
    if (p.kind !== 'gate') return no('There is no gate here.');
    if (p.closed) return no('Already closed.');
    p.closed = true;
    return { ok: true, text: 'Gate closed and chained: the track is blocked.', points: 4, noisy: false };
  }
  // Free a snared animal.
  if (p.kind !== 'snare' || p.caught !== 'alive' || p.freed) return no('Nothing alive to free here.');
  p.freed = true;
  p.caught = null;
  p.disturbed = true;
  s.t += 60; // it takes time
  return { ok: true, text: 'The vet team talked you through it: the animal is free and walked off. The snare is disturbed now; the poacher may notice.', points: 15, noisy: false };
}

/** Calls the ranger team; they arrive in 90 seconds and make the arrests at a distance. */
export function signal(s: CaseScene): Result {
  if (s.rangersAt !== null) return no('The rangers are already on their way.');
  s.rangersAt = s.t + RANGERS_S;
  return { ok: true, text: `Signal sent. The rangers will be here in about ${RANGERS_S} seconds.`, points: 0, noisy: false };
}

/** The truck can be followed (tagged) or is stopped (disabled, or a closed gate across its track). */
export const boatStopped = (b: Prop): boolean => !!b.disabled;
export const truckStopped = (s: CaseScene, truck: Prop): boolean => !!truck.tagged || !!truck.disabled || s.props.some((p) => p.kind === 'gate' && p.closed);
