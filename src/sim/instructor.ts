/**
 * The field instructor: a voice that teaches the stalk, as the AI spotter teaches the shot. It reads the same
 * numbers the animals use to notice the player (`detect.ts`: sight, scent and hearing) and says, in plain
 * words, what is giving the player away and what to do about it:
 * - freeze when heads come up, and move again when they feed;
 * - keep the wind in your face: where to circle so the breeze blows from them to you;
 * - slow down where your steps carry, get low where your outline shows, mind the scope's glint;
 * - when the stalk has worked: settle, find a rest, wait for a broadside;
 * - sign: where to find it, and how to read it once read;
 * - after a group bolts, which sense gave you away.
 * Calls are spaced out (one every few seconds, each topic rested) so the screen never fills. Pure and
 * deterministic: no clock or randomness of its own.
 */
import type { Awareness, Species } from './animal';

export type Sense = 'sight' | 'scent' | 'sound';

export interface InstructorGroup {
  id: number;
  species: Species;
  /** Living members. */
  n: number;
  /** Where the group is (its lead), and its distance from the player (m). */
  x: number;
  z: number;
  d: number;
  /** The most aware member's state, and how many have their heads up (curious or alert). */
  state: Awareness;
  heads: number;
  /** True while the group is running. */
  fleeing: boolean;
  /** How fast the most exposed member is noticing the player now, per second, by each sense. */
  risk: Record<Sense, number>;
}

export interface InstructorInput {
  t: number;
  player: { x: number; z: number; speed: number; posture: number; glint: boolean };
  /** The wind at the player: where the air is going (m/s). */
  wind: { x: number; z: number };
  /** Groups within 600 m. */
  groups: InstructorGroup[];
  /** The nearest unread patch of sign within 20 m, by an index that stays the same. */
  sign: { id: number; d: number } | null;
  /** Sign the player read this step. */
  signRead: { species: Species; dir: string } | null;
  /** A shot was fired this step (groups bolting after it are not the stalk's fault). */
  shot: boolean;
  /** The clean-shot limit for the player's position (m). */
  range: number;
  hour: number;
  /** Key names to say ("C"); on a phone, the buttons' names. */
  keys: { stance: string; support: string; act: string; binos: string; scent: string };
  /** The purist tier: no numbers. */
  numbers: boolean;
}

export type Topic = 'intro' | 'freeze' | 'move' | 'scent' | 'calm' | 'sound' | 'sight' | 'glint' | 'close' | 'settle' | 'sign' | 'read' | 'bolted' | 'tip';

export interface InstructorCall {
  topic: Topic;
  text: string;
}

export interface InstructorState {
  last: number;
  said: Partial<Record<Topic, number>>;
  /** Per group: the strongest risk by sense lately (fading by a tenth a step), and whether it was fleeing. */
  memory: Record<number, { risk: Record<Sense, number>; fleeing: boolean }>;
  froze: number | null;
  settled: number[];
  closeTold: number[];
  signs: number[];
  shotAt: number;
  tip: number;
  /** Sign read and not yet explained. */
  read: { species: Species; dir: string } | null;
}

export const newInstructor = (): InstructorState => ({ last: -100, said: {}, memory: {}, froze: null, settled: [], closeTold: [], signs: [], shotAt: -100, tip: 0, read: null });

/** Seconds between any two calls, and before the same topic comes back. */
const GAP = 4;
const REST: Record<Topic, number> = { intro: 1e9, freeze: 8, move: 6, scent: 30, calm: 600, sound: 25, sight: 30, glint: 40, close: 0, settle: 0, sign: 45, read: 0, bolted: 10, tip: 75 };
/** Per second. Awareness leaks away at 0.12/s, so risks below these are faint hints the animals shrug off; above, they build toward a head coming up. */
const NOTICE: Record<Sense, number> = { sight: 0.04, scent: 0.04, sound: 0.04 };

