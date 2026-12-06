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
    'Do NOT spill a single drop of coffee on this leather sofa, Kandy. 👑',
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

export type IntruderWitnessId = 'kandy' | 'rani' | 'raja' | 'milo';

export interface IntruderWitnessMeta {
  label: string;
  color: string;
  sfx?: SoundEffectId;
}

export const INTRUDER_WITNESS_META: Readonly<Record<IntruderWitnessId, IntruderWitnessMeta>> = {
  kandy: { label: '👓 Kandy', color: '#d97706' },
  rani: { label: '👑 Queen Rani', color: '#9d174d', sfx: 'meow_rani' },
  raja: { label: '👼 Raja', color: '#ca8a04', sfx: 'meow_raja' },
  milo: { label: '🎀 Milo', color: '#0d9488', sfx: 'bark_milo' },
};

const INTRUDER_PANIC_LINES: Readonly<Record<IntruderWitnessId, readonly string[]>> = {
  kandy: [
    'INTRUDER!! HELP!! BILLIE, GET THAT GINGER CAT OUT!! 😱',
    'WHOA — GINGER INTRUDER IN THE KITCHEN!! SAVE ME, BILLIE!! 🏃',
    'HELP!! INTRUDER AT THE BOWLS!! CALLING OFFICER BILLIE!! 😱',
  ],
  rani: [
    'INTRUDER!! A COMMON STRAY IN MY KITCHEN?! HELP!! SAVE ROYALTY!! 👑😱',
    'SHOO!! SOMEBODY SAVE ME!! OFFICER BILLIE, REMOVE THIS PEASANT AT ONCE!! 👑',
    'HELP!! GINGER INTRUDER!! ROYALTY IS RETREATING TO SAFETY!! 👑😱',
  ],
  raja: [
    'AAAH!! GINGER INTRUDER!! HELP!! SAVE ME, BILLIE!! 🙀👼',
    'INTRUDER ALERT!! HE’S AFTER OUR BISCUITS!! BILLIE, HELP!! 🙀',
    'RUN FOR COVER!! GINGER CAT IN THE KITCHEN!! SAVE US, BILLIE!! 🙀👼',
  ],
  milo: [
    'YIP!! INTRUDER!! HELP!! SAVE ME, BILLIE!! 🎀😱',
    'EEP!! BIG GINGER CAT IN THE KITCHEN!! HELP!! RUNNING FOR COVER!! 🎀',
    'INTRUDER ALERT!! BILLIE!! SAVE US FROM THE GINGER CAT!! 🎀😱',
  ],
};

const INTRUDER_WALK_IN_PANIC_LINES: Readonly<Record<IntruderWitnessId, readonly string[]>> = {
  kandy: [
    'WHOA — NOPE!! WRONG TIME TO WALK INTO THE KITCHEN!! INTRUDER!! 😱🏃',
    'HOLD ON — GINGER INTRUDER & POLICE ALERT?! GETTING OUT OF BILLIE’S WAY!! 😱',
    'YIKES!! DID NOT EXPECT AN INTRUDER IN HERE!! HELP, BILLIE!! 🏃',
  ],
  rani: [
    'GOOD HEAVENS!! AN INTRUDER IN MY KITCHEN RIGHT NOW?! RETREATING AT ONCE!! 👑😱',
    'NOPE!! ROYALTY IS NOT WALKING INTO A POLICE RAID!! SAVE ME, BILLIE!! 👑🏃',
    'EEK!! WHY IS THAT GINGER PEASANT STILL IN MY KITCHEN?! HELP!! 👑😱',
  ],
  raja: [
    'WHOA!! SKRRRT — WRONG ROOM!! GINGER INTRUDER & POLICE SIREN!! HELP!! 🙀🏃',
    'NOPE NOPE NOPE!! WALKED RIGHT INTO AN INTRUDER RAID!! SAVE ME, BILLIE!! 🙀👼',
    'AAAH!! GINGER CAT STILL IN HERE?! BOLTING BACK TO THE LIVING ROOM!! 🙀🏃',
  ],
  milo: [
    'YIP!! WHOA — BRAKES ON!! GINGER INTRUDER IN THE KITCHEN!! HELP, BILLIE!! 🎀😱',
    'EEP!! BAD TIME TO VISIT THE BOWLS!! RUNNING BACK BEHIND THE SOFA!! 🎀🏃',
    'NOPE!! POLICE SIREN & GINGER CAT!! SAVE ME, OFFICER BILLIE!! 🎀😱',
  ],
};

