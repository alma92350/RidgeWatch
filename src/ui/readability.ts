import type * as THREE from 'three';
import { buildAnimal } from '../render/animals';
import type { Valley } from '../render/valley';
import type { Tier } from '../render/tiers';
import { AGE_LABELS, findSpot, makeTrials, score, sexCorrect, type AnimalSpec, type Answer } from '../sim/readability';
import { Rng } from '../sim/rng';

/**
 * The readability test (spike B, part 0.3): 12 greybox animals, one at a time, 400 m away through a fixed 12×
 * scope at dawn. The tester names species, sex and age for each; no feedback until the end (so the test
 * measures reading, not learning). Results stay on the device: the tester downloads or copies them.
 */
export const DISTANCE_M = 400;
/** The PRD's test condition; 20× is offered as a second condition to learn what people need. */
export const MAGS = [12, 20] as const;

export interface ReadabilityOptions {
  seed: number;
  tester: string;
  tier: Tier;
  appVersion: string;
  /** Fixed magnification for this test (12 by default). */
  mag?: number;
  onExit: () => void;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const SPECIES = { deer: 'Deer', boar: 'Boar' } as const;
const SEX = { f: 'Female', m: 'Male', unknown: "Can't tell" } as const;

export function runReadability(valley: Valley, o: ReadabilityOptions): () => void {
  const MAG = o.mag ?? 12;
  const trials = makeTrials(o.seed);
  const rng = Rng.stream(o.seed, 'placement');
  const answers: Answer[] = [];
  const eye = valley.eye;
  const baseYaw = valley.yawAngle;
  const restoreEye = valley.treeField.clearNear(eye.x, eye.z, 30);
  let restoreSpot: (() => void) | null = null;
  let mesh: THREE.Mesh | null = null;
  let shownAt = 0;
  let pick: Partial<Answer> = {};
  const listeners: Array<() => void> = [];
  const on = (el: HTMLElement, type: string, fn: (e: Event) => void) => {
    el.addEventListener(type, fn);
    listeners.push(() => el.removeEventListener(type, fn));
  };

  $('valley').classList.add('quiz');
  $('quiz').hidden = false;
  $('quiz-results').hidden = true;

  function show(i: number): void {
    const t = trials[i] as AnimalSpec;
    if (mesh) valley.remove(mesh);
    restoreSpot?.();
    const trees = valley.treeField;
    const spot =
      findSpot(valley.terrainModel, eye, baseYaw + rng.range(-0.4, 0.4), DISTANCE_M, rng, (a, b) => trees.blocksLine(a, b)) ??
      findSpot(valley.terrainModel, eye, baseYaw, DISTANCE_M, rng) ?? { x: eye.x, y: valley.terrainModel.heightAt(eye.x, eye.z - DISTANCE_M), z: eye.z - DISTANCE_M, bearing: 0 };
    restoreSpot = trees.clearNear(spot.x, spot.z, 8);
    mesh = buildAnimal(t);
    mesh.position.set(spot.x, spot.y, spot.z);
    // The model faces +X; rotation.y = θ points it along (cos θ, −sin θ), which is across the line of sight
    // when θ is the bearing. Broadside: across it (either way); quartering: 45° off it.
    const side = rng.next() < 0.5 ? 1 : -1;
    const across = spot.bearing + (side < 0 ? Math.PI : 0);
    mesh.rotation.y = across + (t.facing === 'quartering' ? side * (Math.PI / 4) : rng.range(-0.2, 0.2));
    valley.add(mesh);
    // Near the centre of the lens, but not dead centre.
    const half = (valley.scopeFovDeg * Math.PI) / 360;
    // Off the crosshair posts, so the reticle never covers the animal: a quarter to half of the lens radius out.
    const sign = () => (rng.next() < 0.5 ? -1 : 1);
    valley.aimAt(spot.x, spot.y + 0.6, spot.z, sign() * rng.range(0.15, 0.32) * half, sign() * rng.range(0.1, 0.25) * half);
    valley.setScope(true, MAG);
    pick = {};
    document.querySelectorAll<HTMLButtonElement>('#quiz [data-v]').forEach((b) => b.classList.remove('on'));
    $<HTMLButtonElement>('quiz-next').disabled = true;
    $('quiz-head').textContent = `Animal ${i + 1} of ${trials.length} · ${DISTANCE_M} m · ${MAG}×`;
    shownAt = performance.now();
  }

  document.querySelectorAll<HTMLButtonElement>('#quiz [data-v]').forEach((b) =>
    on(b, 'click', () => {
      const q = b.closest<HTMLElement>('[data-q]')?.dataset.q as keyof Answer;
      document.querySelectorAll<HTMLButtonElement>(`#quiz [data-q="${q}"] [data-v]`).forEach((x) => x.classList.toggle('on', x === b));
      (pick as Record<string, string>)[q] = b.dataset.v ?? '';
      $<HTMLButtonElement>('quiz-next').disabled = !(pick.species && pick.sex && pick.age);
    }),
  );

  on($('quiz-next'), 'click', () => {
    if (!(pick.species && pick.sex && pick.age)) return;
    answers.push({ species: pick.species, sex: pick.sex, age: pick.age, ms: Math.round(performance.now() - shownAt) });
    if (answers.length < trials.length) show(answers.length);
    else finish();
  });

  function finish(): void {
    if (mesh) valley.remove(mesh);
    valley.setScope(false);
    $('quiz').hidden = true;
    const s = score(trials, answers);
    const rows = trials
      .map((t, i) => {
        const a = answers[i] as Answer;
        const ok = (v: boolean) => (v ? '✓' : '✗');
        return `<tr><td>${i + 1}</td><td>${SPECIES[t.species]} · ${t.age === 'young' ? 'young' : SEX[t.sex].toLowerCase()} · ${AGE_LABELS[t.age].toLowerCase()}</td><td>${SPECIES[a.species]} · ${SEX[a.sex].toLowerCase()} · ${AGE_LABELS[a.age].toLowerCase()}</td><td>${ok(a.species === t.species)}${ok(sexCorrect(t, a))}${ok(a.age === t.age)}</td></tr>`;
      })
      .join('');
    $('quiz-score').innerHTML = `Species <b>${s.species}%</b> · Sex <b>${s.sex}%</b> · Both <b>${s.speciesAndSex}%</b> · Age <b>${s.age}%</b> · ${(s.medianMs / 1000).toFixed(1)} s per animal`;
    $('quiz-table').innerHTML = `<tr><th>#</th><th>It was</th><th>You said</th><th>Species, sex, age</th></tr>${rows}`;
    $('quiz-results').hidden = false;
    const result = {
      tag: 'ridgewatch-readability',
      format: 1,
      app: o.appVersion,
      date: new Date().toISOString(),
      tester: o.tester.slice(0, 30),
      tier: o.tier,
      screen: { w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio, touch: matchMedia('(pointer: coarse)').matches },
      distanceM: DISTANCE_M,
      magnification: MAG,
      seed: o.seed,
      scores: s,
      trials: trials.map((t, i) => ({ ...t, answer: answers[i] })),
    };
    const summary = `Ridgewatch readability v${o.appVersion} (${MAG}×, ${o.tier}, ${window.innerWidth}×${window.innerHeight}): species ${s.species}%, sex ${s.sex}%, both ${s.speciesAndSex}%, age ${s.age}%, ${(s.medianMs / 1000).toFixed(1)} s each, seed ${o.seed}`;
    on($('quiz-download'), 'click', () => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `ridgewatch-readability-${result.date.slice(0, 10)}${o.tester ? `-${o.tester.replace(/[^\w-]+/g, '_')}` : ''}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    on($('quiz-copy'), 'click', () => {
      void navigator.clipboard?.writeText(summary).then(
        () => ($('quiz-copy').textContent = 'Copied'),
        () => ($('quiz-copy').textContent = 'Copy failed'),
      );
    });
    on($('quiz-menu'), 'click', () => o.onExit());
    (window as Window & { __ridgewatchReadability?: unknown }).__ridgewatchReadability = result;
  }

  show(0);

  // Debug hooks for tests and the art pass: answer from a script, or line every class up close to the camera.
  const lineup: THREE.Mesh[] = [];
  (window as Window & { __ridgewatchQuiz?: unknown }).__ridgewatchQuiz = {
    trials,
    answer: (a: Omit<Answer, 'ms'>) => {
      pick = { ...a };
      $<HTMLButtonElement>('quiz-next').disabled = false;
      $('quiz-next').click();
    },
    lineup: (distance = 14) => {
      if (mesh) valley.remove(mesh);
      const specs = [...trials].sort((p, q) => (p.species + p.sex + p.age).localeCompare(q.species + q.sex + q.age));
      const yaw = valley.yawAngle;
      specs.forEach((t, i) => {
        const m = buildAnimal({ ...t, pose: 'standing', facing: 'broadside' });
        const across = (i - (specs.length - 1) / 2) * 2.2;
        const x = eye.x - Math.sin(yaw) * distance + Math.cos(yaw) * across;
        const z = eye.z - Math.cos(yaw) * distance - Math.sin(yaw) * across;
        m.position.set(x, valley.terrainModel.heightAt(x, z), z);
        m.rotation.y = yaw + Math.PI;
        valley.add(m);
        lineup.push(m);
      });
      valley.treeField.clearNear(eye.x - Math.sin(yaw) * distance, eye.z - Math.cos(yaw) * distance, 25);
      const cx = eye.x - Math.sin(yaw) * distance;
      const cz = eye.z - Math.cos(yaw) * distance;
      valley.setScope(false);
      valley.aimAt(cx, valley.terrainModel.heightAt(cx, cz) + 0.6, cz);
      $('quiz').hidden = true;
    },
  };

  return () => {
    lineup.forEach((m) => valley.remove(m));
    listeners.forEach((f) => f());
    if (mesh) valley.remove(mesh);
    restoreSpot?.();
    restoreEye();
    $('valley').classList.remove('quiz');
    $('quiz').hidden = true;
    $('quiz-results').hidden = true;
    $('quiz-copy').textContent = 'Copy summary';
  };
}
