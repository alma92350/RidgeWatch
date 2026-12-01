/**
 * Moving a valley (season mode) to another device without a server (plan part 3.6, RW-20): the season state
 * as a short code for a QR code or a link's #fragment (never sent to a server). The census is left out (it
 * is recomputed from the district) and the history is cut to the last eight seasons, so the code fits a QR.
 * Importing goes through `normalizeSeason`, which checks every field.
 */
import { packText, unpackText } from './codec';
import { normalizeSeason, type SeasonState } from '../sim/season';

const PREFIX = 'RV';
const HASH_KEY = 'valley=';

export function valleyToCode(s: SeasonState): Promise<string> {
  const { census: _census, ...rest } = s;
  void _census;
  return packText(PREFIX, JSON.stringify({ ...rest, history: s.history.slice(-8) }));
}

export async function codeToValley(code: string): Promise<SeasonState | null> {
  const text = await unpackText(PREFIX, code);
  if (text === null) return null;
  try {
    return normalizeSeason(JSON.parse(text));
  } catch {
    return null;
  }
}

export const valleyLink = (gameUrl: string, code: string): string => `${gameUrl.split('#')[0]}#${HASH_KEY}${code}`;

/** The valley code in a pasted link or text ("…#valley=RV…" or the bare code), or null. */
export function valleyCodeFromText(text: string): string | null {
  const t = text.trim();
  const at = t.indexOf(`#${HASH_KEY}`);
  const code = at >= 0 ? t.slice(at + HASH_KEY.length + 1) : t;
  return code.startsWith(PREFIX) ? code : null;
}