const BILLIE_PRAISE_AFTER_FLEE: Readonly<Record<IntruderWitnessId, readonly string[]>> = {
  kandy: [
    'Phew!! Thank you, Officer Billie — you saved the kitchen!! 🚓💙',
    'What a legend, Billie!! Fastest police halo in the house — cheers, mate!! 👏',
    'Thank goodness for you, Billie!! That ginger rascal didn’t stand a chance!! 🙌',
  ],
  rani: [
    'Magnificent work, Officer Billie!! Royalty officially commends your bravery! 👑💙',
    'Thank you, Billie! That ginger scoundrel shall never trouble my kitchen again! 👑✨',
    'Splendid policing, Billie — you have earned extra salmon treats from the Crown! 👑',
  ],
  raja: [
    'WOOHOO!! THANK YOU, BILLIE!! YOUR SPINNING POLICE HALO WAS SO COOL!! 🚓👼',
    'YOU SAVED US, BILLIE!! Best security bro in the universe!! 👼💙',
    'YESSS!! Billie sent that ginger cat packing!! You’re my hero, Billie!! 👼✨',
  ],
  milo: [
    'YIP!! THANK YOU, OFFICER BILLIE!! YOU SAVED ME!! BEST POLICE CAT EVER!! 🎀🚓',
    'WOOF!! My hero Billie!! That flashing red-and-blue halo scared him right off!! 🎀💙',
    'PHEW!! Thanks for rescuing us, Billie!! No more shaking behind the sofa!! 🎀✨',
  ],
};

const BILLIE_THANKS_DOWNSTAIRS: Readonly<Record<IntruderWitnessId, readonly string[]>> = {
  kandy: [
    'Top security duty as always, Billie — thank you for guarding the house! 👏💙',
    'Cheers, Officer Billie! Kitchen perimeter back to 100% safe! 🚓',
    'Brilliant job ejecting that ginger intruder, Billie — thank you, lad! 🙌',
  ],
  rani: [
    'Well done, Billie — thank you for protecting my royal estate! 👑💙',
    'Most impressive siren work, Billie. The palace thanks you for your service! 👑',
    'Thank you for keeping riff-raff out of my kitchen, Officer Billie! 👑✨',
  ],
  raja: [
    'Awesome job, Billie!! Thanks for guarding our cat biscuits!! 👼🚓',
    'Way to go, Officer Billie!! That spinning red-and-blue halo is EPIC!! 👼💙',
    'Thanks for keeping the house safe, Billie!! High-paw!! 👼✨',
  ],
  milo: [
    'YIP!! Good job, Officer Billie!! Thank you for chasing the intruder away!! 🎀🚓',
    'WOOF!! Thank you for protecting our home, Billie!! Best guard cat ever!! 🎀💙',
    'Tail wags for Officer Billie!! Thanks for keeping the kitchen safe!! 🎀✨',
  ],
};

export function pickIntruderPanicLine(
  id: IntruderWitnessId,
  walkedInDuringAlert = false,
  rand: () => number = Math.random
): string {
  const pool = walkedInDuringAlert
    ? INTRUDER_WALK_IN_PANIC_LINES[id]
    : INTRUDER_PANIC_LINES[id];
  return pool[Math.floor(rand() * pool.length) % pool.length];
}

export function pickBilliePraiseLine(
  id: IntruderWitnessId,
  wasFleeingKitchen: boolean,
  rand: () => number = Math.random
): string {
  const pool = wasFleeingKitchen ? BILLIE_PRAISE_AFTER_FLEE[id] : BILLIE_THANKS_DOWNSTAIRS[id];
  return pool[Math.floor(rand() * pool.length) % pool.length];
}

export type CatWitnessId = 'rani' | 'raja' | 'billie';

const CAT_DISGUST_TEDDY_LINES: Readonly<Record<CatWitnessId, readonly string[]>> = {
  rani: [
    'OH GOOD HEAVENS!! MY ROYAL EYES!! Milo, have you NO dignity whatsoever?! 👑🤢',
    'ABSOLUTELY REVOLTING!! Shield Royalty’s gaze from that dog and his teddy!! 👑🙈',
    'Ugh, utterly uncouth!! Kandy, please come deal with this dreadful spectacle!! 👑🤢',
    'How vulgar! Right in the middle of my Living Room carpet!! 👑😤',
  ],
  raja: [
    'EWWW MILO!! NOT IN THE MIDDLE OF THE LIVING ROOM!! GROSS!! 👼🤢',
    'BRO WHAT ARE YOU DOING TO MR. TEDDY?! MY EYES!! 🙈👼',
    'YUCK!! I am NEVER playing near that teddy bear ever again!! 🤢👼',
    'BLEURGH!! Get a room, Milo — this is where we do zoomies!! 👼🤢',
  ],
  billie: [
    'HMPH. My eyes. Logging a Category-5 household decency violation. 👼🤢',
    'Disgusting. Step away from the teddy bear immediately, dog. Zero dignity. 👼🙄',
    'I have escorted stray intruders with better manners than this. HMPH. 👼🤢',
    'Gross. Honestly, where is Kandy with the spray bottle when you need him?! 👼😤',
  ],
};

