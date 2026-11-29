import { checkForUpdate } from '../src/core/version';

const reply = (body: unknown, ok = true) => async () => ({ ok, json: async () => body });

describe('update check', () => {
  it('reports an update when the published build differs', async () => {
    expect(await checkForUpdate(reply({ version: '0.2.0', build: 'B2' }), 'B1')).toEqual({ available: true, latest: '0.2.0' });
  });

  it('reports nothing when the build matches, the file is bad, or the network fails', async () => {
    expect((await checkForUpdate(reply({ version: '0.1.0', build: 'B1' }), 'B1')).available).toBe(false);
    expect((await checkForUpdate(reply({ nope: true }), 'B1')).available).toBe(false);
    expect((await checkForUpdate(reply({}, false), 'B1')).available).toBe(false);
    const offline = async () => {
      throw new Error('offline');
    };
    expect((await checkForUpdate(offline, 'B1')).available).toBe(false);
  });
});
