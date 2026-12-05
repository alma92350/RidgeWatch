/**
 * French (plan part 6.6; RW-23). English is the source language: every string in the page and the game is
 * written in English, and this layer translates what the page shows. Static text comes from a dictionary;
 * lines that carry numbers (the HUD, the spotter's calls, captions) from patterns. A MutationObserver
 * translates whatever the game writes into the page, so the game code stays in one language.
 * Phase 6 covers the menus, the HUD, the calls and the captions; long narration (lessons, cases, field-log
 * stories) stays English until the public beta (Phase 7), and the game says so in Settings.
 */
export type Lang = 'en' | 'fr';

/** The language a first launch picks from the browser. */
export const defaultLang = (navLang: string | undefined): Lang => (/^fr\b/i.test(navLang ?? '') ? 'fr' : 'en');

const FR: Record<string, string> = {
  // Menu
  'Keep the valley in balance. Bring the poachers to justice. The best shot is often the one you don\'t take.': 'Garder la vallée en équilibre. Mettre les braconniers face à la justice. Le meilleur tir est souvent celui qu\'on ne tire pas.',
  'The range': 'Le stand de tir',
  'Zero your rifle on paper at 100 m, then ring steel out to 600 m. Read the range card, dial or hold, and see where every shot went.': 'Réglez votre carabine sur cible papier à 100 m, puis faites sonner l\'acier jusqu\'à 600 m. Lisez la table de tir, corrigez à la tourelle ou visez décalé, et voyez où chaque balle est allée.',
  'Go to the range': 'Aller au stand',
  Rifle: 'Carabine',
  'Heron (light)': 'Heron (légère)',
  'Cairn (heavy)': 'Cairn (lourde)',
  Ammunition: 'Munitions',
  'Standard (lead core)': 'Standard (noyau en plomb)',
  'Lead-free (copper)': 'Sans plomb (cuivre)',
  Scope: 'Lunette',
  'Lark (first focal plane)': 'Lark (premier plan focal)',
  'Thrush (second focal plane)': 'Thrush (second plan focal)',
  'Enter the valley': 'Entrer dans la vallée',
  Quality: 'Qualité',
  'Low (phones)': 'Basse (téléphones)',
  'High (phones)': 'Haute (téléphones)',
  'Ultra (PC)': 'Ultra (PC)',
  'Building the valley…': 'Construction de la vallée…',
  'Season mode: Pine Ridge': 'Mode saison : Pine Ridge',
  'Manage the valley season by season: set the cull plan by sex and age class, go out up to three times, then end the season and see what changed, and why.': 'Gérez la vallée saison après saison : fixez le plan de prélèvement par sexe et classe d\'âge, sortez jusqu\'à trois fois, puis terminez la saison et voyez ce qui a changé, et pourquoi.',
  'Open the season board': 'Ouvrir le tableau de saison',
  'Start a new valley': 'Commencer une nouvelle vallée',
  'Move a valley': 'Transférer une vallée',
  'The Quiet Bench': 'Le Banc Silencieux',
  Exposure: 'Exposition',
  'Start the case': 'Ouvrir l\'affaire',
  Close: 'Fermer',
  'An off-book cell that works only through evidence and handoffs. No person is ever a target: the scope\'s safety lock refuses any shot near people, and says why.': 'Une cellule officieuse qui n\'agit que par les preuves et les relais. Personne n\'est jamais une cible : le verrou de sécurité de la lunette refuse tout tir près de personnes, et dit pourquoi.',
  'Hunt Pine Ridge': 'Chasser à Pine Ridge',
  'Walk the valley at dawn, glass with binoculars, read the sign and the wind, and take a clean shot, or none. After a hit, mark, wait, check the strike site and follow up.': 'Parcourez la vallée à l\'aube, observez aux jumelles, lisez les indices et le vent, et tirez proprement, ou pas du tout. Après un impact : marquez, attendez, examinez l\'anschuss et faites la recherche.',
  'Valley for the practice hunt and the field course': 'Vallée pour la chasse libre et le parcours',
  'Weather and light': 'Météo et lumière',
  'AI spotter (solo)': 'Observateur IA (solo)',
  Off: 'Désactivé',
  'Steady: nearly always right': 'Sûr : presque toujours juste',
  'Fair: sometimes off in the gusts': 'Moyen : parfois faux dans les rafales',
  'Shaky: a beginner beside you': 'Hésitant : un débutant à vos côtés',
  'Take a contract': 'Prendre un contrat',
  'Daily Contract': 'Contrat du jour',
  'Practice hunt (no contract)': 'Chasse libre (sans contrat)',
  'Field course (cardboard targets)': 'Parcours (cibles en carton)',
  'Observe (camera, no rifle)': 'Observer (appareil photo, sans arme)',
  'Hunt in VR (headset)': 'Chasser en VR (casque)',
  'In the headset: lift the rifle to your eye to look through the scope. Right trigger fires, right grip holds your breath, right stick zooms and turns. Left stick forward aims a teleport. Kneel or lie down for real: your stance follows you. Rest the fore-end against a trunk to steady it.': 'Dans le casque : portez la carabine à l\'œil pour regarder dans la lunette. Gâchette droite : tir ; poignée droite : retenir son souffle ; stick droit : zoom et rotation. Stick gauche vers l\'avant : viser une téléportation. Agenouillez-vous ou allongez-vous pour de vrai : votre position suit. Appuyez le fût contre un tronc pour stabiliser.',
  Copy: 'Copier',
  Copied: 'Copié',
  "Compare a friend's code": 'Comparer le code d\'un ami',
  "A friend's Daily Contract code": 'Le code du contrat du jour d\'un ami',
  Compare: 'Comparer',
  'On the order (one animal in total unless it says otherwise):': 'Au plan (un animal au total, sauf mention contraire) :',
  'On the order (one animal in total):': 'Au plan (un animal au total) :',
  'Start the day': 'Commencer la journée',
  'Another contract': 'Un autre contrat',
  'Co-op: spotter and shooter': 'Coopération : observateur et tireur',
  "Two players, two devices. The host shoots; the friend spots with a stronger scope, a rangefinder and the wind, and calls the shot. You pair by swapping two codes (or QR codes): nothing passes through a server. The host's valley, weather and rifle from the Hunt panel are used.": 'Deux joueurs, deux appareils. L\'hôte tire ; l\'ami observe avec une lunette plus puissante, un télémètre et le vent, et annonce le tir. Vous vous associez en échangeant deux codes (ou QR codes) : rien ne passe par un serveur. La vallée, la météo et la carabine du panneau Chasse de l\'hôte sont utilisées.',
  'Host (you shoot)': 'Héberger (vous tirez)',
  'Join (you spot)': 'Rejoindre (vous observez)',
  '1. Send this invite code to your friend (copy it, or let them scan the QR code).': '1. Envoyez ce code d\'invitation à votre ami (copiez-le, ou faites-lui scanner le QR code).',
  '2. Paste the reply code your friend sends back.': '2. Collez le code de réponse que votre ami vous renvoie.',
  'Reply code': 'Code de réponse',
  Connect: 'Connecter',
  "1. Paste your friend's invite code.": '1. Collez le code d\'invitation de votre ami.',
  'Invite code': 'Code d\'invitation',
  'Make my reply': 'Créer ma réponse',
  '2. Send this reply code back to the host. The outing starts when they connect.': '2. Renvoyez ce code de réponse à l\'hôte. La sortie commence quand il se connecte.',
  Academy: 'Académie',
  'Short lessons. On the range, each one sets up the wind and your position and moves on when you have done it; on the board, read a few cards and answer one question.': 'Leçons courtes. Au stand, chacune règle le vent et votre position et avance quand vous l\'avez fait ; au tableau, lisez quelques fiches et répondez à une question.',
  'Move this valley': 'Transférer cette vallée',
  'Scan the code with the other device (or copy the link): your valley, its season and history go with it. Nothing passes through a server.': 'Scannez le code avec l\'autre appareil (ou copiez le lien) : votre vallée, sa saison et son historique la suivent. Rien ne passe par un serveur.',
  'Copy the link': 'Copier le lien',
  'Bring a valley here': 'Importer une vallée ici',
  'Paste a valley link or code': 'Collez un lien ou un code de vallée',
  'Bring it here': 'L\'importer ici',
  Settings: 'Réglages',
  Language: 'Langue',
  Assist: 'Assistance',
  'Guided (aim point, wind in three zones)': 'Guidé (point de visée, vent en trois zones)',
  'Standard (range card, wind meter)': 'Standard (table de tir, anémomètre)',
  'Purist (no numbers, cold bore)': 'Puriste (sans chiffres, canon froid)',
  'Gyro aim while scoped (phones)': 'Visée gyroscopique à la lunette (téléphones)',
  'Sound off': 'Son coupé',
  'Comfort and accessibility': 'Confort et accessibilité',
  Preset: 'Préréglage',
  Standard: 'Standard',
  'Comfortable (less sway, longer hold, steady view, VR vignette)': 'Confortable (moins de balancement, apnée plus longue, vue stable, vignette VR)',
  Custom: 'Personnalisé',
  'Aim sway': 'Balancement de la visée',
  'Steady breath hold': 'Apnée stable',
  'Steady view: the reticle sways, the picture stays still': "Vue stable : le réticule bouge, l'image reste fixe",
  'High-contrast reticle': 'Réticule à fort contraste',
  'VR: a fixed dark edge on the view': 'VR : un bord sombre fixe autour de la vue',
  'VR: moving': 'VR : déplacement',
  'Teleport (aim with the left stick)': 'Téléportation (visez avec le stick gauche)',
  'Walk with the left stick': 'Marcher avec le stick gauche',
  'Touch layout': 'Disposition tactile',
  'Right hand (fire on the right)': 'Main droite (tir à droite)',
  'Left hand (fire on the left)': 'Main gauche (tir à gauche)',
  'One thumb, right': 'Un pouce, à droite',
  'One thumb, left': 'Un pouce, à gauche',
  'Less sway or a longer hold makes the shot easier: a Daily Contract code shows it with a C after the tier.': "Moins de balancement ou une apnée plus longue facilitent le tir : le code du Contrat du jour l'indique par un C après le niveau.",
  'Captions for sounds (alarm calls, where a round strikes)': 'Sous-titres des sons (cris d\'alarme, impact des balles)',
  'Scope key toggles (press once to raise the scope, again to lower it). Off: hold the key.': 'La touche lunette bascule (un appui pour lever la lunette, un autre pour la baisser). Désactivé : maintenir la touche.',
  'Assists change what you are shown, never where the bullet goes.': 'L\'assistance change ce qu\'on vous montre, jamais la trajectoire de la balle.',
  'Controls (PC keys)': 'Commandes (touches PC)',
  'Reset keys': 'Touches par défaut',
  'Install and save': 'Installation et sauvegarde',
  'Install app': 'Installer l\'application',
  'Export save': 'Exporter la sauvegarde',
  'Import save': 'Importer une sauvegarde',
  'It has been a while since you exported your save. Browsers can clear site data, so export a copy now and then.': 'Cela fait un moment que vous n\'avez pas exporté votre sauvegarde. Les navigateurs peuvent effacer les données des sites : exportez une copie de temps en temps.',
  'Long texts (lessons, cases, the field log) are still in English: they will be translated for the public beta.': 'Les textes longs (leçons, affaires, carnet de terrain) sont encore en anglais : ils seront traduits pour la bêta publique.',
  'Open beta': 'Bêta ouverte',
  Beta: 'Bêta',
  'Ridgewatch is in open beta: everything works, and balance and polish are still moving. Tell us how it went. The game itself never sends anything: feedback is a GitHub issue you write, and the stats file is one you choose to attach.': 'Ridgewatch est en bêta ouverte : tout fonctionne, l\'équilibrage et les finitions bougent encore. Dites-nous comment ça s\'est passé. Le jeu n\'envoie jamais rien lui-même : un retour est un ticket GitHub que vous écrivez, et le fichier de statistiques, vous choisissez de le joindre.',
  'Give feedback': 'Donner votre avis',
  'Report a bug': 'Signaler un bug',
  'Download my stats': 'Télécharger mes statistiques',
  Next: 'Suivant',
  Menu: 'Menu',
  Census: 'Recensement',
  'Cull plan': 'Plan de prélèvement',
  Take: 'Prélever',
  'Go out': 'Sortir',
  'Use the proposed plan': 'Utiliser le plan proposé',
  'End the season': 'Terminer la saison',
  'View over the valley': 'Vue sur la vallée',
  Calls: 'Annonces',
  Compass: 'Boussole',
  Walk: 'Marcher',
  'More actions': 'Plus d\'actions',
  Scent: 'Odeur',
  'Tag round': 'Balle traceuse',
  'Watch ×6': 'Guet ×6',
  Dog: 'Chien',
  Replay: 'Revoir',
  Photo: 'Photo',
  Signal: 'Signaler',
  'Zoom out': 'Zoom arrière',
  'Zoom in': 'Zoom avant',
  Binos: 'Jumelles',
  Breath: 'Souffle',
  FIRE: 'TIR',
  MARK: 'MARQUER',
  Species: 'Espèce',
  Deer: 'Cerf',
  Boar: 'Sanglier',
  Sex: 'Sexe',
  Female: 'Femelle',
  Male: 'Mâle',
  "Can't tell": 'Indéterminé',
  Age: 'Âge',
  Young: 'Jeune',
  Yearling: 'Subadulte',
  Adult: 'Adulte',
  Old: 'Âgé',
  'End the day': 'Terminer la journée',
  'Your Daily Contract code:': 'Votre code du contrat du jour :',
  'Hand in the report': 'Remettre le rapport',
  'Breathing: break the shot in the bright natural pause at the end of the exhale': 'Respiration : lâchez le coup dans la pause naturelle, en fin d\'expiration',
  'Dial left': 'Tourelle à gauche',
  'Dial up': 'Tourelle vers le haut',
  'Dial down': 'Tourelle vers le bas',
  'Dial right': 'Tourelle à droite',
  'Shot replay (R)': 'Revoir le tir (R)',
  'Report:': 'Rapport :',
  // Calls (the spotter's radio and the AI spotter)
  Target: 'Cible',
  Range: 'Distance',
  Wind: 'Vent',
  Hold: 'Visée',
  Wait: 'Attends',
  Send: 'Envoie',
  Abort: 'Annule',
  Hit: 'Touché',
  Miss: 'Manqué',
  Tally: 'Vu',
  'No tally': 'Pas vu',
  Ready: 'Prêt',
  'Wait. Gust.': 'Attends. Rafale.',
  // The field instructor (fixed lines; the ones with keys, numbers or directions stay English for now)
  Instructor: 'Instructeur',
  'Field instructor: how to approach unseen, unsmelled and unheard, and how to read sign': 'Instructeur de terrain : approcher sans être vu, senti ni entendu, et lire les indices',
  'Freeze. A deer has its head up and is looking your way. Do not move until it goes back to feeding.': 'Immobile. Un cerf a levé la tête et regarde vers toi. Ne bouge plus jusqu\'à ce qu\'il se remette à brouter.',
  'Freeze. The deer has its head up and is looking your way. Do not move until it goes back to feeding.': 'Immobile. Le cerf a levé la tête et regarde vers toi. Ne bouge plus jusqu\'à ce qu\'il se remette à brouter.',
  'Freeze. A boar has its head up and is looking your way. Do not move until it goes back to feeding.': 'Immobile. Un sanglier a levé la tête et regarde vers toi. Ne bouge plus jusqu\'à ce qu\'il se remette à manger.',
  'Heads are down again. Move now, slowly, and stop the moment one looks up.': 'Les têtes sont baissées. Avance maintenant, lentement, et arrête-toi dès qu\'une se relève.',
  'Hardly any wind: your scent pools and drifts every way. Close in slowly and give them a wide berth.': 'Presque pas de vent : ton odeur stagne et dérive dans tous les sens. Approche lentement et garde tes distances.',
  'The sun is behind you and your scope is flashing at them. Lower it, or glass from the shade.': 'Le soleil est derrière toi et ta lunette leur renvoie des reflets. Baisse-la, ou observe depuis l\'ombre.',
  'They have gone. Something else alarmed them: it happens. Let the valley settle and try another group.': 'Ils sont partis. Autre chose les a alarmés : ça arrive. Laisse la vallée se calmer et essaie un autre groupe.',
  'They winded you: the breeze carried your scent to them. Their noses are their best guard, so plan every approach with the wind in your face or across it.': 'Ils t\'ont senti : la brise leur a porté ton odeur. Leur nez est leur meilleure défense : prépare chaque approche vent de face ou de travers.',
  'They saw you move. Within a few hundred metres, move only while their heads are down, keep low, and keep something behind you so your outline does not stand against the sky.': 'Ils t\'ont vu bouger. À quelques centaines de mètres, ne bouge que tête baissée, reste bas, et garde quelque chose derrière toi pour que ta silhouette ne se découpe pas sur le ciel.',
  'They heard you coming. Footsteps carry further than you think: inside 150 metres, slow to a creep and stop often.': 'Ils t\'ont entendu venir. Les pas portent plus loin qu\'on ne croit : à moins de 150 mètres, avance à pas de loup et arrête-toi souvent.',
  'Send it.': 'Envoie.',
  'Hit. Watch the reaction.': 'Touché. Observe la réaction.',
  'Miss. Lost the strike.': 'Manqué. Impact perdu.',
  'Your wind, your dial.': 'Ton vent, ta tourelle.',
  'Mark cleared.': 'Marque effacée.',
  'Mark set.': 'Marque posée.',
  'Beside you. Settle on an animal in the scope and I will call it.': 'À côté de toi. Pose ta lunette sur un animal et je l\'annonce.',
  'Beside you. I call targets, ranges and shots; the wind is yours.': 'À côté de toi. J\'annonce cibles, distances et tirs ; le vent, c\'est pour toi.',
  'Your spotter has left the outing. You carry on alone.': 'Votre observateur a quitté la sortie. Vous continuez seul.',
  // Captions
  '[A dull thump: the round struck the animal]': '[Un bruit sourd : la balle a touché l\'animal]',
  '[A miss: the round smacks into earth or wood]': '[Manqué : la balle frappe la terre ou le bois]',
  'Glass the open ground with the binoculars (B) to spot animals.': 'Observez les terrains découverts aux jumelles (B) pour repérer des animaux.',
};