const KANDY_GENTLE_SPRAY_LINES: readonly string[] = [
  'Psst! Psst! Come on now, Milo — gently, lad, leave poor Teddy alone! 💦',
  'Oi, cheeky boy — psst! No humping Teddy in the Living Room, alright? Pop him back! 💦',
  'Haha, caught red-pawed! Psst! Put Teddy back in your corner, Milo, good boy! 💦',
];

const MILO_APOLOGY_LINES: readonly string[] = [
  'Yip... sorry Kandy! 🥺 I got carried away — taking Mr. Teddy straight back! 🎀',
  'Eep, wet nose! Sorry Kandy... 🥺 Putting Teddy back in my corner right now! 🎀',
  'Oops! Caught me! Sorry Kandy — I’ll be a good boy and put Teddy away! 🥺🎀',
];

const MILO_HAPPY_FINISH_LINES: readonly string[] = [
  'YIP!! TA-DA!! Phew — best 5 seconds EVER!! Feeling SO happy with myself!! 🎀✨',
  'WOOF!! Mission accomplished!! What a fantastic teddy — back to my corner we go!! 🎀😎',
  'HEHE!! Good boy, Milo!! Best cuddle workout ever — popping Teddy back home now!! 🎀✨',
];

export function pickCatDisgustTeddyLine(
  catId: CatWitnessId,
  rand: () => number = Math.random
): string {
  const pool = CAT_DISGUST_TEDDY_LINES[catId];
  return pool[Math.floor(rand() * pool.length) % pool.length];
}

export function pickKandyGentleSprayLine(rand: () => number = Math.random): string {
  return KANDY_GENTLE_SPRAY_LINES[Math.floor(rand() * KANDY_GENTLE_SPRAY_LINES.length)];
}

export function pickMiloApologyLine(rand: () => number = Math.random): string {
  return MILO_APOLOGY_LINES[Math.floor(rand() * MILO_APOLOGY_LINES.length)];
}

export function pickMiloHappyFinishLine(rand: () => number = Math.random): string {
  return MILO_HAPPY_FINISH_LINES[Math.floor(rand() * MILO_HAPPY_FINISH_LINES.length)];
}

const RAJA_TP_UNRAVEL_LINES: readonly string[] = [
  'WHOA!! INFINITE WHITE RIBBON!! BEST TOY IN THE WHOLE HOUSE!! 🧻👼',
  'SPIN! SPIN! SPIN!! Look how fast the loo roll goes!! 🧻✨',
  'PAPER SNOWSTORM IN THE BATHROOM!! WOOHOO!! 🧻👼',
];

const RAJA_TP_INNOCENT_LINES: readonly string[] = [
  'Oops, gravity did it!! Blep! 👅👼',
  'Wasn’t me, Kandy — the toilet roll just exploded by itself! 👼✨',
  'Look how shiny my angel halo is... totally innocent! 👅👼',
];

const KANDY_TP_CLEAN_LINES: readonly string[] = [
  'RAJA!! Not the toilet roll AGAIN!! Honestly, every single week!! 🧻😅',
  'Oh brilliant — bathroom snowstorm courtesy of our angel cat... let me roll this up! 🧻',
  'Raja, mate! That was a brand new loo roll!! Tidying it back up now... 🧻😅',
];

const BATHROOM_TP_WITNESS_LINES: Readonly<Record<'rani' | 'billie' | 'milo', readonly string[]>> = {
  rani: [
    'Honestly Raja — shredded paper all over my pristine bathroom tiles?! 👑😤',
    'Utterly chaotic! Kandy, attend to this loo roll disaster at once! 👑🧻',
  ],
  billie: [
    'HMPH. Another toilet roll defeated in combat. Zero remorse on that face. 👼',
    'Bathroom perimeter compromised by shredded tissue. Classic Raja. 👼🧻',
  ],
  milo: [
    'YIP!! PAPER SNOW!! Can I pounce in the loo roll pile too, Raja?! 🎀🧻',
    'WOOF!! Whoa, Raja made a giant white streamer in the bathroom!! 🎀✨',
  ],
};

