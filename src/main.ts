import './style.css';
import { exportText, importText, SaveStore, shouldRemindExport, type SaveData } from './core/save';
import { requestPersistentStorage } from './core/storage';
import { APP_VERSION } from './core/version';
import { canPromptInstall, isIOS, isStandalone, onInstallAvailabilityChange, promptInstall, watchInstallPrompt } from './ui/install';
import { watchForUpdates } from './ui/updater';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing #${id}`);
  return el as T;
};

const store = new SaveStore();
let save: SaveData = store.load();
save.stats.sessions += 1;
store.write(save);

/** True while a contract is running; the update reload waits for the menu. No contracts exist yet in Phase 0. */
let inContract = false;

function renderMenu(): void {
  $('version').textContent = `v${APP_VERSION}`;
  $('standalone').textContent = isStandalone() ? 'installed app' : 'in the browser';

  $('install').hidden = isStandalone() || !canPromptInstall();
  const note = $('install-note');
  if (isStandalone()) {
    note.hidden = true;
  } else if (isIOS()) {
    note.textContent = 'To install on iPhone or iPad: Share, then Add to Home Screen.';
    note.hidden = false;
  } else if (!canPromptInstall()) {
    note.textContent = 'To install on a PC, open this page in Chrome or Edge and choose Install app (the icon in the address bar, or the browser menu).';
    note.hidden = false;
  } else {
    note.hidden = true;
  }

  $('reminder').hidden = !shouldRemindExport(save);
  const problem = $('problem');
  if (store.problem === 'future') {
    problem.textContent = 'The saved progress on this device comes from a newer version of the game. It is left untouched. Update the game to use it.';
    problem.hidden = false;
  } else if (store.problem === 'corrupt') {
    problem.textContent = 'The saved progress could not be read. A copy was kept, and a fresh save was started.';
    problem.hidden = false;
  } else {
    problem.hidden = true;
  }
}

function download(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

$('export').addEventListener('click', () => {
  const now = new Date();
  save.stats.lastExportAt = now.toISOString();
  store.write(save, now);
  download(`ridgewatch-save-${now.toISOString().slice(0, 10)}.json`, exportText(save, now));
  renderMenu();
});

$('import').addEventListener('click', () => $('import-file').click());
$<HTMLInputElement>('import-file').addEventListener('change', async (ev) => {
  const input = ev.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  const r = importText(await file.text());
  if (!r.ok) {
    alert(r.reason === 'future' ? 'This save comes from a newer version. Update the game first.' : 'This file is not a Ridgewatch save.');
    return;
  }
  if (!confirm('Replace the progress on this device with the imported save?')) return;
  save = r.save;
  store.replace(save);
  renderMenu();
});

$('install').addEventListener('click', () => void promptInstall().then(renderMenu));

watchInstallPrompt();
onInstallAvailabilityChange(renderMenu);
renderMenu();
void requestPersistentStorage().then((granted) => {
  if (granted) return;
  const n = $('storage-note');
  n.textContent = 'Your browser may clear saved progress when it needs space. Installing the app and exporting a copy now and then keeps it safe.';
  n.hidden = false;
});

if (import.meta.env.PROD) watchForUpdates({ inContract: () => inContract, beforeReload: () => void store.write(save) });
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* offline support is optional */
    });
  });
}
