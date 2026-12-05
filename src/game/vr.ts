/**
 * Quest mode glue (plan part 6.4; RW-16): each frame, the two controllers become hunt controls, the player's
 * own body becomes the stance and the rest, and the HUD's lines go onto the wrist panel. The rifle itself
 * follows the hands in render/xr.ts. The left hand at the eyes raises the binoculars; a click on the left stick
 * switches teleporting and walking; new lines in the hunt's log show as a caption in the view.
 */
import type { Valley } from '../render/valley';
import { XrPadReader, restFor, stanceFromHead, type VrMove } from '../ui/xrpad';

export interface VrHunt {
  trigger(down: boolean): void;
  setBreath(v: boolean): void;
  control(a: 'context' | 'dog' | 'dialUp' | 'dialDown' | 'dialLeft' | 'dialRight' | 'dialZero'): void;
  setPosition(stance: 'standing' | 'kneeling' | 'sitting' | 'prone', support: 'none' | 'tree' | 'pack'): void;
  binoculars(on: boolean): void;
}

export interface VrGlue {
  /** Before the hunt's own frame. */
  frame(dt: number): void;
  /** A round left the muzzle: the right controller kicks. */
  fired(): void;
  /** Tests: what the headset sees of the player. */
  state(): { live: number; eye: { x: number; y: number; z: number }; headAbove: number; forendAbove: number; scoped: boolean; binoculars: boolean; move: VrMove; card: VrMove | null; caption: boolean; walking: number } | null;
}

const text = (id: string) => document.getElementById(id)?.textContent?.trim() ?? '';
/** The newest line of each log (the instructor and spotter's, and the hunt's own). */
const firstLines = () => ['coop-log', 'range-log'].map((id) => document.querySelector(`#${id} li`)?.textContent?.trim() ?? '');

export function runVr(valley: Valley, hunt: VrHunt, o: { move?: VrMove; onMove?: (m: VrMove) => void } = {}): VrGlue {
  const reader = new XrPadReader();
  let trig = false;
  let panelT = 0;
  let move: VrMove = o.move ?? 'teleport';
  let binos = false;
  let lastLines = firstLines();
  valley.vr?.showCard(move);
  return {
    frame(dt) {
      const xr = valley.vr;
      if (!xr) return;
      const pads = xr.pads();
      const c = reader.read(pads.left, pads.right, move);
      if (c.moveToggle) {
        move = move === 'teleport' ? 'smooth' : 'teleport';
        o.onMove?.(move);
        xr.setCaption(move === 'smooth' ? 'Walking: the left stick walks where you look. Push lightly to creep without a sound.' : 'Teleport: push the left stick forward, aim, and release.');
        if (xr.cardShown) xr.showCard(move);
      }
      // The binoculars come up with the left hand at the eyes (render/xr.ts), and the hunt glasses with them.
      if (xr.binocularsUp !== binos) {
        binos = xr.binocularsUp;
        hunt.binoculars(binos);
      }
      if (c.trigger !== trig) {
        trig = c.trigger;
        hunt.trigger(trig);
      }
      hunt.setBreath(c.breath);
      if (c.zoom !== 0) valley.zoomBy(c.zoom * dt * 4);
      valley.xrInput = { teleportAim: c.teleportAim, teleport: c.teleport || valley.xrInput.teleport, turn: c.turn || valley.xrInput.turn, move: c.move };
      if (c.context) hunt.control('context');
      if (c.dog) hunt.control('dog');
      if (c.dialUp) hunt.control('dialUp');
      if (c.dialDown) hunt.control('dialDown');
      if (c.dialLeft) hunt.control('dialLeft');
      if (c.dialRight) hunt.control('dialRight');
      if (c.dialZero) hunt.control('dialZero');
      // The body is the controller: head height sets the stance, the fore-end on a trunk or the ground the rest.
      const stance = stanceFromHead(xr.headAboveGround);
      const f = xr.forend();
      hunt.setPosition(stance, restFor(stance, f.above, valley.treeField.countNear(f.p.x, f.p.z, 0.7) > 0));
      panelT += dt;
      if (panelT >= 0.25) {
        panelT = 0;
        const log = [...document.querySelectorAll('#coop-log li, #range-log li')].slice(0, 2).map((li) => li.textContent?.trim() ?? '');
        // A new line in the log (the instructor, the spotter, the hunt): a caption, since the panel hides while aiming.
        const lines = firstLines();
        lines.forEach((l, i) => {
          if (l && l !== lastLines[i]) xr.setCaption(l);
        });
        lastLines = lines;
        xr.setPanel([text('range-rifle'), text('range-dial'), text('range-body'), text('hunt-check'), ...log].filter(Boolean));
      }
    },
    state() {
      const xr = valley.vr;
      if (!xr) return null;
      return { live: xr.live, eye: { x: xr.eyeLocal.x, y: xr.eyeLocal.y, z: xr.eyeLocal.z }, headAbove: xr.headAboveGround, forendAbove: xr.forend().above, scoped: valley.scoped, binoculars: xr.binocularsUp, move, card: xr.cardShown, caption: xr.captionShown, walking: xr.walking };
    },
    fired() {
      valley.vr?.pulse('right', 0.9, 90);
      valley.vr?.pulse('left', 0.5, 60);
    },
  };
}
