import { easierAim } from './body/shooter';
import './style.css';
import { exportText, importText, SaveStore, shouldRemindExport, type SaveData } from './core/save';
import { requestPersistentStorage } from './core/storage';
import { defaultLang, setLang } from './core/i18n';
import { APP_VERSION } from './core/version';
import { canPromptInstall, isIOS, isStandalone, onInstallAvailabilityChange, promptInstall, watchInstallPrompt } from './ui/install';
import { watchForUpdates } from './ui/updater';
import { defaultTier, type Tier } from './render/tiers';
import { ACTION_LIST, ACTIONS, bindings, hintText, keyLabel, learnLayout, noteKey, rebind } from './ui/controls';
import { allowance, makeContract, type Contract } from './sim/contract';
import { standing } from './sim/bench';
import { caseById, CASES, openCases } from './sim/cases';
import { addOuting, ALL_CLASSES, classLabel } from './sim/observe';
import { benchPaused } from './sim/watchers';
import { newSeasonState, reconcile, scenePlan, seasonContract, toolContract, type SeasonState } from './sim/season';
import { isWarm, type Purpose } from './sim/tools';
import { seasonOf } from './sim/ecology';
import type { SpawnPlan } from './sim/animal';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing #${id}`);
  return el as T;
};

const store = new SaveStore();
let save: SaveData = store.load();
save.stats.sessions += 1;
// First launch on this device: pick the quality tier from the device (the player can change it).
if (save.stats.sessions === 1) {
  const nav = navigator as Navigator & { deviceMemory?: number };
  save.settings.quality = defaultTier({ coarsePointer: matchMedia('(pointer: coarse)').matches, deviceMemoryGb: nav.deviceMemory, cores: nav.hardwareConcurrency });
  // A French browser starts in French (plan part 6.6).
  save.settings.lang = defaultLang(navigator.language);
  // PRD: Guided is the default on phones, Standard on PC.
  if (matchMedia('(pointer: coarse)').matches) save.settings.assist = 'guided';
}
store.write(save);

/** True while the player is out in the field; the update reload waits for the menu. */
let inContract = false;

// Spikes A and B: the greybox valley, and the readability test in it (three.js is loaded only when entering,
// so the menu stays light).
type ValleyHandle = { dispose(): void };
let valley: ValleyHandle | null = null;
let endQuiz: (() => void) | null = null;
const rifleSelect = $<HTMLSelectElement>('rifle');
const opticSelect = $<HTMLSelectElement>('optic');
rifleSelect.value = save.settings.rifle;
opticSelect.value = save.settings.optic;
rifleSelect.addEventListener('change', () => {
  save.settings.rifle = rifleSelect.value === 'cairn' ? 'cairn' : 'heron';
  store.write(save);
});
// Ammunition (plan part 5.10): lead-free is a sidegrade with its own drop; lead left in remains poisons raptors.
// The AI spotter (plan part 6.3): a voice beside a solo shooter, with a reliability setting.
const spotterSelect = $<HTMLSelectElement>('spotter');
spotterSelect.value = save.settings.spotter;
spotterSelect.addEventListener('change', () => {
  const v = spotterSelect.value;
  save.settings.spotter = v === 'steady' || v === 'fair' || v === 'shaky' ? v : 'off';
  store.write(save);
});
// The field instructor: teaches the stalk and reading sign, in the same subtitles as the spotter.
const instructorBox = $<HTMLInputElement>('instructor-box');
instructorBox.checked = save.settings.instructor;
instructorBox.addEventListener('change', () => {
  save.settings.instructor = instructorBox.checked;
  store.write(save);
});
const ammoSelect = $<HTMLSelectElement>('ammo');
ammoSelect.value = save.settings.ammo;
ammoSelect.addEventListener('change', () => {
  save.settings.ammo = ammoSelect.value === 'lead-free' ? 'lead-free' : 'standard';
  store.write(save);
});
opticSelect.addEventListener('change', () => {
  save.settings.optic = opticSelect.value === 'thrush' ? 'thrush' : 'lark';
  store.write(save);
});
const quality = $<HTMLSelectElement>('quality');
quality.value = save.settings.quality;
quality.addEventListener('change', () => {
  save.settings.quality = quality.value as SaveData['settings']['quality'];
  store.write(save);
});

/** Comfort and accessibility settings on a new valley (plan part 7.4). */
function applyComfort(v: InstanceType<typeof import('./render/valley').Valley>): void {
  v.steadyView = save.settings.reducedMotion;
  v.vrVignette = save.settings.comfort.vignette;
  v.setContrast(save.settings.comfort.contrast);
}

function leaveValley(): void {
  if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => {});
  void renderAcademy();
  endQuiz?.();
  endQuiz = null;
  valley?.dispose();
  valley = null;
  inContract = false;
  $('valley').hidden = true;
  $('menu').hidden = false;
  renderMenu();
  if (backToBoard) {
    backToBoard = false;
    void showBoard();
  }
}

async function enterValley(test: boolean): Promise<void> {
  $('valley-loading').hidden = false;
  const { Valley } = await import('./render/valley');
  const quiz = test ? await import('./ui/readability') : null;
  $('menu').hidden = true;
  $('valley').hidden = false;
  await new Promise((r) => requestAnimationFrame(r)); // let the overlay lay out before sizing the canvas
  // Pine Ridge from its baked heightmap (part 2.1); the readability test keeps the same ground.
  const [{ loadDistrict }, { PINE_RIDGE }] = await Promise.all([import('./game/district'), import('./sim/district')]);
  const terrain = await loadDistrict(PINE_RIDGE);
  // The herd (parts 2.2–2.3) lives in Pine Ridge's free roam; the readability test keeps its own animals.
  let field: { frame(dt: number): void; dispose(): void } | null = null;
  const v = new Valley($<HTMLCanvasElement>('view'), { tier: save.settings.quality, seed: PINE_RIDGE.seed, terrain, water: PINE_RIDGE.lake, onExit: leaveValley, lighting: test ? 'dawn' : 'day', locked: test, scopeKey: bindings(save.settings.keys).scope,
    scopeToggle: save.settings.scopeToggle, hint: hintText('Click to look · {KeyW} {KeyA} {KeyS} {KeyD} or arrows: walk · hold right mouse or {scope}: scope · wheel: zoom · F3: stats · Esc: free the mouse', bindings(save.settings.keys)), onFrame: (dt) => field?.frame(dt) });
  applyComfort(v);
  if (!test) {
    const { runField } = await import('./game/field');
    field = runField(v, { seed: Date.now() % 1_000_003, plan: { deerGroups: 3, boarGroups: 2, solitary: 3, inView: true }, hour: 7, lake: PINE_RIDGE.lake });
    endQuiz = () => field?.dispose();
  }
  valley = v;
  inContract = true;
  $('valley-loading').hidden = true;
  v.start();
  if (quiz) {
    // A fresh test each time; the seed goes into the results file so the test can be replayed exactly.
    const seed = Date.now() % 1_000_000_007;
    endQuiz = quiz.runReadability(v, { seed, tester: $<HTMLInputElement>('tester').value.trim(), tier: save.settings.quality, appVersion: APP_VERSION, mag: Number($<HTMLSelectElement>('read-mag').value) || 12, onExit: leaveValley });
  }
}