const COMPASS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
export const compassWord = (dx: number, dz: number): string => COMPASS[Math.round(((Math.atan2(dz, dx) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8] ?? 'north';

const TIPS_DAY = [
  (k: InstructorInput['keys']) => `Glass before you walk: ${k.binos} for the binoculars. Look along the edges of the woods and the open slopes, slowly, a section at a time.`,
  (k: InstructorInput['keys']) => `Check the wind before you choose your way in: ${k.scent} shows where your scent is drifting. Approach with the wind in your face or across it.`,
  () => 'Walk a few steps, stop, look and listen. A hunter who stops often sees the animals before they see him.',
  () => 'Use the ground: a fold, a ridge or a line of trees between you and the animals hides you better than speed ever will.',
  () => 'Look for sign near the feeding grounds: tracks, droppings and turned soil tell you who passed and which way they went.',
];
const tipFor = (hour: number, k: InstructorInput['keys'], i: number): string => {
  if (hour < 4.5 || hour > 21.5) return 'At night deer lie up and boar come out to feed. Keep still and let them come to you.';
  if (hour < 8.5 || hour > 18) return i % 2 === 0 ? 'First and last light: they come out of cover to feed in the open. Watch the meadows and the wood edges.' : (TIPS_DAY[i % TIPS_DAY.length] as (k: InstructorInput['keys']) => string)(k);
  if (i % 3 === 0) return 'Midday: most animals lie up in cover and move little. Glass the shade under the trees, and look for an ear or an antler, not a whole animal.';
  return (TIPS_DAY[i % TIPS_DAY.length] as (k: InstructorInput['keys']) => string)(k);
};

const BOLT: Record<Sense, string> = {
  scent: 'They winded you: the breeze carried your scent to them. Their noses are their best guard, so plan every approach with the wind in your face or across it.',
  sight: 'They saw you move. Within a few hundred metres, move only while their heads are down, keep low, and keep something behind you so your outline does not stand against the sky.',
  sound: 'They heard you coming. Footsteps carry further than you think: inside 150 metres, slow to a creep and stop often.',
};

export function instructorStep(s: InstructorState, i: InstructorInput): InstructorCall[] {
  const out: InstructorCall[] = [];
  /** "at 120 m", or "from here" for the purist tier. */
  const at = (v: number) => (i.numbers ? `at ${Math.round(v / 10) * 10} m` : 'from here');
  if (i.shot) s.shotAt = i.t;
  if (i.signRead) s.read = i.signRead;

  // Remember each group's strongest risk for a few seconds: when a group bolts, that is what gave the player away.
  const bolted: InstructorGroup[] = [];
  for (const g of i.groups) {
    const prev = s.memory[g.id];
    if (g.fleeing && prev && !prev.fleeing && i.t - s.shotAt > 8) bolted.push(g);
    const risk = !prev ? { ...g.risk } : g.fleeing ? prev.risk : { sight: Math.max(prev.risk.sight * 0.9, g.risk.sight), scent: Math.max(prev.risk.scent * 0.9, g.risk.scent), sound: Math.max(prev.risk.sound * 0.9, g.risk.sound) };
    s.memory[g.id] = { risk, fleeing: g.fleeing };
  }

  // A group that ran off or out of sight ends the freeze, with nothing to say.
  if (s.froze !== null && !i.groups.some((g) => g.id === s.froze && !g.fleeing)) s.froze = null;

  const can = (topic: Topic) => i.t - s.last >= GAP && i.t - (s.said[topic] ?? -1e9) >= REST[topic];
  const say = (topic: Topic, text: string) => {
    out.push({ topic, text });
    s.said[topic] = i.t;
    s.last = i.t;
  };

  // The calls, most urgent first; at most one per step.
  const urgent = (topic: Topic) => i.t - (s.said[topic] ?? -1e9) >= REST[topic]; // a warning may cut into the gap
  const watching = i.groups.filter((g) => !g.fleeing && g.heads > 0 && g.d < 400).sort((a, b) => a.d - b.d)[0];
  const calm = i.groups.filter((g) => !g.fleeing && g.d < 600);
  const near = calm.slice().sort((a, b) => a.d - b.d)[0];

  if (bolted[0] && urgent('bolted')) {
    const r = s.memory[bolted[0].id]?.risk ?? bolted[0].risk;
    const why = (Object.keys(r) as Sense[]).sort((a, b) => r[b] / NOTICE[b] - r[a] / NOTICE[a])[0] as Sense;
    say('bolted', r[why] < NOTICE[why] * 0.3 ? 'They have gone. Something else alarmed them: it happens. Let the valley settle and try another group.' : BOLT[why]);
  } else if (watching && i.player.speed > 0.2 && urgent('freeze')) {
    s.froze = watching.id;
    const who = watching.species === 'deer' ? (watching.n > 1 ? 'A deer' : 'The deer') : 'A boar';
    say('freeze', `Freeze. ${who} has its head up and is looking your way. Do not move until it goes back to feeding.`);
  } else if (s.said.intro === undefined) {
    say('intro', `I am your instructor today. I will tell you when they can see, smell or hear you, and how to get close. ${i.keys.binos} for the binoculars to find them first.`);
  } else if (s.froze !== null && i.groups.some((g) => g.id === s.froze && !g.fleeing && g.heads === 0) && can('move')) {
    s.froze = null;
    say('move', 'Heads are down again. Move now, slowly, and stop the moment one looks up.');
  } else if (near && near.risk.scent >= NOTICE.scent && can('scent')) {
    const ws = Math.hypot(i.wind.x, i.wind.z);
    const k = Math.min(near.d, 250) / Math.max(0.01, ws);
    const to = { x: near.x + i.wind.x * k, z: near.z + i.wind.z * k };
    say('scent', `The wind is carrying your scent to them. Swing round to the ${compassWord(to.x - i.player.x, to.z - i.player.z)}, wide of them, so the breeze blows from them to you.`);
  } else if (near && near.d < 350 && Math.hypot(i.wind.x, i.wind.z) < 0.4 && can('calm')) {
    say('calm', 'Hardly any wind: your scent pools and drifts every way. Close in slowly and give them a wide berth.');
  } else if (near && near.risk.sound >= NOTICE.sound && i.player.speed > 1 && can('sound')) {
    say('sound', `Too fast: ${at(near.d)} they can hear your steps. Slow to a careful walk, and stop often.`);
  } else if (near && near.risk.sight >= NOTICE.sight && i.player.posture > 0.7 && can('sight')) {
    say('sight', `Your outline shows ${at(near.d)}. Get low (${i.keys.stance} to kneel), and keep trees or the slope behind and between you${i.player.speed > 0.2 ? ': move only while they feed' : ''}.`);
  } else if (near && i.player.glint && near.risk.sight > 0 && can('glint')) {
    say('glint', 'The sun is behind you and your scope is flashing at them. Lower it, or glass from the shade.');
  } else if (near && near.heads === 0 && near.d <= i.range && near.d > 40 && near.risk.scent < NOTICE.scent && near.risk.sight < NOTICE.sight && !s.settled.includes(near.id) && can('settle')) {
    s.settled.push(near.id);
    say('settle', `Good stalk: you are within range${i.numbers ? ` (${Math.round(near.d / 10) * 10} m)` : ''} and they have not noticed you. Settle in: get down (${i.keys.stance}), find a rest (${i.keys.support}), then glass them and wait for a broadside adult that stands clear of the others.`);
  } else if (near && near.d > i.range && near.d < i.range + 200 && !s.closeTold.includes(near.id) && can('close')) {
    s.closeTold.push(near.id);
    say('close', `${i.numbers ? `They are ${Math.round(near.d / 10) * 10} m away; your limit from this position is ${i.range} m.` : 'Too far for this position.'} Close in carefully, or take a steadier position: prone reaches further.`);
  } else if (s.read && can('read')) {
    const rd = s.read;
    s.read = null;
    say(
      'read',
      rd.species === 'deer'
        ? `Reading deer sign: the hoof prints (slots) point the way they walked, and droppings that are still shiny are hours old, not days. The freshest lead ${rd.dir}. Follow them with the wind in your face.`
        : `Reading boar sign: turned-up soil is where they fed, and dark, moist rooting is from last night. The freshest lead ${rd.dir}. Boar lie up in thick cover by day: come at it from downwind.`,
    );
  } else if (i.sign && !s.signs.includes(i.sign.id) && (!near || near.d > 250) && can('sign')) {
    s.signs.push(i.sign.id);
    say('sign', `Sign here, by your feet. Stop and read it (${i.keys.act}): it tells you who passed and which way.`);
  } else if ((!near || near.d > 500) && can('tip')) {
    say('tip', tipFor(i.hour, i.keys, s.tip++));
  }
  return out;
}
