import type { SoundEffectId } from '../audio/SoundEngine';

export type AffectionPetId = 'rani' | 'raja' | 'billie' | 'milo';
export type AffectionHelperId = 'kandy' | 'raja' | 'billie' | 'milo';
export type TugCatId = 'raja' | 'billie' | 'rani';

export const AFFECTION_ACTOR_META: Record<
  AffectionPetId | 'kandy',
  { label: string; color: string; sfx?: SoundEffectId }
> = {
  kandy: { label: '👓 Kandy', color: '#d97706' },
  rani: { label: '👑 Queen Rani', color: '#9d174d', sfx: 'meow_rani' },
  raja: { label: '👼 Raja', color: '#ca8a04', sfx: 'meow_raja' },
  billie: { label: '👼 Billie', color: '#334155', sfx: 'meow_billie' },
  milo: { label: '🎀 Milo', color: '#0d9488', sfx: 'bark_milo' },
};

const lastPickedByKey = new Map<string, number>();

function pickDistinct(key: string, lines: readonly string[]): string {
  if (lines.length === 0) return '';
  if (lines.length === 1) return lines[0];
  const prev = lastPickedByKey.get(key) ?? -1;
  let idx = Math.floor(Math.random() * lines.length);
  if (idx === prev) idx = (idx + 1) % lines.length;
  lastPickedByKey.set(key, idx);
  return lines[idx];
}

// ==================== 1. BELLY-UP FLOOR ROLL & AFFECTION DIALOGUE ====================

const BELLY_ROLL_REQUEST_POOLS: Record<AffectionPetId, readonly string[]> = {
  rani: [
    'Royal tummy presentation! You have EXACTLY three seconds to adore my silky belly — gentle strokes ONLY! 👑',
    'Behold the finest tortoiseshell belly in the street! Attend to Her Majesty at once! 👑✨',
    'I have graciously rolled onto my royal back. Worship this fluff — and do NOT muss the tiara! 👑',
    'Belly-rub audience is now open! Soft, reverent pampering required immediately! 👑',
  ],
  raja: [
    'LOOK AT THIS MAGNIFICENT FLUFFY BELLY!! Somebody rub it RIGHT NOW!! 👼✨',
    'Oops, totally fell onto my back by accident! Definitely NOT begging for tummy pats!! 👼😜',
    'BELLY UP!! Warning: includes complimentary turbo purrs and silly rabbit kicks!! 👼💛',
    'Free fluffy belly-rub buffet open right here on the floor!! Any takers?! 👼✨',
  ],
  billie: [
    'I am NOT asking for belly rubs. I merely happen to be upside down... fine, two rubs. 👼',
    'HMPH. Security patrol is exhausting. If someone happens to scritch my tummy, I will allow it. 👼',
    'Purely tactical belly exposure. One calm, dignified chin-and-tummy rub authorised. 👼',
    'Don’t make a big song and dance about it... just a nice quiet belly scritch, alright? 👼',
  ],
  milo: [
    'BELLY UP!! RUB MY TUMMY RUB MY TUMMY!! 🎀🐾',
    'YIP!! Look at my blue-merle belly!! Who wants to give Milo tickles?! 🎀✨',
    'ROLLING OVER!! Certified good boy awaiting maximum tummy scritches right here!! 🎀🐾',
    'AWOO!! Tummy emergency!! Urgent belly rubs needed immediately!! 🎀💛',
  ],
};

const RANI_MOCK_BELLY_POOLS: Record<Exclude<AffectionPetId, 'rani'>, readonly string[]> = {
  raja: [
    'Honestly, Raja — flailing on the floor like an upturned beetle? Utterly undignified! 👑🙄',
    'Hmph! Showing off a tabby belly like a commoner? Royalty does NOT rub peasants’ tummies! 👑',
    'Put your paws down, Raja. Have some decorum in my kingdom! 👑😤',
  ],
  billie: [
    'Oh dear, Billie — even the guard cat is rolling around begging for rubs? Tragic! 👑🙄',
    'I shall pretend I did not witness that, Billie. Royalty certainly won’t oblige! 👑',
    'A dignified tomcat lying upside down? Honestly, what is this household coming to! 👑',
  ],
  milo: [
    'Rolling on MY floor like a furry pancake, Milo? Absolutely NOT getting royal pats! 👑🙄',
    'Ugh, dog belly exposure! Shoo — I’m far too regal to tickle a Chihuahua! 👑😤',
    'Honestly, Milo, zero royal composure! Keep wiggling by yourself! 👑',
  ],
};