async function enterRange(lessonId?: string): Promise<void> {
  $('valley-loading').hidden = false;
  const [{ Valley }, range] = await Promise.all([import('./render/valley'), import('./game/range')]);
  $('menu').hidden = true;
  $('valley').hidden = false;
  await new Promise((r) => requestAnimationFrame(r));
  // `?calm` in the address gives still air (repeatable tests).
  const { LESSONS } = await import('./sim/lessons');
  const lesson = lessonId ? LESSONS.find((l) => l.id === lessonId) : undefined;
  const scene = range.rangeScene(Date.now() % 1_000_003, new URLSearchParams(location.search).has('calm') || lesson?.setup.wind === 'calm', lesson?.setup.wind === 'crosswind');
  // In the installed app, the range takes the whole screen.
  if (isStandalone() && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
  let api: { trigger(down: boolean): void; frame(dt: number): void; dispose(): void } | null = null;
  const v = new Valley($<HTMLCanvasElement>('view'), {
    tier: save.settings.quality,
    seed: 2,
    onExit: leaveValley,
    terrain: scene.terrain,
    start: scene.start,
    keepOut: scene.keepOut,
    wind: scene.wind,
    scopeKey: bindings(save.settings.keys).scope,
    scopeToggle: save.settings.scopeToggle,
    noWalk: true,
    statsHidden: true,
    hint: hintText(range.RANGE_HINT, bindings(save.settings.keys)),
    onPrimary: (down) => api?.trigger(down),
    onFrame: (dt) => api?.frame(dt),
  });
  applyComfort(v);
  valley = v;
  inContract = true;
  $('valley-loading').hidden = true;
  api = range.runRange(v, {
    rifle: save.settings.rifle,
    ammo: save.settings.ammo,
    optic: save.settings.optic,
    assist: save.settings.assist,
    sound: save.settings.sound, volume: save.settings.volume, comfort: save.settings.comfort,
    book: save.dataBook,
    keys: save.settings.keys,
    gyro: save.settings.gyro,
    lesson: lessonId,
    onLessonDone: (id) => {
      if (!save.academy.includes(id)) save.academy = [...save.academy, id];
      store.write(save);
    },
    onBook: (book) => {
      save.dataBook = book;
      store.write(save);
    },
  });
  endQuiz = () => api?.dispose();
  v.start();
}

$('range-btn').addEventListener('click', () => void enterRange());

// The hunt (parts 2.4–2.5): Pine Ridge at dawn with the herd and the rifle.
async function enterHunt(contract?: Contract, season?: { plan: SpawnPlan; wariness: number; dart?: { purpose: Purpose; warm: boolean } }, mode?: { course?: boolean; observe?: boolean; coop?: import('./net/peer').PeerLink; vr?: XRSession }): Promise<void> {
  $('valley-loading').hidden = false;
  const [{ Valley }, { loadDistrict }, { PINE_RIDGE, districtById }, { runField }, hunt, contracts] = await Promise.all([import('./render/valley'), import('./game/district'), import('./sim/district'), import('./game/field'), import('./game/hunt'), import('./game/contract')]);
  // Contracts, season outings and cases belong to Pine Ridge; the practice hunt and the field course go to
  // the valley chosen in the Hunt panel (plan parts 5.1–5.3).
  const D = contract || season ? PINE_RIDGE : districtById(save.settings.district);
  const terrain = await loadDistrict(D);
  const seed = contract ? contract.seed : Date.now() % 1_000_003;
  // The day's weather and light (part 5.7): season outings roll the season's forecast; contracts keep a
  // clear dawn; the practice hunt and the field course use the Hunt panel's choice.
  const wx = await import('./sim/weather');
  const weather = season && save.season ? wx.forecast(seed, seasonOf(save.season.district)) : contract ? wx.makeWeather('clear', false, 8) : wx.weatherFor(save.settings.conditions, seed, 'autumn', D.kind === 'winter');
  $('menu').hidden = true;
  $('valley').hidden = false;
  await new Promise((r) => requestAnimationFrame(r));
  let field: ReturnType<typeof runField> | null = null;
  let h: ReturnType<typeof hunt.runHunt> | null = null;
  let k: ReturnType<typeof contracts.runContract> | null = null;
  // Co-op (plan part 6.1): the host shoots; the spotter's browser builds the same valley from this outing.
  let coop: import('./game/coop').Coop | null = null;
  let ai: import('./game/aispotter').AiSpotterView | null = null;
  let tutor: import('./game/instructor').InstructorView | null = null;
  let vr: import('./game/vr').VrGlue | null = null;
  const coopMod = mode?.coop ? await import('./game/coop') : null;
  mode?.coop?.send({ t: 'start', s: { district: D.id, seed, conditions: save.settings.conditions, rifle: save.settings.rifle, ammo: save.settings.ammo } });
  const { questTier } = await import('./render/tiers');
  const v = new Valley($<HTMLCanvasElement>('view'), {
    // A headset hunt uses the Quest tier the headset says it is (plan part 6.4).
    tier: mode?.vr ? questTier(navigator.userAgent) : save.settings.quality,
    seed: D.seed,
    terrain,
    water: D.lake,
    look: D.look,
    // Snow under warm dawn light looks like sand: the winter valley is shown in cold daylight; so is a grey day.
    lighting: weather.night ? 'night' : D.kind === 'winter' || weather.sky !== 'clear' ? 'day' : 'dawn',
    sky: weather.sky,
    onExit: leaveValley,
    statsHidden: true,
    hint: hintText(hunt.HUNT_HINT, bindings(save.settings.keys)),
    scopeKey: bindings(save.settings.keys).scope,
    scopeToggle: save.settings.scopeToggle,
    onPrimary: (down) => h?.trigger(down),
    onFrame: (dt) => {
      if (k?.ended) return; // the report is up: the valley rests behind it
      // The headset's own menu is up (the Quest button): the hunt waits, as a paused game does (co-op keeps its link).
      if (v.vr?.blurred && !coop) return;
      field?.frame(dt);
      vr?.frame(dt);
      h?.frame(dt);
      k?.frame(dt);
      coop?.frame(dt);
      ai?.frame(dt);
      tutor?.frame(dt);
    },
  });
  applyComfort(v);
  valley = v;
  inContract = true;
  // The field course: cardboard targets, no animals (owner request).
  const courseMod = mode?.course ? await import('./game/course') : null;
  const course = courseMod ? courseMod.runCourse(v, seed, D.lake, () => (h ? (t: string) => h?.say(t) : null)) : null;
  // Other wildlife (parts 5.4–5.5): wolves, a bear, foxes, hares, ducks; never targets. A season follows its own wolf count.
  const noWild = { wolves: 0, bears: 0, foxes: 0, hares: 0, ducks: 0 };
  const wild = course ? noWild : season && save.season ? { ...D.wild, wolves: Math.min(8, save.season.district.wolves) } : D.wild;
  const wolfPermit = !!season && !!save.season?.predators.permit && !save.season.predators.permitUsed && (save.season.permitWolves ?? 0) === 0;
  field = runField(v, { seed, plan: course ? { deerGroups: 0, boarGroups: 0, solitary: 0 } : season?.plan ?? { ...D.herd, inView: true }, hour: weather.night ? weather.hour : contract?.hour ?? 6.5, lake: D.lake, posture: () => h?.posture ?? 1, wariness: season?.wariness, wild, weather, cover: (eye, sp) => h?.coverAt(eye, sp) ?? { sight: 0, scent: 0 } });
  // The disease (part 5.6): in an outbreak, dead boar lie in the valley; reporting one is how it is found.
  const carcasses = season && save.season && !course ? await diseaseCarcasses(v, seed, save.season.disease, (t) => h?.say(t)) : null;
  // A field clue (part 4.5): once the Bench has invited the player, wire on a game trail ahead opens the first case.
  let clue: { dispose(): void; extra: { interact(): boolean; contextLabel(): string | null } } | null = null;
  if (!course && D.id === 'pine-ridge' && benchInvited() && !save.bench.cases['snare-1']) {
    const [{ CaseView }, sc] = await Promise.all([import('./render/caseprops'), import('./sim/scene')]);
    const f = v.aimDir();
    const len = Math.hypot(f.x, f.z) || 1;
    const at = { x: v.eye.x + (f.x / len) * 110, z: v.eye.z + (f.z / len) * 110 };
    const scene = sc.newScene([sc.prop('snare', 'clue', at.x, at.z, { caught: 'dead' })], []);
    const cv = new CaseView(v.terrainModel.heightAt);
    cv.update(scene);
    v.add(cv.group);
    const restore = v.treeField.clearNear(at.x, at.z, 12);
    (window as Window & { __ridgewatchClue?: unknown }).__ridgewatchClue = at;
    const near = () => Math.hypot(v.eye.x - at.x, v.eye.z - at.z) < 4;
    clue = {
      dispose: () => {
        v.remove(cv.group);
        cv.dispose();
        restore();
      },
      extra: {
        contextLabel: () => (near() && !save.bench.cases['snare-1'] ? 'Look closer' : null),
        interact: () => {
          if (!near() || save.bench.cases['snare-1']) return false;
          save.bench.cases['snare-1'] = { status: 'open', score: 0, attempts: 0 };
          store.write(save);
          h?.say('Wire: a snare on the game trail, a dead deer in it. You leave it as found. The Quiet Bench has opened a case file: "Wire on the trail".');
          return true;
        },
      },
    };
  }
  // High seats at the first two meadows (RW-31); none on the field course.
  const { highSeats } = await import('./sim/hide');
  const seats = course ? [] : highSeats(field.herd.groups.map((g) => g.home), v.eye);
  const observe = !!mode?.observe;
  h = hunt.runHunt(v, field, { rifle: save.settings.rifle, assist: save.settings.assist, sound: save.settings.sound, volume: save.settings.volume, comfort: save.settings.comfort, captions: save.settings.captions, keys: save.settings.keys, dart: season?.dart, extra: clue?.extra ?? carcasses?.extra, course: course?.hooks, place: D.name, wolfPermit, weather, sampling: !!season && !!save.season?.disease.alert, ammo: save.settings.ammo, observe, seats, onFire: (f) => {
      coop?.fired(f);
      ai?.fired(f);
      tutor?.fired();
      vr?.fired();
    } });
  if (coopMod && mode?.coop) {
    coop = coopMod.runCoopShooter(v, field, mode.coop, (t) => h?.say(t));
    h.say('Co-op: you shoot. Your spotter calls target, range, wind and the shot; 1 tally, 2 no tally, 3 ready. Their mark shows as a yellow caret in your scope.');
  }
  // The AI spotter: solo hunts, contracts and season outings with a rifle (not darts, the course or co-op).
  const spot = save.settings.spotter;
  if (spot !== 'off' && !mode?.coop && !observe && !course && !season?.dart) {
    const [{ runAiSpotter }, gear] = await Promise.all([import('./game/aispotter'), import('./content/gear')]);
    const base = gear.withAmmo(gear.RIFLES[save.settings.rifle], save.settings.ammo);
    const hh = h;
    ai = runAiSpotter(v, { seed, reliability: spot, rifle: { ...base, muzzleVelocity: base.muzzleVelocity * weather.mvFactor }, purist: save.settings.assist === 'purist', aimed: () => hh.aimed() });
    (window as Window & { __ridgewatchAi?: unknown }).__ridgewatchAi = ai;
  }
  // The field instructor: how to approach and read sign, on any solo outing in the valley (not the course or co-op).
  if (save.settings.instructor && !mode?.coop && !course) {
    const { runInstructor } = await import('./game/instructor');
    const kb = bindings(save.settings.keys);
    const touch = matchMedia('(pointer: coarse)').matches;
    tutor = runInstructor(v, field, h, { purist: save.settings.assist === 'purist', keys: mode?.vr ? { stance: 'crouch for real', support: 'the fore-end on a trunk', act: 'the left trigger', binos: 'Your left hand to your eyes', scent: 'the wind' } : touch ? { stance: 'POS', support: 'SUP', act: 'the action button', binos: 'Binos', scent: 'Scent' } : { stance: keyLabel(kb.stance), support: keyLabel(kb.support), act: keyLabel('KeyE'), binos: keyLabel('KeyB'), scent: keyLabel('KeyQ') } });
    (window as Window & { __ridgewatchInstructor?: unknown }).__ridgewatchInstructor = tutor;
  }
  if (observe) h.say('Observation: a camera instead of the rifle. Fire takes a photograph of what is in the middle of the view. Count, photograph, learn.');
  if (course) h.say(course.intro);
  else if (weather.night) h.say('Night: the scope is a thermal optic. Warm bodies show white. Boar may be taken after dark; deer never.');
  else if (weather.sky !== 'clear') h.say(weather.sky === 'rain' ? 'Rain: it masks your steps and your scent, but cold wet hands sway more.' : weather.sky === 'snow' ? 'Snow: it muffles your steps. Cold hands sway more, and a cold cartridge strikes a little low at long range.' : 'Fog: animals see you late, and you see them late.');
  if (season && save.season?.disease.alert) h.say('Disease alert: every boar you recover is sampled for the vet.');
  // The Daily Contract (plan part 6.5): its id names the day.
  $('report-daily').hidden = true;
  const daily = contract?.id.startsWith('daily-') ? { day: contract.id.slice(6), mod: await import('./sim/daily') } : null;
  if (contract)
    k = contracts.runContract(contract, field, h, save, {
      persist: () => void store.write(save),
      onMenu: leaveValley,
      // Season outings book what happened against the counts (ADR-04).
      onResult: season
        ? (_r, outcome) => save.season && (save.season = reconcile(save.season, { ...outcome, reported: carcasses?.reported() ?? 0, leadShots: save.settings.ammo === 'standard' ? outcome.removed.length : 0 }).state)
        : daily
          ? (r) => {
              // The day's best try is kept with its code; the code also says how many tries there were.
              const rec = save.daily.find((x) => x.day === daily.day);
              const tries = (rec?.attempts ?? 0) + 1;
              const prev = rec ? daily.mod.decodeDaily(rec.code) : null;
              const best = !prev || r.score > prev.score;
              const kept = best || !prev ? { grade: r.grade, score: r.score, filled: r.filled, allowed: r.allowed } : prev;
              const comfort = best ? easierAim(save.settings.comfort) : !!prev?.comfort;
              const code = daily.mod.encodeDaily({ day: daily.day, ...kept, tier: best ? save.settings.assist : (prev as NonNullable<typeof prev>).tier, tries, ...(comfort ? { comfort: true as const } : {}) });
              const entry = { day: daily.day, grade: kept.grade, score: kept.score, code, attempts: tries };
              save.daily = [entry, ...save.daily.filter((x) => x.day !== daily.day)].slice(0, 14);
              $('report-daily-code').textContent = code;
              $('report-daily').hidden = false;
              void renderDaily();
            }
          : undefined,
      dart: season?.dart?.purpose,
      wolfPermit,
    });
  if (season) backToBoard = true;
  endQuiz = () => {
    // Leaving a season outing early still books it: the day ends and the report goes in as it stands.
    if (season && k && !k.result) {
      k.end();
      k.submit();
    }
    // Observation mode: the outing's photographs go into the field journal.
    if (observe && h) {
      save.journal = addOuting(save.journal, h.photos.filter((p) => p.id !== 'none'));
      store.write(save);
      renderJournal();
    }
    coop?.dispose();
    ai?.dispose();
    tutor?.dispose();
    mode?.coop?.close();
    k?.dispose();
    h?.dispose();
    field?.dispose();
    clue?.dispose();
    carcasses?.dispose();
    course?.dispose();
  };
  $('valley-loading').hidden = true;
  v.start();
  // Quest mode (plan part 6.4): the session was started by the click; the valley now draws into the headset.
  if (mode?.vr) {
    const hh = h;
    if (await v.enterVr(mode.vr)) {
      const { runVr } = await import('./game/vr');
      vr = runVr(v, hh, {
        move: save.settings.comfort.vrMove,
        onMove: (m) => {
          save.settings.comfort = { ...save.settings.comfort, vrMove: m };
          vrMoveIn.value = m;
          store.write(save);
        },
      });
      (window as Window & { __ridgewatchVr?: unknown }).__ridgewatchVr = vr;
      hh.say('VR: the controls are on the card ahead. Lift the rifle to your eye to look through the scope, or your left hand to your eyes for the binoculars. Your stance follows your body.');
    } else {
      void mode.vr.end().catch(() => {});
      hh.say('The headset could not start: hunting on the screen instead.');
    }
  }
}
/**
 * Dead boar in an outbreak (plan part 5.6): props a few hundred metres out. Walking up and pressing E
 * reports one to the Conservancy vet; the reports are booked with the outing.
 */
async function diseaseCarcasses(v: InstanceType<typeof import('./render/valley').Valley>, seed: number, disease: import('./sim/disease').DiseaseState, say: (t: string) => void) {
  const [{ carcassesFor }, { CaseView }, sc, { Rng }] = await Promise.all([import('./sim/disease'), import('./render/caseprops'), import('./sim/scene'), import('./sim/rng')]);
  const n = carcassesFor(disease);
  if (n === 0) return null;
  const r = new Rng(seed + 4049);
  const e = v.eye;
  const size = v.terrainModel.size;
  const spots = Array.from({ length: n }, () => {
    const a = r.range(0, Math.PI * 2);
    const d = r.range(90, 320);
    return { x: Math.min(size - 60, Math.max(60, e.x + Math.cos(a) * d)), z: Math.min(size - 60, Math.max(60, e.z + Math.sin(a) * d)), done: false };
  });
  const scene = sc.newScene(spots.map((p, i) => sc.prop('carcass', `dead-boar-${i}`, p.x, p.z)), []);
  const cv = new CaseView(v.terrainModel.heightAt);
  cv.update(scene);
  v.add(cv.group);
  (window as Window & { __ridgewatchCarcasses?: unknown }).__ridgewatchCarcasses = spots;
  const near = () => spots.find((p) => !p.done && Math.hypot(v.eye.x - p.x, v.eye.z - p.z) < 5);
  return {
    reported: () => spots.filter((p) => p.done).length,
    dispose: () => {
      v.remove(cv.group);
      cv.dispose();
    },
    extra: {
      contextLabel: () => (near() ? 'Report the dead boar' : null),
      interact: () => {
        const p = near();
        if (!p) return false;
        p.done = true;
        say('A dead boar, no wound on it. You note the spot and report it to the Conservancy vet. Do not touch it: the vet collects it.');
        return true;
      },
    },
  };
}

/**
 * Co-op, the spotter's side (plan parts 6.1–6.2): the host's valley, weather and herd, rebuilt here from the
 * host's seed; the animals then move from the host's snapshots. No rifle: a spotting scope, a rangefinder,
 * the wind along the shooter's line and the call wheel.
 */
async function enterSpot(link: import('./net/peer').PeerLink, start: import('./net/protocol').StartInfo): Promise<void> {
  $('valley-loading').hidden = false;
  const [{ Valley }, { loadDistrict }, { districtById }, { runField }, coopMod, wx] = await Promise.all([import('./render/valley'), import('./game/district'), import('./sim/district'), import('./game/field'), import('./game/coop'), import('./sim/weather')]);
  const D = districtById(start.district);
  const terrain = await loadDistrict(D);
  const weather = wx.weatherFor(wx.normalizeConditions(start.conditions), start.seed, 'autumn', D.kind === 'winter');
  $('menu').hidden = true;
  $('valley').hidden = false;
  await new Promise((r) => requestAnimationFrame(r));
  let field: ReturnType<typeof runField> | null = null;
  let coop: import('./game/coop').Coop | null = null;
  const v = new Valley($<HTMLCanvasElement>('view'), {
    tier: save.settings.quality,
    seed: D.seed,
    terrain,
    water: D.lake,
    look: D.look,
    lighting: weather.night ? 'night' : D.kind === 'winter' || weather.sky !== 'clear' ? 'day' : 'dawn',
    sky: weather.sky,
    onExit: leaveValley,
    statsHidden: true,
    hint: hintText('Click to look · {KeyW} {KeyA} {KeyS} {KeyD} or arrows: walk · right mouse or {scope}: spotting scope · wheel: zoom · P or click: mark · 1–9: calls', bindings(save.settings.keys)),
    scopeKey: bindings(save.settings.keys).scope,
    scopeToggle: save.settings.scopeToggle,
    onPrimary: (down) => coop?.primary(down),
    onFrame: (dt) => {
      field?.frame(dt);
      coop?.frame(dt);
    },
  });
  applyComfort(v);
  valley = v;
  inContract = true;
  field = runField(v, { seed: start.seed, plan: { ...D.herd, inView: true }, hour: weather.night ? weather.hour : 6.5, lake: D.lake, wild: D.wild, weather, puppet: true });
  // The spotter starts a few steps to the shooter's right, so each can see the other.
  const f0 = v.aimDir();
  const l0 = Math.hypot(f0.x, f0.z) || 1;
  v.moveTo(v.eye.x - (f0.z / l0) * 4, v.eye.z + (f0.x / l0) * 4);
  coop = coopMod.runCoopSpotter(v, field, link, start, weather, () => {
    $('coop-status').textContent = 'The host has left the outing.';
    leaveValley();
  });
  (window as Window & { __ridgewatchCoop?: unknown }).__ridgewatchCoop = coop;
  endQuiz = () => {
    coop?.dispose();
    link.close();
    field?.dispose();
    (window as Window & { __ridgewatchCoop?: unknown }).__ridgewatchCoop = undefined;
  };
  $('valley-loading').hidden = true;
  v.start();
}

// Co-op pairing (plan part 6.1): two codes swapped by hand or by QR code, as in Sixth Sky. No server.
async function qrInto(img: HTMLImageElement, text: string): Promise<void> {
  const { default: qrcode } = await import('qrcode-generator');
  const q = qrcode(0, 'L');
  q.addData(text);
  q.make();
  img.src = q.createDataURL(2, 6);
  img.hidden = false;
}
let coopLink: import('./net/peer').PeerLink | null = null;
const coopStatus = (t: string) => ($('coop-status').textContent = t);
/** Both sides say hello with their version: two different builds would grow two different valleys. */
function coopHello(link: import('./net/peer').PeerLink, onMatch: () => void): void {
  link.onMessage = (m) => {
    if (m.t !== 'hello') return;
    if (m.build !== APP_VERSION) {
      coopStatus(`Your friend runs v${m.build} and you run v${APP_VERSION}: both need the same version (reload to update).`);
      link.close();
      return;
    }
    onMatch();
  };
}
$('coop-host').addEventListener('click', async () => {
  coopLink?.close();
  $('coop-join-box').hidden = true;
  $('coop-host-box').hidden = false;
  coopStatus('Making the invite…');
  try {
    const { PeerLink } = await import('./net/peer');
    const { link, code } = await PeerLink.host();
    coopLink = link;
    $<HTMLTextAreaElement>('coop-host-code').value = code;
    await qrInto($<HTMLImageElement>('coop-host-qr'), code);
    coopStatus('Waiting for the reply code.');
    link.onState = (st) => {
      if (st === 'open') {
        coopStatus('Connected. Checking versions…');
        link.send({ t: 'hello', build: APP_VERSION });
      } else if (st === 'closed' && !inContract) coopStatus('The link closed.');
    };
    coopHello(link, () => {
      coopStatus('Connected: the outing starts.');
      void enterHunt(undefined, undefined, { coop: link });
    });
  } catch {
    coopStatus('This browser cannot make a peer-to-peer link (WebRTC).');
  }
});
$('coop-connect').addEventListener('click', async () => {
  if (!coopLink) return;
  const ok = await coopLink.accept($<HTMLInputElement>('coop-host-reply').value.trim()).catch(() => false);
  coopStatus(ok ? 'Connecting…' : 'That is not a reply code. Ask your friend for the code their screen shows after "Make my reply".');
});
$('coop-join').addEventListener('click', () => {
  coopLink?.close();
  $('coop-host-box').hidden = true;
  $('coop-join-box').hidden = false;
  coopStatus('');
});
$('coop-make-reply').addEventListener('click', async () => {
  coopLink?.close();
  coopStatus('Making the reply…');
  try {
    const { PeerLink } = await import('./net/peer');
    const r = await PeerLink.join($<HTMLInputElement>('coop-join-code').value.trim());
    if (!r) {
      coopStatus('That is not an invite code. Ask the host for the code their screen shows after "Host".');
      return;
    }
    coopLink = r.link;
    $<HTMLTextAreaElement>('coop-join-reply').value = r.code;
    await qrInto($<HTMLImageElement>('coop-join-qr'), r.code);
    coopStatus('Send the reply code to the host. The outing starts when they connect.');
    const link = r.link;
    link.onState = (st) => {
      if (st === 'open') {
        coopStatus('Connected. Checking versions…');
        link.send({ t: 'hello', build: APP_VERSION });
      } else if (st === 'closed' && !inContract) coopStatus('The link closed.');
    };
    coopHello(link, () => {
      coopStatus('Connected: waiting for the host to start the outing.');
      link.onMessage = (m) => {
        if (m.t === 'start') void enterSpot(link, m.s);
      };
    });
  } catch {
    coopStatus('This browser cannot make a peer-to-peer link (WebRTC).');
  }
});
$('hunt-btn').addEventListener('click', () => void enterHunt());
// Quest mode (plan part 6.4): offered only where the browser can start a VR session. The session must be
// requested inside the click, before anything loads.
const xrSystem = (navigator as Navigator & { xr?: XRSystem }).xr;
void xrSystem
  ?.isSessionSupported('immersive-vr')
  .then((ok) => {
    $('vr-btn').hidden = !ok;
    $('vr-note').hidden = !ok;
  })
  .catch(() => {});
$('vr-btn').addEventListener('click', () => {
  if (!xrSystem) return;
  xrSystem
    .requestSession('immersive-vr', { optionalFeatures: ['local-floor'] })
    .then((session) => enterHunt(undefined, undefined, { vr: session }))
    .catch(() => {
      $('vr-note').hidden = false;
      $('vr-note').textContent = 'The headset did not start a VR session. Put it on, then try again.';
    });
});
$('observe-btn').addEventListener('click', () => void enterHunt(undefined, undefined, { observe: true }));
function renderJournal(): void {
  const j = save.journal;
  $('journal').textContent = j.photos
    ? `Field journal: ${j.classes.length} of ${ALL_CLASSES.length} kinds photographed (${j.classes.map(classLabel).join(', ')}); best outing ${j.best} animals; ${j.photos} photographs.`
    : 'Observation: walk the valley with a camera and no rifle. Each kind of animal you photograph goes into your field journal.';
}
renderJournal();
$('course-btn').addEventListener('click', () => void enterHunt(undefined, undefined, { course: true }));
// The valley for the practice hunt and the field course (plan parts 5.1–5.3).
const districtSelect = $<HTMLSelectElement>('district');
void import('./sim/district').then(({ DISTRICTS }) => {
  districtSelect.innerHTML = DISTRICTS.map((d) => `<option value="${d.id}">${d.name}</option>`).join('');
  districtSelect.value = save.settings.district;
  const blurb = () => ($('district-blurb').textContent = DISTRICTS.find((d) => d.id === districtSelect.value)?.blurb ?? '');
  blurb();
  districtSelect.addEventListener('change', () => {
    save.settings.district = districtSelect.value;
    store.write(save);
    blurb();
  });
});

// The weather and light for the practice hunt and the field course (plan part 5.7).
const conditionsSelect = $<HTMLSelectElement>('conditions');
void import('./sim/weather').then(({ CONDITIONS }) => {
  conditionsSelect.innerHTML = `${Object.entries(CONDITIONS).map(([k, label]) => `<option value="${k}">${label}</option>`).join('')}<option value="forecast">As forecast</option>`;
  conditionsSelect.value = save.settings.conditions;
  conditionsSelect.addEventListener('change', () => {
    save.settings.conditions = conditionsSelect.value as typeof save.settings.conditions;
    store.write(save);
  });
});

// Season mode (parts 3.1–3.2): the board, outings from the plan, the season's end in the Worker.
let backToBoard = false;
async function showBoard(): Promise<void> {
  const board = await import('./ui/board');
  board.wireBoard();
  if (!save.season) {
    save.season = newSeasonState(Date.now() % 1_000_003);
    store.write(save);
  }
  board.openBoard({
    get: () => save.season as SeasonState,
    set: (s) => {
      save.season = s;
      store.write(save);
    },
    goOut: (purpose) => {
      const s = save.season;
      if (!s) return;
      const c = purpose ? toolContract(s, purpose) : seasonContract(s);
      const sc = scenePlan(s);
      $('board').hidden = true;
      void enterHunt(c, { ...sc, dart: purpose ? { purpose, warm: isWarm(seasonOf(s.district), c.hour) } : undefined });
    },
    close: () => renderMenu(),
  });
}
$('season-open').addEventListener('click', () => void showBoard());
$('season-new').addEventListener('click', () => {
  const b = $<HTMLButtonElement>('season-new');
  if (b.dataset.sure !== '1') {
    b.dataset.sure = '1';
    b.textContent = 'Sure? This replaces your valley';
    return;
  }
  b.dataset.sure = '';
  b.textContent = 'Start a new valley';
  save.season = newSeasonState(Date.now() % 1_000_003);
  store.write(save);
  void showBoard();
});
function renderSeasonPanel(): void {
  const s = save.season;
  $('season-new').hidden = !s;
  $('season-open').textContent = s ? 'Open the season board' : 'Start season mode';
  if (s) {
    const last = s.history.at(-1);
    const names: Record<string, string> = { spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter' };
    $('season-summary').textContent = `${names[last?.season ?? 'autumn']}, year ${last?.year ?? 1} · Health ${last?.health ?? '–'} (${last?.rank ?? ''}) · outings ${s.outings} of 3${s.district.suspended ? ' · licence suspended' : ''}`;
  }
}

// Contracts (part 2.7): a briefing from the plan, then the day in the field, then the report.
let briefed: Contract | null = null;
let contractN = 0;
function showBriefing(daily?: Contract): void {
  const c = daily ?? makeContract(Date.now() % 1_000_003, contractN++);
  briefed = c;
  // The Daily Contract is the same for everyone today: no "another one".
  $('briefing-next').hidden = !!daily;
  $('briefing').hidden = false;
  $('briefing-title').textContent = c.title;
  $('briefing-text').textContent = c.briefing;
  $('briefing-orders').innerHTML = c.orders.map((o) => `<li>${o.label}</li>`).join('');
  $('briefing-orders').previousElementSibling!.textContent = `On the order (${allowance(c) === 1 ? 'one animal in total' : `up to ${allowance(c)} animals in total`}):`;
  $('briefing-rules').innerHTML = c.rules.map((r) => `<li>${r}</li>`).join('');
  $('briefing-time').textContent = `${c.minutes} minutes, from first light. Passing up a shot that isn't right scores as well as a clean cull.`;
}
$('contract-btn').addEventListener('click', () => showBriefing());
$('briefing-next').addEventListener('click', () => showBriefing());
// The Daily Contract (plan part 6.5): today's seed from the UTC date; the result is a code to share.
async function dailyMod() {
  return import('./sim/daily');
}
async function renderDaily(): Promise<void> {
  const d = await dailyMod().catch(() => null);
  if (!d) return;
  const today = d.dayOf(new Date());
  const rec = save.daily.find((r) => r.day === today);
  $('daily-status').textContent = rec
    ? `Today's Daily Contract (${d.dayLabel(today)}): ${rec.grade} ${rec.score}/100, ${rec.attempts === 1 ? 'one try' : `best of ${rec.attempts} tries`}. Share your code:`
    : `Today's Daily Contract (${d.dayLabel(today)}) is the same valley and order for everyone. Play it, then share the code. The day changes at midnight UTC.`;
  $('daily-mine').hidden = !rec;
  $('daily-code').textContent = rec?.code ?? '';
}
async function copyText(text: string, btn: HTMLElement): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    btn.textContent = 'Copied';
  } catch {
    btn.textContent = 'Select and copy';
  }
  setTimeout(() => (btn.textContent = 'Copy'), 2000);
}
$('daily-btn').addEventListener('click', async () => {
  const d = await dailyMod();
  showBriefing(d.dailyContract(d.dayOf(new Date())));
});
$('daily-copy').addEventListener('click', () => void copyText($('daily-code').textContent ?? '', $('daily-copy')));
$('report-daily-copy').addEventListener('click', () => void copyText($('report-daily-code').textContent ?? '', $('report-daily-copy')));
$('daily-compare').addEventListener('click', async () => {
  const d = await dailyMod();
  const friend = d.decodeDaily($<HTMLInputElement>('daily-code-in').value);
  const out = $('daily-compare-out');
  if (!friend) {
    out.textContent = 'That is not a Daily Contract code, or a character is wrong. Codes look like RWD-20261204-B77-1of1-STD-T1-K7Q2.';
    return;
  }
  const mine = save.daily.find((r) => r.day === friend.day);
  out.textContent = `${d.compareLine(friend, (mine && d.decodeDaily(mine.code)) || null)} Codes are checked for typos only: with no server, nothing stops an edited result.`;
});
void renderDaily();
$('briefing-start').addEventListener('click', () => {
  if (!briefed) return;
  $('briefing').hidden = true;
  void enterHunt(briefed);
});
function renderContracts(): void {
  $('contract-list').innerHTML = save.contracts
    .slice(0, 5)
    .map((c) => `<li><b>${c.grade}</b> ${c.title} · ${c.score}/100 · order ${c.filled} of ${c.allowed}${c.violations.length ? ` · ${c.violations.join(', ')}` : ''}</li>`)
    .join('');
}