const DIGIT_EN = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const DIGIT_FR = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf'];
const capFr = (s: string) => (s[0] ?? '').toUpperCase() + s.slice(1);

const WORDS: Record<string, string> = {
  north: 'nord', south: 'sud', east: 'est', west: 'ouest', 'north-east': 'nord-est', 'north-west': 'nord-ouest', 'south-east': 'sud-est', 'south-west': 'sud-ouest',
  up: 'haut', down: 'bas', left: 'gauche', right: 'droite', low: 'bas', high: 'haut',
  standing: 'debout', kneeling: 'à genoux', sitting: 'assis', prone: 'couché',
  none: 'sans appui', sticks: 'canne de tir', tree: 'arbre', pack: 'sac', bipod: 'bipied', 'bipod-loaded': 'bipied chargé',
  close: 'tout près', nearby: 'à proximité', 'far off': 'au loin',
};
const w = (s: string) => WORDS[s.toLowerCase()] ?? s;
/** "adult female deer" → "biche adulte". */
function animalFr(s: string): string {
  const deer = /deer$/.test(s);
  const boar = /boar$/.test(s);
  if (!deer && !boar) return s;
  const young = /^young/.test(s);
  const yearling = /^yearling/.test(s);
  const f = /female/.test(s);
  const noun = deer ? (young ? 'faon' : f ? 'biche' : 'cerf') : young ? 'marcassin' : f ? 'laie' : 'sanglier';
  return young ? noun : `${noun} ${yearling ? 'subadulte' : 'adulte'}`;
}
/** "zero point six" → "zéro virgule six" */
const mradFr = (s: string) => s.split(' ').map((x) => (x === 'point' ? 'virgule' : DIGIT_FR[DIGIT_EN.indexOf(x)] ?? x)).join(' ');
const holdFr = (s: string): string => {
  if (/^hold centre for wind$/i.test(s)) return 'visée au centre pour le vent';
  const m = /^hold (left|right) (.+)$/i.exec(s);
  return m ? `vise ${m[1]?.toLowerCase() === 'left' ? 'à gauche' : 'à droite'} ${mradFr(m[2] ?? '')}` : s;
};
const dialFr = (s: string): string => {
  if (/^No dial, hold centre$/.test(s)) return 'Pas de correction, visée au centre';
  const m = /^Dial (up|down) (.+)$/.exec(s);
  return m ? `Tourelle ${m[1] === 'up' ? 'en haut' : 'en bas'} ${mradFr(m[2] ?? '')}` : s;
};

