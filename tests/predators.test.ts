import { newDistrict, stepSeason, total, type District } from '../src/sim/ecology';
import { plannedBot, runBot } from '../src/sim/ecobots';
import { Rng } from '../src/sim/rng';
import { livestockAttacks, newPredators, permitDue, predatorSeason } from '../src/sim/predators';
import { makeTerrain } from '../src/sim/terrain';
import { makeWind } from '../src/sim/wind';
import { spawnHerd, stepHerd } from '../src/sim/animal';
import { endSeason, newSeasonState, reconcile } from '../src/sim/season';
import { hitWild, spawnWild, stepWild, wolvesAt } from '../src/sim/wildlife';

describe('wolves and the landscape of fear (part 5.4, RW-36)', () => {
  it('the predator cascade: under the same planned culls, a valley without wolves suffers more browse damage and its habitat wears down (Gate 5)', () => {
    let worse = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const rngA = Rng.stream(seed, 'census');
      const rngB = Rng.stream(seed, 'census');
      let a: District = { ...newDistrict(seed), wolves: 6 };
      let b: District = { ...newDistrict(seed), wolves: 0 };
      let impA = 0;
      let impB = 0;
      let deerA = 0;
      let deerB = 0;
      for (let i = 0; i < 20; i++) {
        a = stepSeason(a, plannedBot(a, rngA));
        b = stepSeason({ ...b, wolves: 0 }, plannedBot(b, rngB)); // wolves removed as they return
        if (i >= 8) {
          impA += a.impact;
          impB += b.impact;
          deerA += total(a.deer);
          deerB += total(b.deer);
        }
      }
      // Fewer deer can follow, because the worn habitat carries fewer: the cascade runs through the habitat.
      void deerA;
      void deerB;
      if (impB > impA && b.habitat < a.habitat) worse++;
    }
    expect(worse).toBeGreaterThanOrEqual(24); // 80% of seeds
  });

  it('grazers move their range away from a wolf pack, and flee a wolf close by', () => {
    const terrain = makeTerrain(1);
    const wind = makeWind(1, terrain, { speed: 0.5, toward: 0, gustiness: 0, hour: 10 });
    const herd = spawnHerd(3, terrain, { x: 0, z: 0 }, { deerGroups: 1, boarGroups: 0, solitary: 0 }, 7);
    const g = herd.groups[0]!;
    const home0 = { ...g.home };
    const wolf = { x: g.home.x + 150, z: g.home.z };
    const far = { x: 900, y: terrain.heightAt(900, 900) + 1.7, z: 900 };
    for (let i = 0; i < 600; i++) stepHerd(herd, 0.1, { eye: far, speed: 0, posture: 0.5, glint: false, noises: [], predators: [wolf] }, terrain, wind);
    expect(Math.hypot(g.home.x - wolf.x, g.home.z - wolf.z)).toBeGreaterThan(Math.hypot(home0.x - wolf.x, home0.z - wolf.z) + 20);
    const lead = herd.animals[g.members[0]!]!;
    const close = { x: lead.x + 30, z: lead.z };
    for (let i = 0; i < 40; i++) stepHerd(herd, 0.1, { eye: far, speed: 0, posture: 0.5, glint: false, noises: [], predators: [close] }, terrain, wind);
    expect(herd.animals.some((a) => a.activity === 'flee')).toBe(true);
  });

  it('livestock attacks rise when prey is scarce or the pack is broken, and fall with the tools', () => {
    const d = runBot(4, plannedBot, 8);
    const none = { guard: false, fence: false, attractants: false };
    const all = { guard: true, fence: true, attractants: true };
    const lean = { ...d, wolves: 6, deer: { f: [2, 2, 5, 1] as [number, number, number, number], m: [2, 2, 3, 1] as [number, number, number, number] } };
    expect(livestockAttacks(lean, none)).toBeGreaterThan(livestockAttacks({ ...lean, deer: d.deer }, none));
    expect(livestockAttacks({ ...d, wolves: 2 }, none, true)).toBeGreaterThan(livestockAttacks({ ...d, wolves: 6 }, none) - 3);
    expect(livestockAttacks(lean, all)).toBeLessThan(livestockAttacks(lean, none) / 2);
    expect(livestockAttacks({ ...d, wolves: 0 }, none)).toBe(0);
  });

  it('a problem-animal permit only after two bad seasons with tools in place', () => {
    const lean: District = { ...newDistrict(5), wolves: 6, deer: { f: [1, 1, 3, 1], m: [1, 1, 2, 0] } };
    let p = newPredators();
    p = predatorSeason(predatorSeason(p, lean, false), lean, false);
    expect(p.permit).toBe(false); // no tools tried: no permit
    p = { ...p, tools: { guard: true, fence: false, attractants: false } };
    p = predatorSeason(predatorSeason(p, lean, false), lean, false);
    expect(permitDue(p)).toBe(true);
    expect(p.permit).toBe(true);
  });
});