const PET_OBLIGE_BELLY_POOLS: Record<Exclude<AffectionHelperId, 'kandy'>, readonly string[]> = {
  raja: [
    'Boop-boop!! Soft playful paw pats and cheek rubs for your belly!! 👼💛',
    'Hehe, gentle tabby tickle-pats incoming!! Best cuddle buddy in the house!! 👼✨',
    'Coming right over for nose-boops and cosy purr cuddles!! 👼♥',
  ],
  billie: [
    'Alright, alright... gentle big-brother head-nuzzle and a tidy groom for you. *purrrr* 👼♥',
    'There you go — proper soothing ear-lick and warm head-boop. *rumble purr* 👼',
    'Never say Officer Billie doesn’t look after the family... cosy nuzzles incoming. 👼♥',
  ],
  milo: [
    'YIP!! Giving you happy puppy kisses and gentle nose-boops!! *wag wag* 🎀♥',
    'WOOF!! Official best-friend belly-tickle patrol reporting for duty!! 🎀🐾',
    'Yay, cuddle time!! Gentle tiny puppy licks and happy tail wags!! 🎀✨',
  ],
};

const PET_ENJOY_PET_AFFECTION_POOLS: Record<AffectionPetId, readonly string[]> = {
  rani: [
    'Purrrrr... acceptable royal grooming, peasant. You may continue! 👑♥',
    'Oh, very well — those gentle nose-boops ARE rather pleasant... *purr* 👑✨',
    'Hmph... *soft royal purring* ...adequate devotion to Her Majesty! 👑',
  ],
  raja: [
    'PURRRRR!! Hehe that tickles!! Best tummy-pat buddy EVER!! 👼♥',
    'YES!! Turbo purr motor engaged!! *happy paw-kneading* Don’t stop!! 👼✨',
    'Aww yeah, cozy floor cuddles!! 10/10 best brotherly love!! 👼💛',
  ],
  billie: [
    '*Deep rumble purr* ...Okay, that’s genuinely nice. Good lad. 👼♥',
    'Hmph... *purrrrr* ...alright, I’ll allow five more seconds of head-boops. 👼',
    '*Eyes happily half-closed* ...Nothing beats a peaceful family nuzzle. 👼♥',
  ],
  milo: [
    'YIP YIP!! *kicking back leg happily* BEST FRIENDS FOREVER!! 🎀♥',
    'Hehe that tickles my merle belly!! More nose-boops please!! 🎀✨',
    'AWOO!! Happy tail-wag overload!! Love you guys!! 🎀🐾',
  ],
};

const KANDY_EXTRA_AFFECTION_POOLS: Record<AffectionPetId, readonly string[]> = {
  rani: [
    'Who’s the prettiest royal tummy in the whole street? Gentle velvet strokes ONLY, Your Majesty! 👑♥',
    'Five-star butler belly pampering & chin tickles for Queen Rani — careful of the tiara! 👑✨',
    'Aww, look at that creamy royal paw! Extra-soft royal belly strokes coming right up! 👑',
    'VIP tummy spa for Her Majesty — gentle strokes and zero roughhousing! 👑♥',
  ],
  raja: [
    'BONGO-BELLY TIME, RAJA!! *pat-pat-pat* Look at those silly happy rabbit kicks!! 😂👼',
    'Who’s my goofy little tabby fluffball?! Mega playful tickle-belly wrestle!! 👼💛',
    'Turbo-purr button found!! Gentle silly tummy drums for the cheekiest lad in the house! 👼✨',
    'Look at that little pink blep while getting mega belly scritches!! Good boy Raja!! 👼♥',
  ],
  billie: [
    'Good lad Billie, best guard cat in the street — big slow soothing belly scritches! 👼♥',
    'There’s my handsome broad tomcat! Deep cosy tummy massage & under-chin scritches! 👼',
    'Off-duty cuddle session, Officer Billie — listen to that massive rumble purr! 👼♥',
    'Best wise old boy in the kingdom — slow gentle belly rubs & ear scritches! 👼✨',
  ],
  milo: [
    'Who’s a good tiny blue-merle wiggle-worm?! Tickle-tickle-tickle that puppy belly!! 🎀🐾',
    'OH YES!! Mega tummy scritches for my best little mate Milo!! Look at that back leg thumping!! 🎀😂',
    'Maximum goofy baby-talk belly rubs!! 100/10 BEST BOY IN THE WORLD!! 🎀♥',
    'Big bouncy puppy tummy tickles — right behind those giant radar ears too!! 🎀✨',
  ],
};