/** "au nord", "à l'est". */
const toDir = (d: string) => (/^(est|ouest)$/.test(d) ? `à l'${d}` : `au ${d}`);

const PATTERNS: Array<[RegExp, (...m: string[]) => string]> = [
  // HUD
  [/^(Standing|Kneeling|Sitting|Prone)(?:, ([a-z-]+))? · pulse (\d+)$/, (_, st, sup, p) => `${capFr(w(st ?? ''))}${sup ? `, ${w(sup)}` : ''} · pouls ${p}`],
  [/^Dial (-?[\d.]+) up · (-?[\d.]+) right \(mrad\)$/, (_, e, r) => `Tourelle ${e} haut · ${r} droite (mrad)`],
  [/^([NESW]{1,2}) (\d+)°$/, (_, p, d) => `${(p ?? '').replace(/W/g, 'O')} ${d}°`],
  [/^W$/, () => 'O'],
  // Calls
  [/^Target: (.+), to your (.+)\. That one\.$/, (_, a, d) => `Cible : ${animalFr(a ?? '')}, ${toDir(w(d ?? ''))}. Celle-là.`],
  [/^([A-Z][a-z]+(?:-[a-z]+)+)\.$/, (_, r) => `${capFr((r ?? '').toLowerCase().split('-').map((x) => DIGIT_FR[DIGIT_EN.indexOf(x)] ?? x).join('-'))}.`],
  [/^(Dial (?:up|down) .+?|No dial, hold centre), (hold .+)\.$/, (_, d, h) => `${dialFr(d ?? '')}, ${holdFr(h ?? '')}.`],
  [/^Miss, (.+?) ([\d.]+): correct (.+)\.$/, (_, where, mag, fix) => `Manqué, ${(where ?? '').split(' ').map(w).join(' ')} ${mag} : corrige ${(fix ?? '').replace(/\b(left|right|up|down)\b/g, (x) => w(x))}.`],
  [/^Miss, on the line: hold the same\.$/, () => 'Manqué, sur la ligne : même visée.'],
  [/^Mark set on the (.+)\.$/, (_, a) => `Marque posée sur ${animalFr(a ?? '')}.`],
  // Captions
  [/^\[(A deer barks|Boar grunting|Deer alarm bark|Boar alarm grunt), (close|nearby|far off), ([a-z-]+)\]$/, (_, what, d, dir) => `[${{ 'A deer barks': 'Un cerf aboie', 'Boar grunting': 'Des sangliers grognent', 'Deer alarm bark': 'Aboiement d\'alarme d\'un cerf', 'Boar alarm grunt': 'Grognement d\'alarme de sanglier' }[what ?? ''] ?? what}, ${w(d ?? '')}, ${w(dir ?? '')}]`],
  // Daily Contract and contracts
  [/^Conduct ([A-E]) · (\d+)\/100 · order (\d) of (\d)(.*)$/, (_, g, sc, f, a, rest) => `Conduite ${g} · ${sc}/100 · plan ${f} sur ${a}${rest}`],
];

