import type { SoundEffectId } from '../audio/SoundEngine';

export type RoutinePetId = 'rani' | 'raja' | 'billie' | 'milo';
export type RoutineCommentContext = 'toilet_poo' | 'toilet_pee' | 'coffee_make' | 'coffee_drink';

export interface PetRoutineCommentMeta {
  label: string;
  color: string;
  sfx: SoundEffectId;
}

export const PET_ROUTINE_META: Readonly<Record<RoutinePetId, PetRoutineCommentMeta>> = {
  rani: { label: '👑 Queen Rani', color: '#9d174d', sfx: 'meow_rani' },
  raja: { label: '👼 Raja', color: '#ca8a04', sfx: 'meow_raja' },
  billie: { label: '👼 Billie', color: '#334155', sfx: 'meow_billie' },
  milo: { label: '🎀 Milo', color: '#0d9488', sfx: 'bark_milo' },
};

const TOILET_POO_COMMENTS: Readonly<Record<RoutinePetId, readonly string[]>> = {
  rani: [
    'Honestly Kandy! A Queen expects royal privacy in the bathroom! 👑',
    'Do wash your hands thoroughly before serving my salmon, Butler! 👑',
    'Sitting on the porcelain throne while I am right here? Unbelievable. 👑',
    'Hmph — kindly light a scented candle when you finish, Kandy! 👑',
  ],
  raja: [
    'OOOOH!! Can I bat the toilet roll while you’re sitting there, Kandy?! 👼',
    'PRESS THE FLUSH BUTTON AGAIN!! I love watching the swirly water!! 👼',
    'Hey Kandy!! Why do humans take SO long in the bathroom?! Let’s play!! 👼',
    'I’m watching the loo roll spin — best toy in the whole house!! 👼',
  ],
  billie: [
    'HMPH. Bathroom perimeter check in progress. Carry on, human. 👼',
    'Security reminder: wipe, flush, and wash both paws thoroughly. 👼',
    'I am only here for the warm chrome radiator — not to watch. HMPH. 👼',
    'Noted: Kandy is indisposed. Household security rests on my paws. 👼',
  ],
  milo: [
    'YIP!! Never go to the loo alone, Kandy — I’m right here guarding you!! 🎀',
    'WOOF!! Need moral support in here, Kandy?! Best pals stick together!! 🎀',
    'Ooh, I’ll sit right here by your trainers till you’re done!! 🎀',
    'YIP!! Remember to wash your hands — NO bath for me though!! 🎀',
  ],
};

const TOILET_PEE_COMMENTS: Readonly<Record<RoutinePetId, readonly string[]>> = {
  rani: [
    'Good heavens, Kandy — mind the splash near my royal paws! 👑',
    'Do aim neatly, Butler — and wash your hands right after! 👑',
    'I suppose a Queen shall wait by the bath until you finish. Hmph. 👑',
  ],
  raja: [
    'WHOA!! Look at the waterfall going into the big white water bowl!! 👼',
    'Ooh, splashy water sounds!! Can I watch the flush next, Kandy?! 👼',
    'Betcha I can race you downstairs once you wash your hands!! 👼',
  ],
  billie: [
    'HMPH. Aim confirmed acceptable. Don’t forget to flush and wash up. 👼',
    'Standing bathroom patrol logged. Proceeding to inspect the sink. 👼',
    'HMPH. Why don’t humans just use the garden grass like civilised pets? 👼',
  ],
  milo: [
    'YIP!! Hey — I do that on the grass outside and grow candy sticks!! 🎀',
    'WOOF!! Standing guard while Kandy takes a quick pee break!! 🎀',
    'Ooh, tap water next?! As long as it’s NOT bath time for Milo!! 🎀',
  ],
};

const COFFEE_MAKE_COMMENTS: Readonly<Record<RoutinePetId, readonly string[]>> = {
  rani: [
    'Filling the kettle for yourself before opening my gourmet salmon? Bold. 👑',
    'Lovely brew aroma, Butler — now my biscuits next, if you please! 👑',
    'Running the tap for coffee while Royalty waits? Hmph! 👑',
  ],
  raja: [
    'OOOOH!! Shiny tap water pouring into the kettle!! Watch it splash!! 👼',
    'Making zoomie juice, Kandy?! Put that mug on the counter — I promise I won’t BAP it! 👼',
    'Kettle’s boiling!! Does coffee break mean cat treat break too?! 👼',
  ],
  billie: [
    'HMPH. Kettle filled, tap turned off properly. Good kitchen discipline. 👼',
    'Tactical caffeine prep approved. Keep that mug well away from Raja. 👼',
    'While you’re at the kitchen counter, the cat bowls could use a top-up. 👼',
  ],
  milo: [
    'YIP!! Kettle time!! Does Kandy’s coffee break come with a doggy biscuit?! 🎀',
    'WOOF!! Ooh, water going in the kettle — best human makes the best brew!! 🎀',
    'Wagging my tail for coffee time!! Save me a cozy seat in the Living Room!! 🎀',
  ],
};

const COFFEE_DRINK_COMMENTS: Readonly<Record<RoutinePetId, readonly string[]>> = {
  rani: [
    'Do NOT spill a single drop of coffee on my velvet throne, Kandy. 👑',
    'Sipping your brew so peacefully... you may stroke Her Majesty next. 👑',
    'A proper cuppa at last — very refined, Butler. 👑',
  ],
  raja: [
    'Mmm, smells like turbo zoomie fuel! Can cats have a tiny sniff?! 👼',
    'Ooh, relaxing with a brew! Once you put that mug down, game on! 👼',
    'Sip, sip, sip — then chase me around the Living Room, Kandy!! 👼',
  ],
  billie: [
    'HMPH. Well-earned coffee break. Perimeter is secure while you relax. 👼',
    'Solid mug grip — zero spills detected. Carry on, Kandy. 👼',
    'Coffee break logged. Try not to leave the mug near the edge. 👼',
  ],
  milo: [
    'YIP!! Cozy coffee break!! Can I curl up right beside you, Kandy?! 🎀',
    'WOOF!! Looks like a 10/10 brew!! Any biscuits left for Milo?! 🎀',
    'Best part of the day — chilling together while you sip your coffee!! 🎀',
  ],
};

export function pickPetRoutineComment(
  petId: RoutinePetId,
  context: RoutineCommentContext,
  rand: () => number = Math.random
): string {
  const pool =
    context === 'toilet_poo'
      ? TOILET_POO_COMMENTS[petId]
      : context === 'toilet_pee'
        ? TOILET_PEE_COMMENTS[petId]
        : context === 'coffee_make'
          ? COFFEE_MAKE_COMMENTS[petId]
          : COFFEE_DRINK_COMMENTS[petId];
  const idx = Math.floor(rand() * pool.length) % pool.length;
  return pool[idx];
}
