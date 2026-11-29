/**
 * Controls (plan part 1.6; PRD RW-15, RW-16). PC keys are remappable (saved in settings.keys); the gamepad
 * layout is fixed for now; phones use touch buttons and optional gyro aim. Pure helpers, tested.
 */
export const ACTIONS = {
  scope: { label: 'Scope (hold)', key: 'KeyZ' },
  breath: { label: 'Hold breath', key: 'ShiftLeft' },
  shift: { label: 'Shift body', key: 'Space' },
  stance: { label: 'Change stance', key: 'KeyC' },
  support: { label: 'Change support', key: 'KeyX' },
  card: { label: 'Range card', key: 'KeyK' },
  book: { label: 'Data book', key: 'KeyN' },
  focusOut: { label: 'Focus farther', key: 'PageUp' },
  focusIn: { label: 'Focus nearer', key: 'PageDown' },
  dialUp: { label: 'Dial up', key: 'ArrowUp' },
  dialDown: { label: 'Dial down', key: 'ArrowDown' },
  dialLeft: { label: 'Dial left', key: 'ArrowLeft' },
  dialRight: { label: 'Dial right', key: 'ArrowRight' },
  dialZero: { label: 'Dial to zero', key: 'Backspace' },
  clear: { label: 'Clear paper', key: 'Delete' },
} as const;

export type Action = keyof typeof ACTIONS;
export type Bindings = Record<Action, string>;
export const ACTION_LIST = Object.keys(ACTIONS) as Action[];

export function defaultBindings(): Bindings {
  return Object.fromEntries(ACTION_LIST.map((a) => [a, ACTIONS[a].key])) as Bindings;
}

const CODE = /^[A-Za-z0-9]{2,20}$/;

/** Saved bindings over the defaults: unknown actions and malformed codes are ignored. */
export function bindings(saved: Record<string, unknown> | undefined): Bindings {
  const b = defaultBindings();
  for (const a of ACTION_LIST) {
    const v = saved?.[a];
    if (typeof v === 'string' && CODE.test(v)) b[a] = v;
  }
  return b;
}

/** Rebinds an action; another action already on that key swaps to this action's old key. */
export function rebind(b: Bindings, action: Action, code: string): Bindings {
  if (!CODE.test(code)) return b;
  const next = { ...b };
  const clash = ACTION_LIST.find((a) => a !== action && next[a] === code);
  if (clash) next[clash] = next[action];
  next[action] = code;
  return next;
}

export function actionFor(code: string, b: Bindings): Action | null {
  return ACTION_LIST.find((a) => b[a] === code) ?? null;
}

/** A readable key name for the controls panel. */
export function keyName(code: string): string {
  return code.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Arrow/, '').replace('Left', ' left').replace('Right', ' right').replace('PageUp', 'Page up').replace('PageDown', 'Page down');
}

/**
 * Gyro aim: the phone's rotation rate (deg/s, DeviceMotionEvent.rotationRate) as a look change in radians
 * (+ right, + up), for the screen's orientation angle (0, 90, 180, 270). Turning the phone turns the view 1:1.
 */
export function rateToLook(rate: { alpha?: number | null; beta?: number | null; gamma?: number | null }, angle: number, dt: number, sensitivity = 1): { x: number; y: number } {
  const b = ((rate.beta ?? 0) * Math.PI) / 180;
  const g = ((rate.gamma ?? 0) * Math.PI) / 180;
  const a = (((angle % 360) + 360) % 360) as 0 | 90 | 180 | 270;
  const k = dt * sensitivity;
  if (a === 90) return { x: -b * k, y: -g * k };
  if (a === 180) return { x: g * k, y: -b * k };
  if (a === 270) return { x: b * k, y: g * k };
  return { x: -g * k, y: b * k };
}

/** Standard gamepad layout (buttons by index). */
export const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 } as const;

/** Stick dead zone and response curve: small movements stay fine, full deflection turns fast. */
export function stick(v: number, dead = 0.12): number {
  const m = Math.abs(v);
  if (m < dead) return 0;
  const n = (m - dead) / (1 - dead);
  return Math.sign(v) * n * n;
}
