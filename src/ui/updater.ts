import { checkForUpdate } from '../core/version';

const EVERY_MS = 10 * 60 * 1000;

/**
 * Checks for a newer build at start, every 10 minutes and when the tab comes back.
 * When one is live it shows "Update ready"; the reload only happens from a menu, never mid-contract.
 */
export function watchForUpdates(opts: { inContract: () => boolean; beforeReload: () => void }): void {
  let shown = false;
  const run = async () => {
    if (shown) return;
    const r = await checkForUpdate();
    if (!r.available) return;
    shown = true;
    const bar = document.createElement('div');
    bar.id = 'update';
    bar.setAttribute('role', 'status');
    bar.innerHTML = `<span>Update ready${r.latest ? ` (v${r.latest})` : ''}</span><button class="primary" data-update="reload">Update now</button><button class="ghost" data-update="later" aria-label="Later">✕</button>`;
    bar.addEventListener('click', (ev) => {
      const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-update]');
      if (!b) return;
      if (b.dataset.update === 'later') {
        bar.remove();
        return;
      }
      if (opts.inContract()) return; // never reload during a contract
      opts.beforeReload();
      location.reload();
    });
    document.body.appendChild(bar);
  };
  void run();
  setInterval(() => void run(), EVERY_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void run();
  });
}