const PET_ENJOY_KANDY_RUB_POOLS: Record<AffectionPetId, readonly string[]> = {
  rani: [
    'Purrrrr... NOW that is five-star royal butler service, Kandy! 👑♥',
    'Mmm... *blissful royal purr* ...you have earned a rare Queen Rani smile, Kandy! 👑✨',
    'Oh YES, right under the chin — you truly know how to pamper Royalty! 👑♥',
  ],
  raja: [
    'BWAHAHA!! BONGO BELLY!! *happy air-kicks* Don’t ever stop, Kandy!! 👼♥',
    'PURR-ENGINE AT 10,000 RPM!! Best tummy-drum human in the universe!! 👼✨',
    'HEHEHE!! *wiggling upside down* Again!! Do the tickle-wrestle again, Kandy!! 👼💛',
  ],
  billie: [
    '*RUMBLE PURRRRR* ...Yeah, alright Kandy, you’ve definitely got the magic scritch hands. 👼♥',
    '*Blissful slow blink* ...Best cosy tummy massage on the whole street, mate. 👼',
    '*Deep contented purr* ...Five stars, Kandy. Officially patrol-approved. 👼♥',
  ],
  milo: [
    'YIP YIP YIP!! *furiously kicking back leg* BEST HUMAN BEST TUMMY RUBS EVER!! 🎀♥',
    'AWOO!! I LOVE YOU KANDY!! TICKLE MY MERLE BELLY AGAIN!! 🎀✨',
    'HEHEHE!! *maximum happy wiggle* MY TAIL IS GOING SUPERSONIC!! 🎀🐾',
  ],
};

const BELLY_NO_TAKERS_POOLS: Record<AffectionPetId, readonly string[]> = {
  rani: ['Hmph! Nobody came to worship my royal tummy? Peasants are FIRED! 👑😤'],
  raja: ['Aw, nobody rubbed the belly! Fine, back to causing mischief! 👼😜'],
  billie: ['Hmph. Good — I didn’t really want belly rubs anyway. 👼'],
  milo: ['Aww, everyone’s busy... okay, Milo will stretch and try again later! 🎀'],
};

export function pickBellyRollRequest(petId: AffectionPetId): string {
  return pickDistinct(`belly_req:${petId}`, BELLY_ROLL_REQUEST_POOLS[petId]);
}

export function pickRaniBellyMock(targetId: Exclude<AffectionPetId, 'rani'>): string {
  return pickDistinct(`belly_mock:${targetId}`, RANI_MOCK_BELLY_POOLS[targetId]);
}

export function pickPetObligeLine(helperId: Exclude<AffectionHelperId, 'kandy'>): string {
  return pickDistinct(`belly_oblige:${helperId}`, PET_OBLIGE_BELLY_POOLS[helperId]);
}

export function pickPetEnjoyPetLine(petId: AffectionPetId): string {
  return pickDistinct(`belly_enjoy_pet:${petId}`, PET_ENJOY_PET_AFFECTION_POOLS[petId]);
}

export function pickKandyBellyRubLine(petId: AffectionPetId): string {
  return pickDistinct(`belly_kandy:${petId}`, KANDY_EXTRA_AFFECTION_POOLS[petId]);
}

export function pickPetEnjoyKandyLine(petId: AffectionPetId): string {
  return pickDistinct(`belly_enjoy_kandy:${petId}`, PET_ENJOY_KANDY_RUB_POOLS[petId]);
}

export function pickBellyNoTakersLine(petId: AffectionPetId): string {
  return pickDistinct(`belly_none:${petId}`, BELLY_NO_TAKERS_POOLS[petId]);
}

// ==================== 2. MILO RAINBOW TUG ROPE DIALOGUE ====================

