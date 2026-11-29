import { fromB64Url, packText, toB64Url, unpackText } from '../src/core/codec';

describe('text codes', () => {
  it('round-trips bytes through base64url without padding or unsafe characters', () => {
    const bytes = Uint8Array.from({ length: 300 }, (_, i) => (i * 37) % 256);
    const text = toB64Url(bytes);
    expect(text).not.toMatch(/[+/=]/);
    expect(fromB64Url(text)).toEqual(bytes);
  });

  it('packs and unpacks text with a prefix, and refuses other codes', async () => {
    const long = JSON.stringify({ valley: 'Pine Ridge', counts: Array.from({ length: 50 }, (_, i) => i) });
    const code = await packText('RW', long);
    expect(code.startsWith('RW')).toBe(true);
    expect(code.length).toBeLessThan(long.length);
    expect(await unpackText('RW', code)).toBe(long);
    expect(await unpackText('SX', code)).toBeNull();
    expect(await unpackText('RW', 'RWq123')).toBeNull();
  });
});