// Academy (part 1.7): lessons 1–4, each starts the range with its own setup.
async function renderAcademy(): Promise<void> {
  // A module that cannot load (offline before it was cached, or the page is leaving) leaves the list as it is.
  const mods = await Promise.all([import('./sim/lessons'), import('./content/cardlessons')]).catch(() => null);
  if (!mods) return;
  const [{ LESSONS }, { CARD_LESSONS }] = mods;
  const done = (id: string) => (save.academy.includes(id) ? '<span class="done">✓</span>' : '');
  $('academy-list').innerHTML =
    LESSONS.map((l) => `<button data-lesson="${l.id}"><span>${l.title}<small>${l.summary}</small></span>${done(l.id)}</button>`).join('') +
    CARD_LESSONS.map((l) => `<button data-card="${l.id}"><span>${l.title}<small>${l.summary}</small></span>${done(l.id)}</button>`).join('');
}
$('academy-list').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-lesson],[data-card]');
  if (b?.dataset.lesson) void enterRange(b.dataset.lesson);
  else if (b?.dataset.card) void openCard(b.dataset.card);
});

// Card lessons (part 3.6): a few cards, then one question; a right answer completes the lesson.
async function openCard(id: string): Promise<void> {
  const { CARD_LESSONS } = await import('./content/cardlessons');
  const l = CARD_LESSONS.find((x) => x.id === id);
  if (!l) return;
  let step = 0;
  const show = () => {
    $('card-title').textContent = l.title;
    const quiz = step >= l.steps.length;
    $('card-step').textContent = quiz ? l.quiz.q : (l.steps[step] ?? '');
    $('card-progress').textContent = quiz ? 'One question' : `${step + 1} of ${l.steps.length}`;
    $('card-next').hidden = quiz;
    const qz = $('card-quiz');
    qz.hidden = !quiz;
    if (quiz) qz.innerHTML = l.quiz.options.map((o, i) => `<button data-a="${i}">${o}</button>`).join('') + '<p class="why" hidden></p>';
  };
  $('card').hidden = false;
  $('menu').hidden = true;
  show();
  $('card-next').onclick = () => {
    step++;
    show();
  };
  $('card-quiz').onclick = (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-a]');
    if (!b) return;
    const right = Number(b.dataset.a) === l.quiz.correct;
    b.classList.add(right ? 'right' : 'wrong');
    const why = $('card-quiz').querySelector<HTMLElement>('.why');
    if (why) {
      why.hidden = false;
      why.textContent = right ? `Right. ${l.quiz.why}` : 'Not quite: read the cards again, or try another answer.';
    }
    if (right && !save.academy.includes(l.id)) {
      save.academy.push(l.id);
      store.write(save);
      void renderAcademy();
    }
  };
}
$('card-close').addEventListener('click', () => {
  $('card').hidden = true;
  $('menu').hidden = false;
});