const MILO_TUG_INVITE_POOLS: Record<TugCatId, readonly string[]> = {
  raja: [
    'YIP!! Hey Raja! Got my rainbow tug rope — wanna play best of 3?! 🌈🎀',
    'WOOF!! Raja!! Rainbow tug-of-war time!! Come to the Living Room!! 🌈🎀',
  ],
  billie: [
    'YIP!! Billie!! Fancy 3 quick games of rainbow tug-of-war?! 🌈🎀',
    'Hey Officer Billie!! Test your strength on my rainbow tug rope?! 🌈🎀',
  ],
  rani: [
    'Hey Queen Rani!! Wanna play rainbow tug rope with me?! Please?! 🌈👑🎀',
    'YIP!! Your Majesty! Rainbow tug-of-war in the Living Room?! 🌈👑🎀',
  ],
};

const CAT_TUG_REFUSE_POOLS: Record<TugCatId, readonly string[]> = {
  raja: [
    'Nah, saving my legs for zoomies right now! Ask someone else, Milo! 👼',
    'Not right now, Milo — busy plotting my next toilet-paper heist! 👼😜',
  ],
  billie: [
    'Not right now, little lad — busy keeping an eye on the perimeter. 👼',
    'Pass for now, Milo. My jaws are off duty! 👼',
  ],
  rani: [
    'Chew on a slobbery rainbow rope?! Do I LOOK like a dog?! Hard pass! 👑🙄',
    'Absolutely NOT, Milo! Royalty does not play tug-of-war! 👑😤',
  ],
};

const CAT_TUG_ACCEPT_POOLS: Record<TugCatId, readonly string[]> = {
  raja: [
    'OH YOU’RE ON, MILO!! Best of 3 in the Living Room — prepare to get tugged!! 🌈👼',
    'RAINBOW TUG-OF-WAR?! YES!! Let’s take it to center stage!! 🌈👼',
  ],
  billie: [
    'Alright, little mate — 3 quick games! Let’s see what you’ve got! 🌈👼',
    'Hmph, fair enough — best of 3 in the Living Room. Hold tight, Milo! 🌈👼',
  ],
  rani: [
    'Oh, VERY well... grip that rope tightly, Milo. This is going to be hilarious! 👑😏',
    'Fine! Meet me in the Living Room — let’s see how well you polish wood floors! 👑😏',
  ],
};

const MILO_TUG_SULK_POOLS: readonly string[] = [
  '*Sigh...* Nobody wants to play rainbow tug-of-war with Milo... 🥺🌈',
  'Fine... put my rainbow rope back by my ball and sulk for a bit... 🥺🎀',
  'All three cats said no... *droopy Chihuahua ears* ...poor Milo... 🥺🌈',
];

const RANI_DRAG_LINES: readonly string[] = [
  'Hehe, hold tight, Milo — Royal Floor-Polishing Express coming through!! 👑😂',
  'Look everyone — I’ve invented a fluffy blue-merle mop!! 👑😂',
];

const MILO_DRAGGED_LINES: readonly string[] = [
  'WHOA!! HEY!! I’M UPSIDE DOWN!! WHY AM I SLIDING ACROSS THE FLOOR?! 🎀😵',
  'YIP!! QUEEN RANI STOOOP — MY MERLE BACK IS SHINING THE FLOORBOARDS!! 🎀😂',
];

const RANI_LAUGH_OFF_LINES: readonly string[] = [
  'Hahaha!! Easiest victory ever — thanks for buffing the floorboards, Milo! 👑😂',
  'Hahahaha!! Royal champion undefeated! Catch you later, little mop! 👑😂',
];

export function pickMiloTugInvite(catId: TugCatId): string {
  return pickDistinct(`tug_inv:${catId}`, MILO_TUG_INVITE_POOLS[catId]);
}

export function pickCatTugRefuse(catId: TugCatId): string {
  return pickDistinct(`tug_ref:${catId}`, CAT_TUG_REFUSE_POOLS[catId]);
}

export function pickCatTugAccept(catId: TugCatId): string {
  return pickDistinct(`tug_acc:${catId}`, CAT_TUG_ACCEPT_POOLS[catId]);
}

export function pickMiloTugSulk(): string {
  return pickDistinct('tug_sulk', MILO_TUG_SULK_POOLS);
}

export function pickRaniDragLine(): string {
  return pickDistinct('tug_rani_drag', RANI_DRAG_LINES);
}

export function pickMiloDraggedLine(): string {
  return pickDistinct('tug_milo_dragged', MILO_DRAGGED_LINES);
}

export function pickRaniLaughOffLine(): string {
  return pickDistinct('tug_rani_laugh', RANI_LAUGH_OFF_LINES);
}