const RAJA_LASER_CHASE_LINES: readonly string[] = [
  'EK-EK-EK!! I SEE THE RED DOT!! GOTCHA—WAIT, WHERE’D IT GO?! 🔴👼',
  'HOLD STILL, TINY RED BUG!! TURBO POUNCE ENGAGED!! 🔴⚡',
  'WHOA!! IT’S ON THE FLOOR — NOW IT’S OVER THERE!! MINE!! 🔴👼',
];

export function pickRajaTpUnravelLine(rand: () => number = Math.random): string {
  return RAJA_TP_UNRAVEL_LINES[Math.floor(rand() * RAJA_TP_UNRAVEL_LINES.length)];
}

export function pickRajaTpInnocentLine(rand: () => number = Math.random): string {
  return RAJA_TP_INNOCENT_LINES[Math.floor(rand() * RAJA_TP_INNOCENT_LINES.length)];
}

export function pickKandyTpCleanLine(rand: () => number = Math.random): string {
  return KANDY_TP_CLEAN_LINES[Math.floor(rand() * KANDY_TP_CLEAN_LINES.length)];
}

export function pickBathroomTpWitnessLine(
  id: 'rani' | 'billie' | 'milo',
  rand: () => number = Math.random
): string {
  const pool = BATHROOM_TP_WITNESS_LINES[id];
  return pool[Math.floor(rand() * pool.length) % pool.length];
}

export function pickRajaLaserChaseLine(rand: () => number = Math.random): string {
  return RAJA_LASER_CHASE_LINES[Math.floor(rand() * RAJA_LASER_CHASE_LINES.length)];
}

export type MirrorGiggleWitnessId = 'kandy' | 'raja' | 'billie' | 'milo';

const MIRROR_GIGGLE_WITNESS_META: Readonly<
  Record<MirrorGiggleWitnessId, { label: string; color: string; sfx?: SoundEffectId }>
> = {
  kandy: { label: '👓 Kandy', color: '#d97706' },
  raja: { label: '👼 Raja', color: '#ca8a04', sfx: 'meow_raja' },
  billie: { label: '👼 Billie', color: '#334155', sfx: 'meow_billie' },
  milo: { label: '🎀 Milo', color: '#0d9488', sfx: 'bark_milo' },
};

const MIRROR_GIGGLE_LINES: Readonly<Record<MirrorGiggleWitnessId, readonly string[]>> = {
  kandy: [
    'Haha *snigger* — oh no Rani, the mirror actually picked Lacey!! Classic!! 😂',
    'Pfft!! *giggle* Rani’s face when Lacey popped up in the mirror — priceless!! 😂',
    'Haha, don’t shoot the messenger, Your Majesty — *snigger*!! 😂🪞',
  ],
  raja: [
    'HEHEHE!! *snigger* Even the magic mirror says Lacey’s prettier than Her Majesty!! 🤭👼',
    'BWAHAHA!! *giggle* Rani just got roasted by the bathroom mirror!! 🤭👼',
    'Pfft!! *snigger* Uh-oh, Rani’s tiara is steaming over Lacey again!! 🤭👼',
  ],
  billie: [
    'Hmph... *snigger*... Tough break, Your Majesty. Mirror doesn’t lie. 🤭👼',
    '*quiet chuckle* Pfft. Full royal meltdown over Lacey. Classic. 🤭👼',
    'Hmph... *giggle*... Never ask a magic mirror a question you aren’t ready for. 🤭👼',
  ],
  milo: [
    'YIP HEHE!! *giggle* The mirror showed Lacey and Rani went SO mad!! 🤭🎀',
    'HEHE!! *snigger* Don’t glare at me, Rani — that was SO funny!! 🤭🎀',
    'Pfft!! *giggle* Even the bathroom mirror loves Lacey!! Teehee!! 🤭🎀',
  ],
};

export function getMirrorGiggleWitnessMeta(id: MirrorGiggleWitnessId) {
  return MIRROR_GIGGLE_WITNESS_META[id];
}

export function pickMirrorGiggleLine(
  id: MirrorGiggleWitnessId,
  rand: () => number = Math.random
): string {
  const pool = MIRROR_GIGGLE_LINES[id];
  return pool[Math.floor(rand() * pool.length) % pool.length];
}
