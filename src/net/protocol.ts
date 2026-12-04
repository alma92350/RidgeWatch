/**
 * Co-op protocol (plan part 6.1; RW-17; ADR-08). Two browsers, no server. The host is the shooter and runs the
 * authoritative valley (the herd, the wildlife, the ballistics); the guest is the spotter, who draws the same
 * valley from the same seed and the animals from the host's snapshots, and sends back calls and a mark.
 *
 *   both            { t: 'hello', build }           on connect: the builds must match
 *   host -> guest   { t: 'start', s }               the outing: district, seed, conditions, rifle
 *   host -> guest   { t: 'snap', s }                animals, wildlife, the shooter's pose, the wind clock (10 Hz)
 *   guest -> host   { t: 'pose', p }                the spotter's pose (5 Hz), drawn as a figure
 *   either          { t: 'call', c }                a call from the wheel, shown as a subtitle
 *   guest -> host   { t: 'pin', p }                 the spotter's mark (or null), a caret in the shooter's scope
 *   host -> guest   { t: 'shot', … }                a shot: from, impact, what it struck, a thinned trace
 *   either          { t: 'bye' }                    leaving
 *
 * Pairing is by hand, as in Sixth Sky: the WebRTC offer and answer travel as short text or QR codes.
 * Pure (no DOM), so it is unit-tested.
 */
import { packText, unpackText } from '../core/codec';
import type { Activity, Herd } from '../sim/animal';
import type { CallKind } from '../sim/calls';
import type { Vec3 } from '../sim/terrain';
import type { Wildlife } from '../sim/wildlife';

export interface StartInfo {
  district: string;
  seed: number;
  conditions: string;
  rifle: 'heron' | 'cairn';
  ammo: 'standard' | 'lead-free';
}

export interface Pose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  scoped: boolean;
}

export interface Snap {
  /** The host's outing clock (s). */
  t: number;
  /** The host's wind clock: the spotter reads the same gusts. */
  wt: number;
  /** Animals, five numbers each: x, z, heading, activity, alive. */
  an: number[];
  /** Wildlife, five numbers each: x, z, heading, fleeing, alive. */
  wl: number[];
  me: Pose;
}

export interface ShotMsg {
  t: 'shot';
  from: Vec3;
  impact: Vec3 | null;
  /** What the round struck: an animal, the ground, something else, or nothing within range. */
  hit: 'animal' | 'ground' | 'other' | 'none';
  /** A few points along the flight, for the trace the spotter watches. */
  path: Vec3[];
}

export type NetMessage =
  | { t: 'hello'; build: string }
  | { t: 'start'; s: StartInfo }
  | { t: 'snap'; s: Snap }
  | { t: 'pose'; p: Pose }
  | { t: 'call'; c: { k: CallKind; text: string } }
  | { t: 'pin'; p: Vec3 | null }
  | ShotMsg
  | { t: 'bye' };

const ACTS: Activity[] = ['graze', 'walk', 'bed', 'flee', 'watch'];
const r2 = (x: number) => Math.round(x * 100) / 100;

export function snapOf(t: number, wt: number, herd: Herd, wild: Wildlife, me: Pose): Snap {
  const an: number[] = [];
  for (const a of herd.animals) an.push(r2(a.x), r2(a.z), r2(a.heading), ACTS.indexOf(a.activity), a.alive ? 1 : 0);
  const wl: number[] = [];
  for (const w of wild.list) wl.push(r2(w.x), r2(w.z), r2(w.heading), w.fleeing ? 1 : 0, w.alive ? 1 : 0);
  return { t: r2(t), wt: Math.round(wt * 1000) / 1000, an, wl, me };
}

/** Writes a snapshot into the spotter's copy of the herd and wildlife (which it never steps itself). */
export function applySnap(s: Snap, herd: Herd, wild: Wildlife): void {
  herd.animals.forEach((a, i) => {
    const o = i * 5;
    if (o + 4 >= s.an.length) return;
    a.x = s.an[o] as number;
    a.z = s.an[o + 1] as number;
    a.heading = s.an[o + 2] as number;
    a.activity = ACTS[s.an[o + 3] as number] ?? 'graze';
    a.alive = s.an[o + 4] === 1;
  });
  wild.list.forEach((w, i) => {
    const o = i * 5;
    if (o + 4 >= s.wl.length) return;
    w.x = s.wl[o] as number;
    w.z = s.wl[o + 1] as number;
    w.heading = s.wl[o + 2] as number;
    w.fleeing = s.wl[o + 3] === 1;
    w.alive = s.wl[o + 4] === 1;
  });
}

/** Keeps the trace light: at most `n` points, ends included. */
export function thinPath(path: readonly Vec3[], n = 16): Vec3[] {
  if (path.length <= n) return path.map((p) => ({ x: r2(p.x), y: r2(p.y), z: r2(p.z) }));
  const out: Vec3[] = [];
  for (let i = 0; i < n; i++) {
    const p = path[Math.round((i * (path.length - 1)) / (n - 1))] as Vec3;
    out.push({ x: r2(p.x), y: r2(p.y), z: r2(p.z) });
  }
  return out;
}

export const encode = (m: NetMessage): string => JSON.stringify(m);

export function decode(text: string): NetMessage | null {
  try {
    const m = JSON.parse(text) as NetMessage;
    return m && typeof m === 'object' && typeof (m as { t?: unknown }).t === 'string' ? m : null;
  } catch {
    return null;
  }
}

/** A pairing code: 'RC' (not 'RW', the save code) + base64url of the deflated session description (type + SDP). */
const PREFIX = 'RC';

/** Drops SDP lines a data-channel connection does not need, to keep the code (and its QR) small. */
export function trimSdp(sdp: string): string {
  return (
    sdp
      .split(/\r?\n/)
      .filter((l) => l && !/^a=(extmap|rtcp-fb|fmtp|rtpmap|ssrc|msid|ice-options:google)/.test(l))
      .join('\r\n') + '\r\n'
  );
}

export async function packCode(desc: { type: string; sdp: string }): Promise<string> {
  return packText(PREFIX, `${desc.type}\n${trimSdp(desc.sdp)}`);
}

export async function unpackCode(code: string): Promise<{ type: 'offer' | 'answer'; sdp: string } | null> {
  const text = await unpackText(PREFIX, code);
  if (!text) return null;
  const nl = text.indexOf('\n');
  const type = text.slice(0, nl);
  if (type !== 'offer' && type !== 'answer') return null;
  return { type, sdp: text.slice(nl + 1) };
}
