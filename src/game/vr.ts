/**
 * Quest mode glue (plan part 6.4; RW-16): each frame, the two controllers become hunt controls, the player's
 * own body becomes the stance and the rest, and the HUD's lines go onto the wrist panel. The rifle itself
 * follows the hands in render/xr.ts.
 */
import type { Valley } from '../render/valley';
import { XrPadReader, restFor, stanceFromHead } from '../ui/xrpad';

export interface VrHunt {
  trigger(down: boolean): void;
  setBreath(v: boolean): void;
  control(a: 'context' | 'dog' | 'dialUp' | 'dialDown' | 'dialLeft' | 'dialRight' | 'dialZero'): void;
  setPosition(stance: 'standing' | 'kneeling' | 'sitting' | 'prone', support: 'none' | 'tree' | 'pack'): void;
}

export interface VrGlue {
  /** Before the hunt's own frame. */
  frame(dt: number): void;
  /** A round left the muzzle: the right controller kicks. */
  fired(): void;
  /** Tests: what the headset sees of the player. */
  state(): { live: number; eye: { x: number; y: number; z: number }; headAbove: number; forendAbove: number; scoped: boolean } | null;
}

const text = (id: string) => document.getElementById(id)?.textContent?.trim() ?? '';

export function runVr(valley: Valley, hunt: VrHunt): VrGlue {
  const reader = new XrPadReader();
  let trig = false;
  let panelT = 0;
  return {
    frame(dt) {
      const xr = valley.vr;
      if (!xr) return;
      const pads = xr.pads();
      const c = reader.read(pads.left, pads.right);
      if (c.trigger !== trig) {
        trig = c.trigger;
        hunt.trigger(trig);
      }
      hunt.setBreath(c.breath);
      if (c.zoom !== 0) valley.zoomBy(c.zoom * dt * 4);
      valley.xrInput = { teleportAim: c.teleportAim, teleport: c.teleport || valley.xrInput.teleport, turn: c.turn || valley.xrInput.turn };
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
        xr.setPanel([text('range-rifle'), text('range-dial'), text('range-body'), text('hunt-check'), ...log].filter(Boolean));
      }
    },
    state() {
      const xr = valley.vr;
      if (!xr) return null;
      return { live: xr.live, eye: { x: xr.eyeLocal.x, y: xr.eyeLocal.y, z: xr.eyeLocal.z }, headAbove: xr.headAboveGround, forendAbove: xr.forend().above, scoped: valley.scoped };
    },
    fired() {
      valley.vr?.pulse('right', 0.9, 90);
      valley.vr?.pulse('left', 0.5, 60);
    },
  };
}