// Move a valley (part 3.6): the season as a QR code and link; bring one in from a link or code.
async function openMove(): Promise<void> {
  const [{ default: qrcode }, vc] = await Promise.all([import('qrcode-generator'), import('./core/valleycode')]);
  const panel = $('move-panel');
  panel.hidden = false;
  panel.scrollIntoView({ block: 'start' });
  const s = save.season;
  $('move-qr').hidden = !s;
  $('move-copy').hidden = !s;
  $('move-status').textContent = s ? '' : 'No valley yet on this device: start season mode, or bring one here.';
  if (s) {
    const link = vc.valleyLink(location.href, await vc.valleyToCode(s));
    const q = qrcode(0, 'L');
    q.addData(link);
    q.make();
    $<HTMLImageElement>('move-qr').src = q.createDataURL(3, 8);
    $('move-copy').onclick = async () => {
      try {
        await navigator.clipboard.writeText(link);
        $('move-status').textContent = 'Link copied.';
      } catch {
        $('move-status').textContent = link;
      }
    };
  }
}
async function importValley(text: string): Promise<void> {
  const vc = await import('./core/valleycode');
  const code = vc.valleyCodeFromText(text);
  const v = code ? await vc.codeToValley(code) : null;
  if (!v) {
    $('move-status').textContent = 'That is not a valley code, or it was cut short.';
    return;
  }
  save.season = v;
  store.write(save);
  $('move-status').textContent = 'Valley brought here.';
  renderMenu();
}
$('season-move').addEventListener('click', () => void openMove());
$('move-close').addEventListener('click', () => ($('move-panel').hidden = true));
$('move-import').addEventListener('click', () => void importValley($<HTMLInputElement>('move-input').value));
if (location.hash.includes('valley=')) {
  // A valley link was opened here: offer it (it replaces this device's valley only when the player confirms).
  void openMove().then(() => {
    $<HTMLInputElement>('move-input').value = location.href;
    $('move-status').textContent = 'A valley was shared with you: press "Bring it here" to replace the valley on this device.';
    history.replaceState(null, '', location.pathname + location.search);
  });
}
void renderAcademy();
window.addEventListener('appinstalled', () => void requestPersistentStorage());
// Name keys as the player's keyboard prints them (AZERTY, QWERTZ…): bindings stay physical.
void learnLayout().then(() => renderControls());
window.addEventListener('keydown', (e) => noteKey(e), { capture: true });