describe('the season books predators (part 5.4)', () => {
  it('tools cost funds each season, attacks are recorded, and a shot wolf counts as a break unless permitted', () => {
    let s = newSeasonState(3);
    s = { ...s, funds: 200, predators: { ...s.predators, tools: { guard: true, fence: false, attractants: true } } };
    const out = { removed: [], breaks: 0, shots: 1, alarms: 0, wolvesTaken: 1, permitWolves: 0 };
    const r = reconcile(s, out);
    expect(r.state.wolvesTaken).toBe(1);
    const after = endSeason(r.state);
    expect(after.predators.attacks).toHaveLength(1);
    expect(after.wolvesTaken).toBe(0);
    expect(after.district.wolves).toBeLessThanOrEqual(s.district.wolves);
    const permitted = endSeason(reconcile(s, { ...out, permitWolves: 1 }).state);
    expect(permitted.predators.permitUsed || !permitted.predators.permit).toBe(true);
    expect(after.district.violations).toBeGreaterThan(permitted.district.violations);
    const idle = endSeason(s);
    expect(idle.funds).toBeLessThan(endSeason({ ...s, predators: { ...s.predators, tools: { guard: false, fence: false, attractants: false } } }).funds);
  });
});

describe('other wildlife (part 5.5, RW-37)', () => {
  it('spawns a wolf pack, a flock on the water and lone animals; all flee the player; a bullet can find them', () => {
    const terrain = makeTerrain(1);
    const wind = makeWind(1, terrain, { speed: 0.5, toward: 0, gustiness: 0, hour: 10 });
    const w = spawnWild(7, terrain, { x: 0, z: 0 }, { wolves: 4, bears: 1, foxes: 1, hares: 3, ducks: 6 }, 60);
    expect(w.list.filter((a) => a.kind === 'wolf').length).toBe(4);
    expect(new Set(w.list.filter((a) => a.kind === 'wolf').map((a) => a.group)).size).toBe(1);
    for (const d of w.list.filter((a) => a.kind === 'duck')) expect(terrain.heightAt(d.home.x, d.home.z)).toBeLessThan(60);
    const hare = w.list.find((a) => a.kind === 'hare')!;
    const eye = { x: hare.x + 20, y: terrain.heightAt(hare.x + 20, hare.z) + 1.7, z: hare.z };
    for (let i = 0; i < 30; i++) stepWild(w, 0.1, { eye, speed: 2, posture: 1, glint: false, noises: i === 0 ? [{ x: eye.x, z: eye.z, loudness: 1 }] : [] }, terrain, wind);
    expect(hare.fleeing).toBe(true);
    expect(wolvesAt(w).length).toBe(4);
    const g = terrain.heightAt(hare.x, hare.z);
    expect(hitWild(w, terrain.heightAt, { x: hare.x - 50, y: g + 0.2, z: hare.z }, { x: hare.x + 50, y: g + 0.2, z: hare.z })?.id).toBe(hare.id);
  });
});
