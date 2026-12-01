/**
 * Academy lessons on the season board (plan part 3.6): read a few short cards, then answer one question.
 * Gameplay explanations of the game's own model, not real wildlife-management advice.
 */
export interface CardLesson {
  id: string;
  title: string;
  summary: string;
  steps: string[];
  quiz: { q: string; options: string[]; correct: number; why: string };
}

export const CARD_LESSONS: CardLesson[] = [
  {
    id: 'plan',
    title: '5. The cull plan',
    summary: 'Why most of the cull is females and young',
    steps: [
      'Each season the Conservancy proposes a cull plan by sex and age class: young of the year, yearlings, adults, old. You can adjust it within limits on the season board.',
      'Numbers grow through breeding females: each adult female can bear young every spring. Taking males hardly slows the growth; taking females and young does.',
      'So most of the plan is adult females (outside the season when they have young at foot), young of the year and yearlings. A few old males. Prime males are protected.',
      'Boar are invasive: a standing order for young and yearlings first. Never the lead sow: losing her splits the sounder, and the pieces breed faster and spread the damage.',
      'The board forecasts the Health Index for your plan and warns you when it is too heavy, too light, or skews the herd. Your outings are your share; other hunters carry out most of the rest.',
    ],
    quiz: {
      q: 'There are 30% more deer than the habitat can carry. Which plan brings the numbers down without skewing the herd?',
      options: ['Twenty prime males', 'Adult females without young, young of the year and yearlings, plus a few old males', 'Nothing: the wolves will sort it out', 'Every lead sow in the valley'],
      correct: 1,
      why: 'Females and young control the numbers; prime males are protected; the wolves alone cannot keep up with a herd this far over; lead sows are protected and splitting sounders makes boar worse.',
    },
  },
  {
    id: 'valley',
    title: '6. How the valley works',
    summary: 'Habitat, browse impact, wolves and the census',
    steps: [
      'The habitat sets how many animals the valley can carry. When the grazers go over that, they eat saplings and strip bark faster than it grows: the browse impact rises.',
      'High impact wears the habitat down, so next season the valley carries fewer animals. That is why the browse-impact plots move before the counts do: watch them.',
      'Wolves take mostly the young and the old, and keep grazers moving off open ground, which lets the young trees recover there. Too few deer and the pack shrinks.',
      'The census is an estimate. Transects, dung counts, camera traps, last season’s returns and collared groups each give a number with an error; the board shows the combined band. Better methods narrow it.',
      'The Health Index adds it all up: deer within the target band, impact under the limit, few boar, a viable pack, good habitat, a natural herd. The season report says which part moved, and why.',
    ],
    quiz: {
      q: 'The browse-impact plots have risen for two seasons, but the deer estimate looks steady. What is most likely?',
      options: ['Nothing: the count is what matters', 'The herd is above what the habitat can carry, and the habitat will soon carry fewer', 'The wolves have left, so the plots are wrong', 'The camera traps are broken'],
      correct: 1,
      why: 'Impact leads: it shows the herd is over what the habitat can carry before the numbers change. Act on the plan now, before the habitat wears down.',
    },
  },
];