// Settings (part 1.6): assist tier, gyro aim, remappable keys.
const assistSelect = $<HTMLSelectElement>('assist');
assistSelect.value = save.settings.assist;
assistSelect.addEventListener('change', () => {
  save.settings.assist = assistSelect.value as SaveData['settings']['assist'];
  store.write(save);
});
// Language (plan part 6.6): the page is written in English; French is a translation layer over it.
const langSel = $<HTMLSelectElement>('lang');
langSel.value = save.settings.lang;
const applyLang = () => {
  setLang(save.settings.lang);
  $('lang-note').hidden = save.settings.lang === 'en';
};
langSel.addEventListener('change', () => {
  save.settings.lang = langSel.value === 'fr' ? 'fr' : 'en';
  store.write(save);
  applyLang();
});
applyLang();
const volumeIn = $<HTMLInputElement>('volume');
const showVolume = () => ($('volume-val').textContent = save.settings.volume > 0 ? `${save.settings.volume}%` : 'Sound off');
volumeIn.value = String(save.settings.volume);
showVolume();
volumeIn.addEventListener('input', () => {
  save.settings.volume = Math.round(Number(volumeIn.value));
  save.settings.sound = save.settings.volume > 0;
  showVolume();
});
volumeIn.addEventListener('change', () => store.write(save));
// Comfort and accessibility (plan part 7.4).
const PRESETS = {
  standard: { sway: 1, hold: 3, steady: false, vignette: false },
  comfortable: { sway: 0.5, hold: 6, steady: true, vignette: true },
} as const;
const vrMoveIn = $<HTMLSelectElement>('comfort-vrmove');
vrMoveIn.value = save.settings.comfort.vrMove;
vrMoveIn.addEventListener('change', () => {
  save.settings.comfort = { ...save.settings.comfort, vrMove: vrMoveIn.value === 'smooth' ? 'smooth' : 'teleport' };
  store.write(save);
});
const comfortTouch = $<HTMLSelectElement>('comfort-touch');
comfortTouch.value = save.settings.comfort.touch;
document.body.dataset.touch = save.settings.comfort.touch;
comfortTouch.addEventListener('change', () => {
  save.settings.comfort = { ...save.settings.comfort, touch: comfortTouch.value as typeof save.settings.comfort.touch };
  document.body.dataset.touch = save.settings.comfort.touch;
  store.write(save);
});
const comfortIn = { preset: $<HTMLSelectElement>('comfort-preset'), sway: $<HTMLInputElement>('comfort-sway'), hold: $<HTMLInputElement>('comfort-hold'), steady: $<HTMLInputElement>('comfort-steady'), contrast: $<HTMLInputElement>('comfort-contrast'), vignette: $<HTMLInputElement>('comfort-vignette') };
function showComfort(): void {
  const c = save.settings.comfort;
  comfortIn.sway.value = String(Math.round(c.sway * 100));
  comfortIn.hold.value = String(c.hold);
  comfortIn.steady.checked = save.settings.reducedMotion;
  comfortIn.contrast.checked = c.contrast;
  comfortIn.vignette.checked = c.vignette;
  $('comfort-sway-val').textContent = `${Math.round(c.sway * 100)}%`;
  $('comfort-hold-val').textContent = `${c.hold} s`;
  const match = (Object.keys(PRESETS) as Array<keyof typeof PRESETS>).find((k) => {
    const p = PRESETS[k];
    return p.sway === c.sway && p.hold === c.hold && p.steady === save.settings.reducedMotion && p.vignette === c.vignette;
  });
  comfortIn.preset.value = match ?? 'custom';
}
function readComfort(): void {
  save.settings.comfort = { ...save.settings.comfort, sway: Number(comfortIn.sway.value) / 100, hold: Number(comfortIn.hold.value), contrast: comfortIn.contrast.checked, vignette: comfortIn.vignette.checked };
  save.settings.reducedMotion = comfortIn.steady.checked;
  showComfort();
  store.write(save);
}
showComfort();
for (const el of [comfortIn.sway, comfortIn.hold]) el.addEventListener('input', readComfort);
for (const el of [comfortIn.steady, comfortIn.contrast, comfortIn.vignette]) el.addEventListener('change', readComfort);
comfortIn.preset.addEventListener('change', () => {
  const p = PRESETS[comfortIn.preset.value as keyof typeof PRESETS];
  if (!p) return;
  save.settings.comfort = { ...save.settings.comfort, sway: p.sway, hold: p.hold, vignette: p.vignette };
  save.settings.reducedMotion = p.steady;
  showComfort();
  store.write(save);
});
const captionsBox = $<HTMLInputElement>('captions-box');
captionsBox.checked = save.settings.captions;
captionsBox.addEventListener('change', () => {
  save.settings.captions = captionsBox.checked;
  store.write(save);
});
const scopeToggleBox = $<HTMLInputElement>('scope-toggle');
scopeToggleBox.checked = save.settings.scopeToggle;
scopeToggleBox.addEventListener('change', () => {
  save.settings.scopeToggle = scopeToggleBox.checked;
  store.write(save);
});
const gyroBox = $<HTMLInputElement>('gyro');
$('gyro-row').hidden = !matchMedia('(pointer: coarse)').matches;
gyroBox.checked = save.settings.gyro;
gyroBox.addEventListener('change', async () => {
  // iPhone asks for motion-sensor permission, and only from a tap.
  const DM = (window as Window & { DeviceMotionEvent?: { requestPermission?: () => Promise<string> } }).DeviceMotionEvent;
  if (gyroBox.checked && DM?.requestPermission) {
    try {
      if ((await DM.requestPermission()) !== 'granted') gyroBox.checked = false;
    } catch {
      gyroBox.checked = false;
    }
  }
  save.settings.gyro = gyroBox.checked;
  store.write(save);
});
let listening: string | null = null;
function renderControls(): void {
  const b = bindings(save.settings.keys);
  $('controls-table').innerHTML = ACTION_LIST.map((a) => `<tr><td>${ACTIONS[a].label}</td><td><button data-action="${a}" class="${listening === a ? 'listening' : ''}">${listening === a ? 'Press a key…' : keyLabel(b[a])}</button></td></tr>`).join('');
}
$('controls-table').addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-action]');
  if (!btn) return;
  listening = btn.dataset.action ?? null;
  renderControls();
});
window.addEventListener('keydown', (e) => {
  if (!listening || $('menu').hidden) return;
  e.preventDefault();
  if (e.code !== 'Escape') save.settings.keys = { ...rebind(bindings(save.settings.keys), listening as (typeof ACTION_LIST)[number], e.code) };
  listening = null;
  store.write(save);
  renderControls();
});
$('keys-reset').addEventListener('click', () => {
  save.settings.keys = {};
  store.write(save);
  renderControls();
});
renderControls();
$('valley-btn').addEventListener('click', () => void enterValley(false));
$('read-btn').addEventListener('click', () => void enterValley(true));

