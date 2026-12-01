import qrcode from 'qrcode-generator';
import { codeToValley, valleyCodeFromText, valleyLink, valleyToCode } from '../src/core/valleycode';
import { endSeason, newSeasonState, reconcile } from '../src/sim/season';

describe('QR transfer of a valley (part 3.6, RW-20)', () => {
  it('round-trips a valley with its seasons through a code that fits a QR code', async () => {
    let s = newSeasonState(41);
    for (let i = 0; i < 14; i++) s = endSeason(reconcile(s, { removed: [{ species: 'deer', sex: 'f', age: 'young', lead: false }], breaks: 0, shots: 1, alarms: 0 }).state);
    const code = await valleyToCode(s);
    expect(code.startsWith('RV')).toBe(true);
    const back = await codeToValley(code);
    expect(back?.district).toEqual(s.district);
    expect(back?.plan).toEqual(s.plan);
    expect(back?.census).toEqual(s.census);
    expect(back?.history).toEqual(s.history.slice(-8));
    // The link must fit one QR code (version 40, low correction: 2,953 bytes).
    const link = valleyLink('https://alma92350.github.io/RidgeWatch/', code);
    expect(link.length).toBeLessThan(2900);
    const q = qrcode(0, 'L');
    q.addData(link);
    expect(() => q.make()).not.toThrow();
  });

  it('reads the code from a pasted link, and refuses junk', async () => {
    const code = await valleyToCode(newSeasonState(2));
    expect(valleyCodeFromText(valleyLink('https://x.test/#old', code))).toBe(code);
    expect(valleyCodeFromText('hello')).toBeNull();
    expect(await codeToValley('RVzAAAA')).toBeNull();
    expect(await codeToValley(code.slice(0, 30))).toBeNull();
  });
});
