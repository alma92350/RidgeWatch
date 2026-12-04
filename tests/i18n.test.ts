import { describe, expect, it } from 'vitest';
import { defaultLang, frOf } from '../src/core/i18n';
import { dialCall, holdCall, missCall, rangeWords } from '../src/sim/calls';

describe('French (plan part 6.6; RW-23)', () => {
  it('starts in French on a French browser only', () => {
    expect(defaultLang('fr-FR')).toBe('fr');
    expect(defaultLang('fr')).toBe('fr');
    expect(defaultLang('en-GB')).toBe('en');
    expect(defaultLang('fy-NL')).toBe('en');
    expect(defaultLang(undefined)).toBe('en');
  });

  it('translates menu text, whatever its spacing, and leaves unknown text alone', () => {
    expect(frOf('Take a contract')).toBe('Prendre un contrat');
    expect(frOf('  Daily   Contract \n')).toBe('Contrat du jour');
    expect(frOf('Pine Ridge')).toBeNull();
    expect(frOf('')).toBeNull();
  });

  it('translates the HUD lines that carry numbers', () => {
    expect(frOf('Kneeling, tree · pulse 72')).toBe('À genoux, arbre · pouls 72');
    expect(frOf('Standing · pulse 68')).toBe('Debout · pouls 68');
    expect(frOf('Dial 1.2 up · -0.3 right (mrad)')).toBe('Tourelle 1.2 haut · -0.3 droite (mrad)');
    expect(frOf('NW 312°')).toBe('NO 312°');
  });

  it('translates every kind of spotter call, as the calls module writes them', () => {
    expect(frOf('Target: adult female deer, to your north-east. That one.')).toBe('Cible : biche adulte, au nord-est. Celle-là.');
    expect(frOf('Target: young boar, to your west. That one.')).toBe("Cible : marcassin, à l'ouest. Celle-là.");
    expect(frOf(`${rangeWords(420)}.`)).toBe('Quatre-deux-zéro.');
    expect(frOf(`${dialCall(2.4)}, ${holdCall(-0.6).toLowerCase()}.`)).toBe('Tourelle en haut deux virgule quatre, vise à gauche zéro virgule six.');
    expect(frOf(`${dialCall(0)}, ${holdCall(0).toLowerCase()}.`)).toBe('Pas de correction, visée au centre, visée au centre pour le vent.');
    expect(frOf(`${missCall(-0.3, -0.2)}.`)).toBe('Manqué, bas gauche 0.3 : corrige droite 0.3, haut 0.2.');
    expect(frOf('Wait. Gust.')).toBe('Attends. Rafale.');
  });

  it('translates the sound captions', () => {
    expect(frOf('[Deer alarm bark, far off, south-west]')).toBe("[Aboiement d'alarme d'un cerf, au loin, sud-ouest]");
    expect(frOf('[A miss: the round smacks into earth or wood]')).toBe('[Manqué : la balle frappe la terre ou le bois]');
  });
});