function benchInvited(): boolean {
  return standing(save.contracts, save.bench).invited;
}

function renderBench(): void {
  const st = standing(save.contracts, save.bench);
  $('bench-standing').textContent = st.why;
  $('bench-exposure').textContent = String(save.bench.exposure);
  $('bench-exposure-bar').style.width = `${save.bench.exposure}%`;
  const cases = save.bench.cases;
  const closed = Object.entries(cases).filter(([, c]) => c.status === 'closed').map(([id]) => id);
  const missing = save.season?.history.reduce((t, r) => t + r.missing, 0) ?? 0;
  const open = openCases({ invited: st.invited, clueFound: 'snare-1' in cases, missingAnimals: missing, closed });
  $('bench-cases').innerHTML = CASES.filter((c) => cases[c.id] || open.includes(c.id))
    .map((c) => {
      const r = cases[c.id];
      const status = r?.status === 'closed' ? `closed · evidence ${r.score}` : r?.status === 'failed' ? `reopened, harder (${r.attempts} tr${r.attempts === 1 ? 'y' : 'ies'})` : 'open';
      return `<li><span>${c.arc} ${c.n}: <b>${c.title}</b> <span class="st">${status}</span></span>${open.includes(c.id) ? `<button data-case="${c.id}">Case file</button>` : ''}</li>`;
    })
    .join('');
  if (!$('bench-cases').innerHTML && st.invited) $('bench-cases').innerHTML = '<li><span class="st">No case open yet. Keep your eyes on the game trails, and on your collared groups.</span></li>';
}
let briefedCase: string | null = null;
$('bench-cases').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-case]');
  const def = b?.dataset.case ? caseById(b.dataset.case) : undefined;
  if (!def) return;
  briefedCase = def.id;
  $('case-brief').hidden = false;
  $('case-title').textContent = `${def.arc} ${def.n}: ${def.title}`;
  $('case-text').textContent = def.briefing;
  $('case-teaches').textContent = `The Bench: ${def.teaches}`;
});
$('case-cancel').addEventListener('click', () => ($('case-brief').hidden = true));
$('case-start').addEventListener('click', () => {
  if (!briefedCase || benchPaused(save.bench.exposure)) return;
  $('case-brief').hidden = true;
  void enterCase(briefedCase);
});

