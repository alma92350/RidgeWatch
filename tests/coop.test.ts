import { describe, expect, it } from 'vitest';
import { RIFLES } from '../src/content/gear';
import { applySnap, decode, encode, packCode, snapOf, thinPath, unpackCode } from '../src/net/protocol';
import { zeroAngle } from '../src/sim/ballistics';
import { dialCall, firingSolution, holdCall, insideLens, missCall, mradWords, offsetMrad, pinOffset, rangeWords } from '../src/sim/calls';
import { spawnHerd } from '../src/sim/animal';
import { makeTerrain } from '../src/sim/terrain';

describe('calls (plan part 6.2)', () => {
  it('says ranges and mrad as on the radio', () => {
    expect(rangeWords(418)).toBe('Four-two-zero');
    expect(rangeWords(1003)).toBe('One-zero-zero-zero');
    expect(rangeWords(72)).toBe('Seven-zero');
    expect(mradWords(0.6)).toBe('zero point six');
    expect(mradWords(-2.44)).toBe('two point four');
    expect(holdCall(-0.6)).toBe('Hold left zero point six');
    expect(holdCall(0.01)).toBe('Hold centre for wind');
    expect(dialCall(2.4)).toBe('Dial up two point four');
  });
  it('calls a miss against the mark and the correction back', () => {
    expect(missCall(-0.3, -0.2)).toBe('Miss, low left 0.3: correct right 0.3, up 0.2');
    expect(missCall(0, 0.5)).toBe('Miss, high 0.5: correct down 0.5');
    expect(missCall(0.01, 0.02)).toBe('Miss, on the line: hold the same');
  });
  it('works out the firing solution: drop past the zero, and a hold into the wind', () => {
    const rifle = RIFLES.heron;
    const zero = zeroAngle(rifle, 100);
    const from = { x: 0, y: 10, z: 0 };
    const at100 = firingSolution(rifle, zero, from, { x: 0, y: 10, z: -100 }, null);
    expect(Math.abs(at100.upMrad)).toBeLessThan(0.15);
    const at400 = firingSolution(rifle, zero, from, { x: 0, y: 10, z: -400 }, null);
    expect(at400.upMrad).toBeGreaterThan(1);
    expect(at400.range).toBeCloseTo(400);
    // Facing −z, a wind toward +x blows from the left: the round drifts right, so hold left.
    const windy = firingSolution(rifle, zero, from, { x: 0, y: 10, z: -400 }, () => ({ x: 5, y: 0, z: 0 }));
    expect(windy.windMrad).toBeLessThan(at400.windMrad - 0.3);
  });
  it('places the mark in the scope only when it is inside the lens', () => {
    const o = pinOffset({ x: 1, y: 0.5, z: -100 });
    expect(o?.x).toBeCloseTo(10, 0);
    expect(o?.y).toBeCloseTo(5, 0);
    expect(pinOffset({ x: 0, y: 0, z: 5 })).toBeNull();
    expect(insideLens({ x: 10, y: 5 }, 40)).toBe(true);
    expect(insideLens({ x: 30, y: 5 }, 40)).toBe(false);
    const off = offsetMrad({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 }, { x: 0.1, y: -0.2, z: -100 });
    expect(off.x).toBeCloseTo(1, 1);
    expect(off.y).toBeCloseTo(-2, 1);
  });
});

describe('co-op protocol (plan part 6.1)', () => {
  it('packs pairing codes that unpack to the same description', async () => {
    const sdp = 'v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\na=extmap:1 x\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n';
    const code = await packCode({ type: 'offer', sdp });
    expect(code.startsWith('RC')).toBe(true);
    const back = await unpackCode(code);
    expect(back?.type).toBe('offer');
    expect(back?.sdp).not.toContain('extmap');
    expect(await unpackCode('RW' + code.slice(2))).toBeNull(); // a save code is not a pairing code
  });
  it('moves the spotter\'s herd copy to the host\'s positions', () => {
    const terrain = makeTerrain(7, 1024);
    const plan = { deerGroups: 2, boarGroups: 1, solitary: 1 };
    const host = spawnHerd(5, terrain, { x: 0, z: 0 }, plan, 7, null);
    const guest = spawnHerd(5, terrain, { x: 0, z: 0 }, plan, 7, null);
    expect(guest.animals.length).toBe(host.animals.length);
    host.animals[0]!.x += 12;
    host.animals[1]!.activity = 'flee';
    host.animals[2]!.alive = false;
    const wild = { t: 0, rng: 1, list: [] };
    const snap = snapOf(3, 4.5, host, wild, { x: 1, y: 2, z: 3, yaw: 0, pitch: 0, scoped: false });
    const msg = decode(encode({ t: 'snap', s: snap }));
    expect(msg?.t).toBe('snap');
    if (msg?.t === 'snap') applySnap(msg.s, guest, wild);
    expect(guest.animals[0]!.x).toBeCloseTo(host.animals[0]!.x, 1);
    expect(guest.animals[1]!.activity).toBe('flee');
    expect(guest.animals[2]!.alive).toBe(false);
  });
  it('thins a trace to a few points, ends kept', () => {
    const path = Array.from({ length: 300 }, (_, i) => ({ x: i, y: 0, z: i }));
    const t = thinPath(path, 16);
    expect(t).toHaveLength(16);
    expect(t[0]).toEqual({ x: 0, y: 0, z: 0 });
    expect(t[15]).toEqual({ x: 299, y: 0, z: 299 });
    expect(decode('nonsense')).toBeNull();
  });
});