/** The French for one line, or null when there is none (the line stays as it is). */
export function frOf(text: string): string | null {
  const key = text.replace(/\s+/g, ' ').trim();
  if (!key) return null;
  const hit = FR[key];
  if (hit !== undefined) return hit;
  for (const [re, fn] of PATTERNS) {
    const m = re.exec(key);
    if (m) return fn(...(m as unknown as string[]));
  }
  return null;
}

const ATTRS = ['placeholder', 'aria-label', 'title'] as const;
let current: Lang = 'en';
const originals = new WeakMap<Node, string>();
const attrOriginals = new WeakMap<Element, Record<string, string>>();
let observer: MutationObserver | null = null;

function translateText(n: Text): void {
  const src = n.data;
  const fr = frOf(src);
  if (fr === null) return;
  const lead = /^\s*/.exec(src)?.[0] ?? '';
  const trail = /\s*$/.exec(src)?.[0] ?? '';
  const out = lead + fr + trail;
  if (out === src) return;
  originals.set(n, src);
  n.data = out;
}
function translateAttrs(el: Element): void {
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (!v) continue;
    const fr = frOf(v);
    if (fr === null || fr === v) continue;
    const o = attrOriginals.get(el) ?? {};
    o[a] = v;
    attrOriginals.set(el, o);
    el.setAttribute(a, fr);
  }
}
function walk(root: Node, fn: (n: Text) => void, efn: (e: Element) => void): void {
  if (root.nodeType === Node.TEXT_NODE) return fn(root as Text);
  if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) return;
  if (root instanceof Element) {
    if (root.tagName === 'SCRIPT' || root.tagName === 'STYLE' || root.tagName === 'TEXTAREA' || root.tagName === 'CODE' || root.hasAttribute('data-no-i18n')) return;
    efn(root);
  }
  for (let c = root.firstChild; c; c = c.nextSibling) walk(c, fn, efn);
}

/** Switches the page's language; French keeps translating whatever the game writes next. */
export function setLang(lang: Lang, root: HTMLElement = document.body): void {
  current = lang;
  document.documentElement.lang = lang;
  observer?.disconnect();
  observer = null;
  if (lang === 'en') {
    walk(
      root,
      (n) => {
        const o = originals.get(n);
        if (o !== undefined) {
          n.data = o;
          originals.delete(n);
        }
      },
      (e) => {
        const o = attrOriginals.get(e);
        if (o) for (const [k, v] of Object.entries(o)) e.setAttribute(k, v);
        attrOriginals.delete(e);
      },
    );
    return;
  }
  walk(root, translateText, translateAttrs);
  observer = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') translateText(m.target as Text);
      else if (m.type === 'attributes') translateAttrs(m.target as Element);
      else m.addedNodes.forEach((n) => walk(n, translateText, translateAttrs));
    }
  });
  observer.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
}

export const lang = (): Lang => current;
