// Node's file functions (the project has no Node type declarations; the tests run in Node).
// @ts-ignore
import { readdirSync, readFileSync, statSync } from 'node:fs';
// @ts-ignore
import { join } from 'node:path';

/**
 * Content rules (PRD "Fictionalization and content rules"; RW-22): no wound or gore assets exist in the build,
 * and no text in the game describes gore. Scans every shipped source, page and asset name.
 */
const walk = (dir: string): string[] => readdirSync(dir).flatMap((f: string) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
const shipped = [...walk('src'), ...walk('public'), 'index.html'];
const GORE = /\b(blood\w*|gore|gory|guts|entrails?|decapitat\w*|dismember\w*|corpses?|severed|bleed\w*|gash\w*|viscera)\b/i;
/** Lines that state the rule itself ("no gore") are allowed. */
const STATES_RULE = /\b(no|never|without)\b[^.]*\b(gore|wound)/i;

describe('content rules: no gore (RW-22)', () => {
  it('no asset file is named for wounds or gore', () => {
    for (const f of shipped) expect(f, f).not.toMatch(/blood|gore|wound|gut|entrail|corpse/i);
  });

  it('no shipped text describes gore', () => {
    const hits: string[] = [];
    for (const f of shipped.filter((x) => /\.(ts|js|html|json|css|webmanifest|svg)$/.test(x))) {
      readFileSync(f, 'utf8')
        .split('\n')
        .forEach((line: string, i: number) => {
          if (GORE.test(line) && !STATES_RULE.test(line)) hits.push(`${f}:${i + 1}: ${line.trim().slice(0, 100)}`);
        });
    }
    expect(hits).toEqual([]);
  });

  it('no real firearm, manufacturer or agency names in the game (content rules)', () => {
    const REAL = /\b(remington|winchester|savage|ruger|sako|tikka|mauser|browning|beretta|glock|leupold|vortex|swarovski|zeiss|nightforce|schmidt|police|fbi|interpol|usfws|nato)\b/i;
    const hits = shipped.filter((f) => /\.(ts|html|json)$/.test(f)).filter((f) => REAL.test(readFileSync(f, 'utf8')));
    expect(hits).toEqual([]);
  });
});
