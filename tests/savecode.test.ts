import { codeFromText, codeToSave, saveLink, saveToCode } from '../src/core/savecode';
import { newSave, SAVE_VERSION } from '../src/core/save';

describe('save transfer code', () => {
  it('round-trips a save through a short code', async () => {
    const s = newSave(new Date('2027-02-01T00:00:00Z'));
    s.profile.name = 'Birch';
    const code = await saveToCode(s);
    expect(code.startsWith('RW')).toBe(true);
    const r = await codeToSave(code);
    expect(r.ok && r.save.profile.name).toBe('Birch');
    expect(r.ok && r.save.version).toBe(SAVE_VERSION);
  });

  it('puts the code in the link fragment and reads it back from a pasted link', async () => {
    const code = await saveToCode(newSave());
    const link = saveLink('https://example.test/RidgeWatch/#old', code);
    expect(link).toBe(`https://example.test/RidgeWatch/#save=${code}`);
    expect(codeFromText(link)).toBe(code);
    expect(codeFromText(`  ${code}  `)).toBe(code);
    expect(codeFromText('hello')).toBeNull();
  });

  it('refuses codes that are not saves or were cut short', async () => {
    expect(await codeToSave('hello')).toEqual({ ok: false, reason: 'not-a-save' });
    const code = await saveToCode(newSave());
    expect((await codeToSave(code.slice(0, 20))).ok).toBe(false);
  });
});