// A Quiet Bench case (Phase 4): the case scene in Pine Ridge, the rifle with the safety lock, the debrief.
async function enterCase(id: string): Promise<void> {
  const def = caseById(id);
  if (!def) return;
  $('valley-loading').hidden = false;
  const [{ Valley }, { loadDistrict }, { districtById }, { runField }, hunt, cf, { lookout }, wx] = await Promise.all([import('./render/valley'), import('./game/district'), import('./sim/district'), import('./game/field'), import('./game/hunt'), import('./game/casefield'), import('./sim/terrain'), import('./sim/weather')]);
  // Arcs 2 and 3 play in the other valleys, some of them at night with the thermal optic (plan parts 5.8–5.9).
  const D = districtById(def.district ?? 'pine-ridge');
  const terrain = await loadDistrict(D);
  const look = lookout(terrain);
  const origin = cf.caseOrigin(terrain, look, D.lake);
  const weather = def.night ? wx.makeWeather('clear', true, D.kind === 'winter' ? -10 : 4) : wx.makeWeather('clear', false, D.kind === 'winter' ? -6 : 9);
  $('menu').hidden = true;
  $('valley').hidden = false;
  await new Promise((r) => requestAnimationFrame(r));
  let field: ReturnType<typeof runField> | null = null;
  let h: ReturnType<typeof hunt.runHunt> | null = null;
  let k: ReturnType<typeof cf.runCase> | null = null;
  const yaw = Math.atan2(-(origin.x - look.x), -(origin.z - look.z));
  const v = new Valley($<HTMLCanvasElement>('view'), {
    tier: save.settings.quality,
    seed: D.seed,
    terrain,
    water: D.lake,
    look: D.look,
    lighting: def.night ? 'night' : D.kind === 'winter' ? 'day' : 'dawn',
    onExit: leaveValley,
    statsHidden: true,
    start: { x: look.x, z: look.z, eye: 1.7, yaw },
    hint: hintText(`${hunt.HUNT_HINT} · {KeyP}: photo · {KeyU}: tag round · {KeyK}: signal · {KeyT}: watch`, bindings(save.settings.keys)),
    scopeKey: bindings(save.settings.keys).scope,
    scopeToggle: save.settings.scopeToggle,
    onPrimary: (down) => h?.trigger(down),
    onFrame: (dt) => {
      if (k?.ended) return;
      field?.frame(dt);
      h?.frame(dt);
      k?.frame(dt);
    },
  });
  applyComfort(v);
  valley = v;
  inContract = true;
  const record = save.bench.cases[id];
  field = runField(v, { seed: 7 + id.length, plan: { deerGroups: 0, boarGroups: 0, solitary: 0 }, hour: def.night ? 23 : 7, lake: D.lake, posture: () => h?.posture ?? 1 });
  k = cf.runCase(v, field, () => h, {
    def,
    origin,
    harder: record?.status === 'failed' ? record.attempts : 0,
    exposure: save.bench.exposure,
    onEnd: (d) => {
      const prev = save.bench.cases[id];
      save.bench.exposure = d.exposureAfter;
      save.bench.cases[id] = { status: d.outcome === 'closed' ? 'closed' : 'failed', score: Math.max(prev?.score ?? 0, d.score), attempts: (prev?.attempts ?? 0) + 1 };
      store.write(save);
    },
    onMenu: leaveValley,
  });
  h = hunt.runHunt(v, field, { rifle: save.settings.rifle, assist: save.settings.assist, sound: save.settings.sound, volume: save.settings.volume, comfort: save.settings.comfort, captions: save.settings.captions, keys: save.settings.keys, caseHooks: k.hooks, place: D.name, weather });
  if (def.night) h.say('Night: the scope is a thermal optic. People and animals show white; nobody is ever a target.');
  endQuiz = () => {
    if (k && !k.ended) k.end();
    k?.dispose();
    h?.dispose();
    field?.dispose();
  };
  $('valley-loading').hidden = true;
  v.start();
}

function renderMenu(): void {
  renderContracts();
  renderBench();
  renderSeasonPanel();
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

// Open beta (plan part 7.1): feedback is a GitHub issue the player writes; the stats file is theirs to attach.
const REPO = 'alma92350/RidgeWatch';
const platform = (): 'pc' | 'phone' | 'vr' => (/OculusBrowser|Quest/.test(navigator.userAgent) ? 'vr' : matchMedia('(pointer: coarse)').matches ? 'phone' : 'pc');
async function renderBeta(): Promise<void> {
  const { feedbackUrl } = await import('./core/betastats');
  $<HTMLAnchorElement>('feedback').href = feedbackUrl(REPO, APP_VERSION, platform(), save.settings.quality);
  $<HTMLAnchorElement>('bug-report').href = `https://github.com/${REPO}/issues/new?template=bug.yml&version=${encodeURIComponent(APP_VERSION)}`;
}
void renderBeta();
$('beta-stats').addEventListener('click', async () => {
  const { betaStats } = await import('./core/betastats');
  download(`ridgewatch-stats-${APP_VERSION}.json`, JSON.stringify(betaStats(save, APP_VERSION, platform()), null, 2));
});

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
