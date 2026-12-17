import type { AffectionPetId } from '../dialogue/petAffectionAndTug';
import type { TimeOfDay, WeatherKind } from '../dialogue/types';
import type { HouseholdCharacterId } from '../render/CharacterRig';
import type { CharacterAgent } from '../sim/CharacterAgent';
import type {
  ActivityAgents,
  ActivityCallbacks,
  HouseholdActivityDirector,
} from '../sim/HouseholdActivityDirector';
import type { NavGrid } from '../sim/NavGrid';
import type { PetBehaviorDirector } from '../sim/PetBehaviorDirector';
import type { TabletopPropManager } from '../sim/TabletopPropManager';
import type { WorldRegistry } from '../sim/WorldRegistry';
import type { QueuedManualAction } from './ManualActionQueue';

export interface CharacterPillActionItem {
  id: string;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}

export type PillManualActionSubmission = Omit<QueuedManualAction, 'onStarted' | 'onDropped'> & {
  ownerLabel: string;
  immediateToast?: string;
  queuedStartToast?: string;
  droppedToast?: string;
};

export interface CharacterPillActionDeps {
  navGrid: NavGrid;
  worldRegistry: WorldRegistry;
  propManager: TabletopPropManager;
  agentById: Record<HouseholdCharacterId, CharacterAgent>;
  agents: CharacterAgent[];
  activityAgents: ActivityAgents;
  activityDirector: HouseholdActivityDirector;
  activityCallbacks: ActivityCallbacks;
  petDirector: PetBehaviorDirector;
  getWeather: () => WeatherKind;
  getTimeOfDay: () => TimeOfDay;
  onSparkChat?: () => void;
  isAgentFree: (agent: CharacterAgent) => boolean;
  submitManualAction: (opts: PillManualActionSubmission) => void;
  commandAgentToFurniture: (
    agent: CharacterAgent,
    defIds: readonly string[],
    preferredSlotIds: readonly string[],
    label: string,
    dedupeKey: string
  ) => void;
}

const PILL_TITLES: Record<HouseholdCharacterId, string> = {
  kandy: '👓 Kandy — Behaviours',
  rani: '👑 Queen Rani — Behaviours',
  raja: '👼 Raja — Behaviours',
  billie: '👼 Billie — Behaviours',
  milo: '🎀 Milo — Behaviours',
};

function pickNearestIndoorPetForBellyRub(
  kandy: CharacterAgent,
  agentById: Record<HouseholdCharacterId, CharacterAgent>
): AffectionPetId {
  const candidates: AffectionPetId[] = ['milo', 'raja', 'billie', 'rani'];
  let bestId: AffectionPetId = 'milo';
  let bestScore = Infinity;
  for (const id of candidates) {
    const pet = agentById[id];
    if (pet.isOutdoors || pet.onStairs) continue;
    const dist =
      Math.hypot(pet.position.x - kandy.position.x, pet.position.z - kandy.position.z) +
      Math.abs(pet.floor - kandy.floor) * 10;
    // Slightly favour affectionate pets (Milo/Raja/Billie) over aloof Queen Rani when close
    const score = id === 'rani' ? dist + 4 : dist;
    if (score < bestScore) {
      bestScore = score;
      bestId = id;
    }
  }
  return bestId;
}

/**
 * Builds the right-click / long-press behaviour menu for a bottom character pill.
 * Every selectable behaviour queues cleanly through `ManualActionQueue` so nothing is ever
 * silently dropped when a character is mid-stairs, outdoors, or busy in another routine.
 */
export function buildCharacterPillActions(
  agentId: HouseholdCharacterId,
  deps: CharacterPillActionDeps
): { title: string; actions: CharacterPillActionItem[] } {
  const {
    navGrid,
    worldRegistry,
    propManager,
    agentById,
    agents,
    activityAgents,
    activityDirector,
    activityCallbacks,
    petDirector,
    getWeather,
    getTimeOfDay,
    onSparkChat,
    isAgentFree,
    submitManualAction,
    commandAgentToFurniture,
  } = deps;

  const title = PILL_TITLES[agentId];

  if (agentId === 'kandy') {
    const kandy = agentById.kandy;
    return {
      title,
      actions: [
        {
          id: 'kandy:coffee',
          label: '☕ Make Coffee',
          onClick: () =>
            submitManualAction({
              channel: 'kandy',
              ownerLabel: kandy.displayName,
              label: '☕ Make Coffee',
              agentIds: ['kandy'],
              dedupeKey: 'kandy:coffee:random',
              canRunNow: () => isAgentFree(kandy) && !activityDirector.isKandyMakingCoffee,
              execute: () =>
                activityDirector.triggerKandyBrew(
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks
                ),
              immediateToast: '☕ Kandy is heading to the Kitchen to brew a proper mug!',
            }),
        },
        {
          id: 'kandy:smoke',
          label: '🚬 Smoke Break',
          onClick: () =>
            submitManualAction({
              channel: 'kandy',
              ownerLabel: kandy.displayName,
              label: '🚬 Smoke Break',
              agentIds: ['kandy'],
              dedupeKey: 'kandy:smoke',
              canRunNow: () =>
                isAgentFree(kandy) &&
                activityDirector.smokeBreakPhase === 'idle' &&
                !activityDirector.isKandyGardenSmoking &&
                propManager.hasIntactOnSurface('rustic_iron_coffee_table', 'cigarettes'),
              execute: () =>
                activityDirector.triggerKandySmokeBreak(
                  navGrid,
                  worldRegistry,
                  propManager,
                  activityAgents,
                  agents,
                  activityCallbacks
                ),
              immediateToast: '🚬 Kandy is taking a relaxed smoke break!',
            }),
        },
        {
          id: 'kandy:garden_smoke',
          label: '🌿🚬 Smoke in the Garden (Patio)',
          onClick: () =>
            submitManualAction({
              channel: 'kandy',
              ownerLabel: kandy.displayName,
              label: '🌿🚬 Garden Smoke Break',
              agentIds: ['kandy'],
              dedupeKey: 'kandy:garden_smoke',
              evaluate: () => {
                if (
                  getWeather() !== 'clear' ||
                  getTimeOfDay() === 'night' ||
                  !propManager.hasIntactOnSurface('rustic_iron_coffee_table', 'cigarettes')
                ) {
                  return 'drop';
                }
                return isAgentFree(kandy) && !activityDirector.isKandyGardenSmoking ? 'ready' : 'wait';
              },
              execute: () =>
                activityDirector.triggerKandyGardenSmoke(
                  navGrid,
                  worldRegistry,
                  propManager,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  getWeather(),
                  getTimeOfDay()
                ),
              immediateToast: '🌿🚬 Kandy is heading out the Back Door for a garden smoke!',
              droppedToast: '🌧️ Garden smoke requires clear daytime weather & cigarettes on table.',
            }),
        },
        {
          id: 'kandy:arcade',
          label: '🕹️ Play Arcade Machine',
          onClick: () =>
            submitManualAction({
              channel: 'kandy',
              ownerLabel: kandy.displayName,
              label: '🕹️ Play Arcade Machine',
              agentIds: ['kandy'],
              dedupeKey: 'kandy:arcade',
              canRunNow: () =>
                isAgentFree(kandy) &&
                !activityDirector.isArcadeGameActive &&
                worldRegistry.getAll().some((o) => o.def.defId === 'arcade_machine'),
              execute: () =>
                activityDirector.triggerArcadeGame(
                  kandy,
                  null,
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks
                ),
              immediateToast: '🕹️ Kandy is heading over to play the 2-Player Arcade Machine!',
              droppedToast: '🕹️ Arcade Machine was busy or removed — command cleared.',
            }),
        },
        {
          id: 'kandy:read_book',
          label: '📚 Read a Book (Bookshelf)',
          onClick: () =>
            submitManualAction({
              channel: 'kandy',
              ownerLabel: kandy.displayName,
              label: '📚 Read a Book',
              agentIds: ['kandy'],
              dedupeKey: 'kandy:read_book',
              canRunNow: () =>
                isAgentFree(kandy) &&
                !activityDirector.isReadingBookActive &&
                worldRegistry
                  .getAll()
                  .some((o) => o.def.defId === 'white_oak_bookshelf' || o.def.defId === 'bookcase'),
              execute: () =>
                activityDirector.triggerReadingBook(
                  kandy,
                  undefined,
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks
                ),
              immediateToast: '📚 Kandy is picking out a book from the White & Oak Bookshelf!',
              droppedToast: '📚 Bookshelf or seating stayed busy — reading command cleared.',
            }),
        },
        {
          id: 'kandy:phone_scroll',
          label: '📱 Doom-Scroll Mobile Phone',
          onClick: () =>
            submitManualAction({
              channel: 'kandy',
              ownerLabel: kandy.displayName,
              label: '📱 Doom-Scroll Phone',
              agentIds: ['kandy'],
              dedupeKey: 'kandy:phone_scroll',
              canRunNow: () => isAgentFree(kandy) && !activityDirector.isKandyPhoneScrolling,
              execute: () =>
                activityDirector.triggerKandyPhoneScroll(
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  'auto'
                ),
              immediateToast: '📱 Kandy pulled out his phone to catch up on AI news & scores!',
            }),
        },
        {
          id: 'kandy:feather_wand',
          label: '🪶 Tease Cat w/ Feather Stick',
          onClick: () =>
            submitManualAction({
              channel: 'kandy',
              ownerLabel: kandy.displayName,
              label: '🪶 Tease Cat w/ Feather Stick',
              agentIds: ['kandy'],
              dedupeKey: 'kandy:feather_wand',
              evaluate: () => {
                if (
                  !activityDirector.hasToyInWorldOrActiveRoutine('cat_feather_wand', worldRegistry)
                ) {
                  return 'drop';
                }
                return isAgentFree(kandy) && !activityDirector.isFeatherWandActive
                  ? 'ready'
                  : 'wait';
              },
              execute: () =>
                activityDirector.triggerFeatherWandPlay(
                  'kandy',
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  { allowNapping: true }
                ),
              immediateToast: '🪶 Kandy is fetching the Cat Feather Stick to tease the nearest cat!',
              droppedToast:
                '🪶 No awake indoor cat is currently free to play (or the feather stick was removed).',
            }),
        },
        {
          id: 'kandy:vr_play',
          label: '🥽 Play Meta Quest VR Headset',
          onClick: () =>
            submitManualAction({
              channel: 'kandy',
              ownerLabel: kandy.displayName,
              label: '🥽 Play Meta Quest VR',
              agentIds: ['kandy'],
              dedupeKey: 'kandy:vr_play',
              evaluate: () => {
                const rackExists = worldRegistry.getAll().some((o) => o.def.defId === 'marvel_bakers_rack');
                const gearIntact =
                  propManager.getById('bakers_rack_vr_headset')?.status === 'on_surface' &&
                  propManager.getById('bakers_rack_vr_ctrl_left')?.status === 'on_surface' &&
                  propManager.getById('bakers_rack_vr_ctrl_right')?.status === 'on_surface' &&
                  !propManager.isPropSuppressed('bakers_rack_vr_headset') &&
                  !propManager.isPropSuppressed('bakers_rack_vr_ctrl_left') &&
                  !propManager.isPropSuppressed('bakers_rack_vr_ctrl_right');
                if (!rackExists || !gearIntact) return 'drop';
                return isAgentFree(kandy) && !activityDirector.isKandyPlayingVr ? 'ready' : 'wait';
              },
              execute: () =>
                activityDirector.triggerKandyVrGameplay(
                  navGrid,
                  worldRegistry,
                  propManager,
                  activityAgents,
                  agents,
                  activityCallbacks
                ),
              immediateToast: '🥽 Kandy is grabbing the Meta Quest VR headset from the Baker’s Rack!',
              droppedToast: '🥽 VR gear needs to be intact on the Baker’s Rack Shelf 2 first!',
            }),
        },
        {
          id: 'kandy:watch_tv',
          label: '📺 Watch TV on Sofa',
          onClick: () =>
            submitManualAction({
              channel: 'kandy',
              ownerLabel: kandy.displayName,
              label: '📺 Watch TV on Sofa',
              agentIds: ['kandy'],
              dedupeKey: 'kandy:watch_tv',
              canRunNow: () =>
                isAgentFree(kandy) &&
                activityDirector.tvWatchPhase === 'idle' &&
                activityDirector.sofaGamingPhase === 'idle',
              execute: () =>
                activityDirector.triggerWatchTv(
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks
                ),
              immediateToast: '📺 Kandy is heading to the Navy Sofa to put the telly on!',
            }),
        },
        {
          id: 'kandy:sofa_gaming',
          label: '🎮 Play Sofa Video Game',
          onClick: () =>
            submitManualAction({
              channel: 'kandy',
              ownerLabel: kandy.displayName,
              label: '🎮 Play Sofa Video Game',
              agentIds: ['kandy'],
              dedupeKey: 'kandy:sofa_gaming',
              canRunNow: () =>
                isAgentFree(kandy) &&
                activityDirector.sofaGamingPhase === 'idle' &&
                activityDirector.tvWatchPhase === 'idle',
              execute: () =>
                activityDirector.triggerSofaGaming(
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks
                ),
              immediateToast: '🎮 Kandy is grabbing the wireless controller for Sofa Console Gaming!',
            }),
        },
        {
          id: 'kandy:clean_glasses',
          label: '👓 Clean Glasses / Idle Quirk',
          onClick: () =>
            submitManualAction({
              channel: 'kandy',
              ownerLabel: kandy.displayName,
              label: '👓 Clean Glasses',
              agentIds: ['kandy'],
              dedupeKey: 'kandy:quirk:clean_glasses',
              canRunNow: () => isAgentFree(kandy) && activityDirector.humanQuirkPhase === 'idle',
              execute: () =>
                activityDirector.triggerHumanQuirk(
                  worldRegistry,
                  activityAgents,
                  activityCallbacks,
                  'clean_glasses'
                ),
              immediateToast: '👓 Kandy takes off his glasses for a quick lens polish!',
            }),
        },
        {
          id: 'kandy:breakfast:random',
          label: '🍳 Make Breakfast (50/50)',
          onClick: () =>
            submitManualAction({
              channel: 'kandy',
              ownerLabel: kandy.displayName,
              label: '🍳 Make Breakfast (50/50)',
              agentIds: ['kandy'],
              dedupeKey: 'kandy:breakfast:random',
              canRunNow: () => isAgentFree(kandy) && !activityDirector.isMealActive,
              execute: () =>
                activityDirector.triggerKandyBreakfast(
                  undefined,
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks
                ),
              immediateToast: '🍳 Kandy is heading to the Fridge to whip up breakfast!',
              droppedToast: '🍳 Kitchen was busy — breakfast command cleared.',
            }),
        },
        {
          id: 'kandy:breakfast:cereal',
          label: '🥣 Make Cereal Breakfast',
          onClick: () =>
            submitManualAction({
              channel: 'kandy',
              ownerLabel: kandy.displayName,
              label: '🥣 Make Cereal Breakfast',
              agentIds: ['kandy'],
              dedupeKey: 'kandy:breakfast:cereal',
              canRunNow: () => isAgentFree(kandy) && !activityDirector.isMealActive,
              execute: () =>
                activityDirector.triggerKandyBreakfast(
                  'cereal_breakfast',
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks
                ),
              immediateToast: '🥣 Kandy is getting the milk & cereal for breakfast!',
            }),
        },
        {
          id: 'kandy:breakfast:cooked',
          label: '🍳 Make Cooked Breakfast',
          onClick: () =>
            submitManualAction({
              channel: 'kandy',
              ownerLabel: kandy.displayName,
              label: '🍳 Make Cooked Breakfast',
              agentIds: ['kandy'],
              dedupeKey: 'kandy:breakfast:cooked',
              canRunNow: () => isAgentFree(kandy) && !activityDirector.isMealActive,
              execute: () =>
                activityDirector.triggerKandyBreakfast(
                  'cooked_breakfast',
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks
                ),
              immediateToast: '🍳 Kandy is grabbing eggs & sausages for a cooked breakfast!',
            }),
        },
        {
          id: 'kandy:lunch:random',
          label: '🥪 Make Lunch (50/50 Ham/Cheese)',
          onClick: () =>
            submitManualAction({
              channel: 'kandy',
              ownerLabel: kandy.displayName,
              label: '🥪 Make Lunch (50/50)',
              agentIds: ['kandy'],
              dedupeKey: 'kandy:lunch:random',
              canRunNow: () => isAgentFree(kandy) && !activityDirector.isMealActive,
              execute: () =>
                activityDirector.triggerKandyLunch(
                  undefined,
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks
                ),
              immediateToast: '🥪 Kandy is heading to the Fridge to make a lunch sandwich & coffee!',
              droppedToast: '🥪 Kitchen or table stayed busy — lunch command cleared.',
            }),
        },
        {
          id: 'kandy:lunch:ham',
          label: '🥪 Make Ham Sandwich & Coffee',
          onClick: () =>
            submitManualAction({
              channel: 'kandy',
              ownerLabel: kandy.displayName,
              label: '🥪 Ham Sandwich Lunch',
              agentIds: ['kandy'],
              dedupeKey: 'kandy:lunch:ham',
              canRunNow: () => isAgentFree(kandy) && !activityDirector.isMealActive,
              execute: () =>
                activityDirector.triggerKandyLunch(
                  'ham_sandwich_lunch',
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks
                ),
              immediateToast: '🥪 Kandy is making a fresh ham sandwich & hot coffee!',
            }),
        },
        {
          id: 'kandy:lunch:cheese',
          label: '🧀 Make Cheese Sandwich & Coffee',
          onClick: () =>
            submitManualAction({
              channel: 'kandy',
              ownerLabel: kandy.displayName,
              label: '🧀 Cheese Sandwich Lunch',
              agentIds: ['kandy'],
              dedupeKey: 'kandy:lunch:cheese',
              canRunNow: () => isAgentFree(kandy) && !activityDirector.isMealActive,
              execute: () =>
                activityDirector.triggerKandyLunch(
                  'cheese_sandwich_lunch',
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks
                ),
              immediateToast: '🧀 Kandy is making a mature cheddar sandwich & hot coffee!',
            }),
        },
        {
          id: 'kandy:dinner:roast',
          label: '🍗 Make Roast Chicken & Veg Dinner',
          onClick: () =>
            submitManualAction({
              channel: 'kandy',
              ownerLabel: kandy.displayName,
              label: '🍗 Roast Chicken Dinner',
              agentIds: ['kandy'],
              dedupeKey: 'kandy:dinner:roast',
              canRunNow: () => isAgentFree(kandy) && !activityDirector.isMealActive,
              execute: () =>
                activityDirector.triggerKandyDinner(
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks
                ),
              immediateToast: '🍗 Kandy is prepping chicken & vegetables for the oven!',
              droppedToast: '🍗 Kitchen or sofa stayed busy — dinner command cleared.',
            }),
        },
        {
          id: 'kandy:sink_wash',
          label:
            activityDirector.dirtySinkItems.length > 0
              ? `🫧 Wash Sink Dishes (${activityDirector.dirtySinkItems.length} dirty)`
              : '🫧 Wash Sink Dishes (Sink Clean)',
          disabled: activityDirector.dirtySinkItems.length === 0,
          onClick: () =>
            submitManualAction({
              channel: 'kandy',
              ownerLabel: kandy.displayName,
              label: '🫧 Wash Sink Dishes',
              agentIds: ['kandy'],
              dedupeKey: 'kandy:sink_wash',
              evaluate: () => {
                if (activityDirector.dirtySinkItems.length === 0) return 'drop';
                return isAgentFree(kandy) && !activityDirector.isSinkWashActive ? 'ready' : 'wait';
              },
              execute: () =>
                activityDirector.triggerKandySinkWashUp(
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks
                ),
              immediateToast: '🫧 Kandy is washing up the dishes in the Kitchen Sink!',
            }),
        },
        {
          id: 'kandy:toilet',
          label: '🚽 Use Bathroom (50/50)',
          onClick: () =>
            submitManualAction({
              channel: 'kandy',
              ownerLabel: kandy.displayName,
              label: '🚽 Use Bathroom',
              agentIds: ['kandy'],
              dedupeKey: 'kandy:toilet:random',
              canRunNow: () => isAgentFree(kandy) && !activityDirector.isKandyOnToilet,
              execute: () =>
                activityDirector.triggerKandyToilet(
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  'random'
                ),
              immediateToast: '🚽 Kandy is heading upstairs to the Bathroom.',
            }),
        },
        {
          id: 'kandy:belly_rubs',
          label: '🐾 Give Pet Belly Rubs',
          onClick: () => {
            const targetPetId = pickNearestIndoorPetForBellyRub(kandy, agentById);
            const targetPet = agentById[targetPetId];
            submitManualAction({
              channel: 'kandy',
              ownerLabel: kandy.displayName,
              label: `🐾 Belly Rubs for ${targetPet.displayName}`,
              agentIds: ['kandy', targetPetId],
              dedupeKey: `kandy:belly:${targetPetId}`,
              canRunNow: () =>
                isAgentFree(kandy) &&
                isAgentFree(targetPet) &&
                !activityDirector.isBellyRollActive,
              execute: () =>
                activityDirector.triggerPetBellyRoll(
                  targetPetId,
                  navGrid,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  'kandy',
                  true
                ),
              immediateToast: `🐾 Kandy is heading over for belly rubs with ${targetPet.displayName}!`,
            });
          },
        },
        {
          id: 'kandy:clothes_change',
          label: '👕 Change Clothes (Bigger Wardrobe)',
          onClick: () =>
            submitManualAction({
              channel: 'kandy',
              ownerLabel: kandy.displayName,
              label: '👕 Change Clothes (Wardrobe)',
              agentIds: ['kandy'],
              dedupeKey: 'kandy:wardrobe_change:random',
              canRunNow: () =>
                isAgentFree(kandy) && activityDirector.wardrobeChangePhase === 'idle',
              execute: () =>
                activityDirector.triggerClothesChange(
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  undefined,
                  kandy,
                  getTimeOfDay()
                ),
              immediateToast: '👕 Kandy is heading upstairs to pick a fresh outfit from the Wardrobe!',
            }),
        },
        {
          id: 'kandy:change_bed_sheets',
          label: '🛏️ Change Bed Sheets (Fresh Bedding)',
          onClick: () =>
            submitManualAction({
              channel: 'kandy',
              ownerLabel: kandy.displayName,
              label: '🛏️ Change Bed Sheets',
              agentIds: ['kandy'],
              dedupeKey: 'kandy:change_bed_sheets',
              canRunNow: () => isAgentFree(kandy) && activityDirector.bedSheetPhase === 'idle',
              execute: () =>
                activityDirector.triggerChangeBedSheets(
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  undefined,
                  kandy
                ),
              immediateToast: '🛏️ Kandy is heading upstairs to put fresh sheets on the Double Bed!',
            }),
        },
        {
          id: 'kandy:washing_machine',
          label:
            activityDirector.washerCyclePhase === 'done'
              ? '🫧 Decant Clean Washing → Dresser'
              : '🫧 Do Laundry (Washing Machine)',
          onClick: () =>
            submitManualAction({
              channel: 'kandy',
              ownerLabel: kandy.displayName,
              label:
                activityDirector.washerCyclePhase === 'done'
                  ? '🫧 Decant Clean Washing'
                  : '🫧 Do Laundry (Washing Machine)',
              agentIds: ['kandy'],
              dedupeKey: 'kandy:washing_machine',
              canRunNow: () =>
                isAgentFree(kandy) &&
                activityDirector.laundryRunPhase === 'idle' &&
                activityDirector.washerCyclePhase !== 'washing' &&
                activityDirector.washerCyclePhase !== 'spin',
              execute: () =>
                activityDirector.triggerWashingMachineRun(
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  kandy,
                  true
                ),
              immediateToast:
                activityDirector.washerCyclePhase === 'done'
                  ? '🫧 Kandy is heading to decant the clean laundry!'
                  : '🧺 Kandy is collecting laundry for the Kitchen Washing Machine!',
            }),
        },
        {
          id: 'kandy:bathroom_freshen_up',
          label: '🧼 Wash Face & Brush Teeth',
          onClick: () =>
            submitManualAction({
              channel: 'kandy',
              ownerLabel: kandy.displayName,
              label: '🧼 Wash Face & Brush Teeth',
              agentIds: ['kandy'],
              dedupeKey: 'kandy:bathroom_sink_hygiene:both',
              canRunNow: () =>
                isAgentFree(kandy) &&
                activityDirector.sinkHygienePhase === 'idle' &&
                activityDirector.showerPhase === 'idle' &&
                !activityDirector.isKandyOnToilet &&
                !activityDirector.isRaniMagicMirrorActive,
              execute: () =>
                activityDirector.triggerBathroomSinkHygiene(
                  'both',
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  kandy
                ),
              immediateToast: '🧼 Kandy is heading upstairs to wash his face & brush his teeth!',
            }),
        },
        {
          id: 'kandy:over_bath_shower',
          label: '🚿 Take a Hot Shower',
          onClick: () =>
            submitManualAction({
              channel: 'kandy',
              ownerLabel: kandy.displayName,
              label: '🚿 Take a Hot Shower',
              agentIds: ['kandy'],
              dedupeKey: 'kandy:over_bath_shower',
              canRunNow: () =>
                isAgentFree(kandy) &&
                activityDirector.showerPhase === 'idle' &&
                activityDirector.sinkHygienePhase === 'idle' &&
                !activityDirector.isKandyOnToilet &&
                !activityDirector.isRaniMagicMirrorActive,
              execute: () =>
                activityDirector.triggerShowerRoutine(
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  { actor: kandy }
                ),
              immediateToast: '🚿 Kandy is heading upstairs for a hot over-bath shower!',
            }),
        },
        {
          id: 'kandy:spare_room_gym',
          label: '🏋️ Spare Room Gym & Shower Routine',
          onClick: () =>
            submitManualAction({
              channel: 'kandy',
              ownerLabel: kandy.displayName,
              label: '🏋️ Spare Room Gym & Shower Routine',
              agentIds: ['kandy'],
              dedupeKey: 'kandy:spare_room_gym',
              canRunNow: () =>
                isAgentFree(kandy) &&
                activityDirector.gymPhase === 'idle' &&
                activityDirector.showerPhase === 'idle',
              execute: () =>
                activityDirector.triggerGymRoutine(
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  { actor: kandy, force: true }
                ),
              immediateToast:
                '🏋️ Kandy is changing into gym shorts for Pilates, Dumbbells, Kettlebell & a Post-Workout Shower!',
            }),
        },
        {
          id: 'kandy:lacy_parcel',
          label:
            activityDirector.lacyParcelCount >= 3
              ? '📦 Collect Lacey’s Package (3/3 Stacked)'
              : `📦 Collect Lacey’s Package (${activityDirector.lacyParcelCount}/3)`,
          disabled: activityDirector.lacyParcelCount >= 3,
          onClick: () =>
            submitManualAction({
              channel: 'kandy',
              ownerLabel: kandy.displayName,
              label: '📦 Collect Lacey’s Package',
              agentIds: ['kandy'],
              dedupeKey: 'kandy:lacy_parcel',
              evaluate: () => {
                if (activityDirector.lacyParcelCount >= 3) return 'drop';
                return isAgentFree(kandy) &&
                  activityDirector.lacyParcelPhase === 'idle' &&
                  !activityDirector.isDoorServiceActive
                  ? 'ready'
                  : 'wait';
              },
              execute: () =>
                activityDirector.triggerLacyParcelCollection(
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  { actor: kandy, force: true }
                ),
              immediateToast: '📱 Lacey texted Kandy — popping down the street to grab her parcel!',
              droppedToast: '📦 All 3 of Lacey’s parcels are already stacked by the front door!',
            }),
        },
        ...(activityDirector.lacyParcelCount > 0
          ? [
              {
                id: 'kandy:clear_lacy_parcels',
                label: `💐 Clear Lacey’s Parcel Stack (${activityDirector.lacyParcelCount}/3)`,
                onClick: () => {
                  activityDirector.clearLacyParcelStack(activityCallbacks);
                },
              },
            ]
          : []),
        {
          id: 'kandy:chat',
          label: '💬 Spark Household Chat',
          onClick: () => onSparkChat?.(),
        },
        {
          id: 'kandy:sofa',
          label: '🛋️ Relax on Sofa',
          onClick: () =>
            commandAgentToFurniture(
              kandy,
              ['navy_sofa', 'navy_armchair'],
              ['sit_left', 'sit_right', 'sit', 'relax'],
              '🛋️ Relax on Sofa',
              'kandy:relax_sofa'
            ),
        },
      ],
    };
  }

  if (agentId === 'rani') {
    const rani = agentById.rani;
    const kandy = agentById.kandy;
    return {
      title,
      actions: [
        {
          id: 'rani:front_door',
          label: '🚪 Front Door Service',
          onClick: () =>
            submitManualAction({
              channel: 'rani',
              ownerLabel: rani.displayName,
              label: '🚪 Front Door Service',
              agentIds: ['rani', 'kandy'],
              dedupeKey: 'rani:door:front',
              canRunNow: () =>
                isAgentFree(rani) &&
                !activityDirector.isDoorServiceActive &&
                !activityDirector.isKandyOnToilet &&
                isAgentFree(kandy),
              execute: () =>
                activityDirector.triggerRaniDoorService(
                  navGrid,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  'front'
                ),
              immediateToast: '👑 Queen Rani is summoning Kandy to the Front Door!',
            }),
        },
        {
          id: 'rani:back_door',
          label: '🚪 Back Door Service',
          onClick: () =>
            submitManualAction({
              channel: 'rani',
              ownerLabel: rani.displayName,
              label: '🚪 Back Door Service',
              agentIds: ['rani', 'kandy'],
              dedupeKey: 'rani:door:back',
              canRunNow: () =>
                isAgentFree(rani) &&
                !activityDirector.isDoorServiceActive &&
                !activityDirector.isKandyOnToilet &&
                isAgentFree(kandy),
              execute: () =>
                activityDirector.triggerRaniDoorService(
                  navGrid,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  'back'
                ),
              immediateToast: '👑 Queen Rani is demanding Royal Back Door service!',
            }),
        },
        {
          id: 'rani:lawn_roll',
          label: '🌿🐾 Roll on Lawn (Back Door)',
          onClick: () =>
            submitManualAction({
              channel: 'rani',
              ownerLabel: rani.displayName,
              label: '🌿🐾 Royal Lawn Roll',
              agentIds: ['rani', 'kandy'],
              dedupeKey: 'rani:lawn_roll',
              canRunNow: () =>
                isAgentFree(rani) &&
                !activityDirector.isDoorServiceActive &&
                !activityDirector.isKandyOnToilet &&
                isAgentFree(kandy),
              execute: () =>
                activityDirector.triggerRaniDoorService(
                  navGrid,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  'back',
                  'lawn_roll'
                ),
              immediateToast: '👑 Queen Rani wants the Back Door opened for a sunlit lawn roll!',
            }),
        },
        {
          id: 'rani:patio_snooze',
          label: '🛋️ Snooze on Patio Furniture',
          onClick: () =>
            submitManualAction({
              channel: 'rani',
              ownerLabel: rani.displayName,
              label: '🛋️ Royal Patio Snooze',
              agentIds: ['rani', 'kandy'],
              dedupeKey: 'rani:patio_snooze',
              canRunNow: () =>
                isAgentFree(rani) &&
                !activityDirector.isDoorServiceActive &&
                !activityDirector.isKandyOnToilet &&
                isAgentFree(kandy),
              execute: () =>
                activityDirector.triggerRaniDoorService(
                  navGrid,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  'back',
                  'patio_snooze'
                ),
              immediateToast: '👑 Queen Rani demands the Back Door to snooze on the patio furniture!',
            }),
        },
        {
          id: 'rani:magic_mirror',
          label: '🪞 Consult Magic Mirror',
          onClick: () =>
            submitManualAction({
              channel: 'rani',
              ownerLabel: rani.displayName,
              label: '🪞 Consult Magic Mirror',
              agentIds: ['rani'],
              dedupeKey: 'rani:magic_mirror',
              canRunNow: () =>
                isAgentFree(rani) &&
                !activityDirector.isRaniMagicMirrorActive &&
                !activityDirector.isDoorServiceActive &&
                activityDirector.kandyToiletPhase !== 'to_sink' &&
                activityDirector.kandyToiletPhase !== 'washing_hands' &&
                activityDirector.kandyToiletPhase !== 'turning_tap_off' &&
                activityDirector.sinkHygienePhase === 'idle' &&
                activityDirector.showerPhase === 'idle',
              execute: () =>
                activityDirector.triggerRaniMagicMirror(
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  true
                ),
              immediateToast: '🪞 Queen Rani is heading upstairs to consult the Magic Mirror!',
              droppedToast: '🪞 Bathroom sink stayed busy — Magic Mirror command cleared.',
            }),
        },
        {
          id: 'rani:swat_milo',
          label: '👑🐾 Tell Off & Swat Milo (Daytime)',
          onClick: () =>
            submitManualAction({
              channel: 'rani',
              ownerLabel: rani.displayName,
              label: '👑🐾 Tell Off & Swat Milo',
              agentIds: ['rani', 'milo'],
              dedupeKey: 'pair:rani_swat_milo',
              canRunNow: () =>
                isAgentFree(rani) &&
                isAgentFree(agentById.milo) &&
                !activityDirector.isRaniSwatMiloActive &&
                activityDirector.hasToyInWorldOrActiveRoutine('milo_blanket', worldRegistry),
              execute: () =>
                activityDirector.triggerRaniSwatMilo(
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  { forceManual: true }
                ),
              immediateToast: '👑 Queen Rani is marching over to tell noisy Milo off!',
              droppedToast: '👑 Rani, Milo, or Milo’s blanket stayed busy — swat command cleared.',
            }),
        },
        {
          id: 'rani:belly_roll',
          label: '🐾 Belly-Up Floor Roll',
          onClick: () =>
            submitManualAction({
              channel: 'rani',
              ownerLabel: rani.displayName,
              label: '🐾 Belly-Up Floor Roll',
              agentIds: ['rani'],
              dedupeKey: 'rani:belly_roll',
              canRunNow: () => isAgentFree(rani) && !activityDirector.isBellyRollActive,
              execute: () =>
                activityDirector.triggerPetBellyRoll(
                  'rani',
                  navGrid,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  undefined,
                  true
                ),
              immediateToast: '👑 Queen Rani flopped regally onto her back for royal belly rubs!',
            }),
        },
        {
          id: 'rani:double_bed',
          label: '🛏️ Snooze on Double Bed',
          onClick: () =>
            commandAgentToFurniture(
              rani,
              ['double_bed', 'navy_sofa'],
              ['nap', 'cat_nap', 'sleep'],
              '🛏️ Snooze on Double Bed',
              'rani:snooze_bed'
            ),
        },
      ],
    };
  }

  if (agentId === 'raja') {
    const raja = agentById.raja;
    const kandy = agentById.kandy;
    const milo = agentById.milo;
    return {
      title,
      actions: [
        {
          id: 'raja:laser',
          label: '🔴 Red Laser Pointer Frenzy',
          onClick: () =>
            submitManualAction({
              channel: 'raja',
              ownerLabel: raja.displayName,
              label: '🔴 Red Laser Pointer Frenzy',
              agentIds: ['raja', 'kandy'],
              dedupeKey: 'raja:laser',
              canRunNow: () =>
                !activityDirector.getRajaLaserBlockReason(activityAgents) &&
                !activityDirector.isRajaLaserFrenzyActive &&
                !kandy.onStairs &&
                !raja.onStairs,
              execute: () =>
                activityDirector.triggerRajaLaserFrenzy(
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  true
                ),
              immediateToast: '🔴 Kandy flicked on the Red Laser Pointer for Raja!',
            }),
        },
        {
          id: 'raja:tp_prank',
          label: '🧻 Bathroom Toilet-Paper Prank',
          onClick: () =>
            submitManualAction({
              channel: 'raja',
              ownerLabel: raja.displayName,
              label: '🧻 Bathroom Toilet-Paper Prank',
              agentIds: ['raja'],
              dedupeKey: 'raja:tp_prank',
              canRunNow: () =>
                isAgentFree(raja) &&
                !activityDirector.isRajaTpPrankActive &&
                !activityDirector.isKandyOnToilet &&
                !(kandy.floor === 1 && kandy.currentRoom === 'bathroom'),
              execute: () =>
                activityDirector.triggerRajaToiletPaper(
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  true
                ),
              immediateToast: '🧻 Mischievous Raja is sneaking upstairs toward the loo roll!',
              droppedToast: '🧻 Kandy stayed in the Bathroom — Raja skipped the loo-roll prank.',
            }),
        },
        {
          id: 'raja:cat_flap',
          label: '🚪 Cat Flap Garden Trip',
          onClick: () =>
            submitManualAction({
              channel: 'raja',
              ownerLabel: raja.displayName,
              label: '🚪 Cat Flap Garden Trip',
              agentIds: ['raja'],
              dedupeKey: 'raja:cat_flap',
              evaluate: () => {
                if (getWeather() !== 'clear' || getTimeOfDay() === 'night') return 'drop';
                return isAgentFree(raja) && !activityDirector.isCatUsingCatFlap('raja')
                  ? 'ready'
                  : 'wait';
              },
              execute: () =>
                activityDirector.triggerCatFlapTrip(
                  raja,
                  navGrid,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  undefined,
                  getWeather(),
                  getTimeOfDay()
                ),
              immediateToast: '🚪 Raja is zooming out through the Kitchen cat flap!',
              droppedToast: '🌧️ Outdoor cat-flap trips require clear daytime weather.',
            }),
        },
        {
          id: 'raja:garden_chase',
          label: '🌿⚡ Outdoor Garden Chase (with Milo)',
          onClick: () =>
            submitManualAction({
              channel: 'raja',
              ownerLabel: raja.displayName,
              label: '🌿⚡ Outdoor Garden Chase',
              agentIds: ['raja', 'milo'],
              dedupeKey: 'pair:garden_chase',
              evaluate: () => {
                if (
                  getWeather() !== 'clear' ||
                  getTimeOfDay() === 'night' ||
                  raja.floor !== 0 ||
                  milo.floor !== 0
                ) {
                  return 'drop';
                }
                return isAgentFree(raja) &&
                  isAgentFree(milo) &&
                  !activityDirector.isOutdoorGardenChaseActive
                  ? 'ready'
                  : 'wait';
              },
              execute: () =>
                activityDirector.triggerOutdoorRajaMiloChase(
                  navGrid,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  getWeather(),
                  getTimeOfDay(),
                  true
                ),
              immediateToast: '🌿⚡ Raja & Milo are racing out the cat flap for West Lawn chase!',
              droppedToast: '🌧️ Outdoor Garden Chase needs clear daytime weather & both pets downstairs.',
            }),
        },
        {
          id: 'raja:lawn_roll',
          label: '🌿🐾 Roll on Lawn',
          onClick: () =>
            submitManualAction({
              channel: 'raja',
              ownerLabel: raja.displayName,
              label: '🌿🐾 Roll on Lawn',
              agentIds: ['raja'],
              dedupeKey: 'raja:lawn_roll',
              evaluate: () => {
                if (getWeather() !== 'clear' || getTimeOfDay() === 'night') return 'drop';
                return isAgentFree(raja) && !activityDirector.isCatUsingCatFlap('raja')
                  ? 'ready'
                  : 'wait';
              },
              execute: () =>
                activityDirector.triggerCatFlapTrip(
                  raja,
                  navGrid,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  'lawn_roll',
                  getWeather(),
                  getTimeOfDay()
                ),
              immediateToast: '🌿🐾 Raja is heading out to roll around on the sunlit lawn!',
              droppedToast: '🌧️ Lawn rolling requires clear daytime weather.',
            }),
        },
        {
          id: 'raja:patio_snooze',
          label: '🛋️ Snooze on Patio Furniture',
          onClick: () =>
            submitManualAction({
              channel: 'raja',
              ownerLabel: raja.displayName,
              label: '🛋️ Snooze on Patio Furniture',
              agentIds: ['raja'],
              dedupeKey: 'raja:patio_snooze',
              evaluate: () => {
                if (getWeather() !== 'clear' || getTimeOfDay() === 'night') return 'drop';
                return isAgentFree(raja) && !activityDirector.isCatUsingCatFlap('raja')
                  ? 'ready'
                  : 'wait';
              },
              execute: () =>
                activityDirector.triggerCatFlapTrip(
                  raja,
                  navGrid,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  'patio_snooze',
                  getWeather(),
                  getTimeOfDay()
                ),
              immediateToast: '🛋️ Raja is popping out to snooze on the West Patio cushions!',
              droppedToast: '🌧️ Patio snoozing requires clear daytime weather.',
            }),
        },
        {
          id: 'raja:belly_roll',
          label: '🐾 Belly-Up Floor Roll',
          onClick: () =>
            submitManualAction({
              channel: 'raja',
              ownerLabel: raja.displayName,
              label: '🐾 Belly-Up Floor Roll',
              agentIds: ['raja'],
              dedupeKey: 'raja:belly_roll',
              canRunNow: () => isAgentFree(raja) && !activityDirector.isBellyRollActive,
              execute: () =>
                activityDirector.triggerPetBellyRoll(
                  'raja',
                  navGrid,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  undefined,
                  true
                ),
              immediateToast: '🐾 Raja rolled belly-up asking for bongo belly rubs!',
            }),
        },
        {
          id: 'raja:zoomies',
          label: '⚡ Best-Pals Zoomies with Milo',
          onClick: () =>
            submitManualAction({
              channel: 'raja',
              ownerLabel: raja.displayName,
              label: '⚡ Best-Pals Zoomies',
              agentIds: ['raja', 'milo'],
              dedupeKey: 'pair:zoomies',
              canRunNow: () =>
                isAgentFree(raja) &&
                isAgentFree(milo) &&
                raja.floor === milo.floor &&
                !petDirector.isPlayChaseActive,
              execute: () =>
                petDirector.triggerPlayChase(
                  navGrid,
                  raja,
                  milo,
                  activityCallbacks.showBubble,
                  agents,
                  activityCallbacks.playSound,
                  true
                ),
              immediateToast: '⚡ Raja & Milo kicked off indoor best-pals zoomies!',
              droppedToast: '⚡ Raja & Milo were on different floors — zoomies command cleared.',
            }),
        },
      ],
    };
  }

  if (agentId === 'billie') {
    const billie = agentById.billie;
    return {
      title,
      actions: [
        {
          id: 'billie:security_walk',
          label: '🛡️ Security Walk (Rooms & Garden)',
          onClick: () =>
            submitManualAction({
              channel: 'billie',
              ownerLabel: billie.displayName,
              label: '🛡️ Security Walk',
              agentIds: ['billie'],
              dedupeKey: 'billie:security_walk',
              canRunNow: () =>
                isAgentFree(billie) &&
                !activityDirector.isBillieSecurityWalkActive &&
                !activityDirector.isGingerIntruderActive,
              execute: () =>
                activityDirector.triggerBillieSecurityWalk(
                  navGrid,
                  worldRegistry,
                  propManager,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  getWeather(),
                  getTimeOfDay(),
                  true
                ),
              immediateToast: '🛡️ Billie is starting a full room & garden Security Walk!',
            }),
        },
        {
          id: 'billie:cat_flap',
          label: '🚪 Cat Flap Garden Trip',
          onClick: () =>
            submitManualAction({
              channel: 'billie',
              ownerLabel: billie.displayName,
              label: '🚪 Cat Flap Garden Trip',
              agentIds: ['billie'],
              dedupeKey: 'billie:cat_flap',
              evaluate: () => {
                if (getWeather() !== 'clear' || getTimeOfDay() === 'night') return 'drop';
                return isAgentFree(billie) && !activityDirector.isCatUsingCatFlap('billie')
                  ? 'ready'
                  : 'wait';
              },
              execute: () =>
                activityDirector.triggerCatFlapTrip(
                  billie,
                  navGrid,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  undefined,
                  getWeather(),
                  getTimeOfDay()
                ),
              immediateToast: '🚪 Billie is heading out through the Kitchen cat flap!',
              droppedToast: '🌧️ Outdoor cat-flap trips require clear daytime weather.',
            }),
        },
        {
          id: 'billie:lawn_roll',
          label: '🌿🐾 Roll on Lawn',
          onClick: () =>
            submitManualAction({
              channel: 'billie',
              ownerLabel: billie.displayName,
              label: '🌿🐾 Roll on Lawn',
              agentIds: ['billie'],
              dedupeKey: 'billie:lawn_roll',
              evaluate: () => {
                if (getWeather() !== 'clear' || getTimeOfDay() === 'night') return 'drop';
                return isAgentFree(billie) && !activityDirector.isCatUsingCatFlap('billie')
                  ? 'ready'
                  : 'wait';
              },
              execute: () =>
                activityDirector.triggerCatFlapTrip(
                  billie,
                  navGrid,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  'lawn_roll',
                  getWeather(),
                  getTimeOfDay()
                ),
              immediateToast: '🌿🐾 Billie is heading out for a sunny lawn roll!',
              droppedToast: '🌧️ Lawn rolling requires clear daytime weather.',
            }),
        },
        {
          id: 'billie:patio_snooze',
          label: '🛋️ Snooze on Patio Furniture',
          onClick: () =>
            submitManualAction({
              channel: 'billie',
              ownerLabel: billie.displayName,
              label: '🛋️ Snooze on Patio Furniture',
              agentIds: ['billie'],
              dedupeKey: 'billie:patio_snooze',
              evaluate: () => {
                if (getWeather() !== 'clear' || getTimeOfDay() === 'night') return 'drop';
                return isAgentFree(billie) && !activityDirector.isCatUsingCatFlap('billie')
                  ? 'ready'
                  : 'wait';
              },
              execute: () =>
                activityDirector.triggerCatFlapTrip(
                  billie,
                  navGrid,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  'patio_snooze',
                  getWeather(),
                  getTimeOfDay()
                ),
              immediateToast: '🛋️ Billie is strolling out to snooze on the patio furniture!',
              droppedToast: '🌧️ Patio snoozing requires clear daytime weather.',
            }),
        },
        {
          id: 'billie:ginger_patrol',
          label: '🚨 Ginger Intruder Patrol',
          onClick: () =>
            submitManualAction({
              channel: 'billie',
              ownerLabel: billie.displayName,
              label: '🚨 Ginger Intruder Patrol',
              agentIds: ['billie'],
              dedupeKey: 'billie:ginger_raid',
              canRunNow: () =>
                !billie.isOutdoors &&
                !billie.onStairs &&
                !activityDirector.isGingerIntruderActive &&
                (isAgentFree(billie) || activityDirector.isBillieSecurityWalkActive),
              execute: () =>
                activityDirector.triggerGingerIntruder(
                  navGrid,
                  worldRegistry,
                  activityAgents,
                  agents,
                  activityCallbacks
                ),
              immediateToast: '🚨 Ginger Intruder spotted near the cat flap — Officer Billie on alert!',
              droppedToast: '🚨 Billie stayed busy — Ginger Intruder patrol command cleared.',
            }),
        },
        {
          id: 'billie:belly_roll',
          label: '🐾 Belly-Up Floor Roll',
          onClick: () =>
            submitManualAction({
              channel: 'billie',
              ownerLabel: billie.displayName,
              label: '🐾 Belly-Up Floor Roll',
              agentIds: ['billie'],
              dedupeKey: 'billie:belly_roll',
              canRunNow: () => isAgentFree(billie) && !activityDirector.isBellyRollActive,
              execute: () =>
                activityDirector.triggerPetBellyRoll(
                  'billie',
                  navGrid,
                  activityAgents,
                  agents,
                  activityCallbacks,
                  undefined,
                  true
                ),
              immediateToast: '🐾 Billie rolled onto his back for soothing belly scratches!',
            }),
        },
        {
          id: 'billie:cat_bed',
          label: '🛏️ Snooze in Cat Bed',
          onClick: () =>
            commandAgentToFurniture(
              billie,
              ['billie_cat_bed', 'cat_tree', 'double_bed'],
              ['nap', 'cat_nap', 'sleep'],
              '🛏️ Snooze in Cat Bed',
              'billie:snooze_bed'
            ),
        },
      ],
    };
  }

  // Milo
  const milo = agentById.milo;
  const raja = agentById.raja;
  return {
    title,
    actions: [
      {
        id: 'milo:tug',
        label: '🌈 Rainbow Tug-of-War',
        onClick: () =>
          submitManualAction({
            channel: 'milo',
            ownerLabel: milo.displayName,
            label: '🌈 Rainbow Tug-of-War',
            agentIds: ['milo'],
            dedupeKey: 'milo:tug',
            canRunNow: () =>
              isAgentFree(milo) &&
              !activityDirector.isMiloTugActive &&
              activityDirector.hasToyInWorldOrActiveRoutine('milo_tug_rope', worldRegistry),
            execute: () =>
              activityDirector.triggerMiloTugRope(
                navGrid,
                worldRegistry,
                activityAgents,
                agents,
                activityCallbacks,
                { allowNapping: true }
              ),
            immediateToast: '🌈 Milo is grabbing his Rainbow Tug Rope to challenge the cats!',
          }),
      },
      {
        id: 'milo:teddy',
        label: '😈 Mr. Teddy Living Room Routine',
        onClick: () =>
          submitManualAction({
            channel: 'milo',
            ownerLabel: milo.displayName,
            label: '😈 Mr. Teddy Routine',
            agentIds: ['milo'],
            dedupeKey: 'milo:teddy',
            canRunNow: () =>
              isAgentFree(milo) &&
              !activityDirector.isMiloTeddyRoutineActive &&
              agentById.kandy.currentRoom !== 'living_room' &&
              activityDirector.hasToyInWorldOrActiveRoutine('milo_teddy', worldRegistry),
            execute: () =>
              activityDirector.triggerMiloTeddyRoutine(
                navGrid,
                worldRegistry,
                activityAgents,
                agents,
                activityCallbacks,
                true
              ),
            immediateToast: '🧸 Milo is sneaking Mr. Teddy out while Kandy is away!',
          }),
      },
      {
        id: 'milo:rani_swat_cower',
        label: '🛏️👀 Hide Under Blanket (Rani Swat)',
        onClick: () =>
          submitManualAction({
            channel: 'milo',
            ownerLabel: milo.displayName,
            label: '🛏️👀 Hide Under Blanket (Rani Swat)',
            agentIds: ['rani', 'milo'],
            dedupeKey: 'pair:rani_swat_milo',
            canRunNow: () =>
              isAgentFree(milo) &&
              isAgentFree(agentById.rani) &&
              !activityDirector.isRaniSwatMiloActive &&
              activityDirector.hasToyInWorldOrActiveRoutine('milo_blanket', worldRegistry),
            execute: () =>
              activityDirector.triggerRaniSwatMilo(
                navGrid,
                worldRegistry,
                activityAgents,
                agents,
                activityCallbacks,
                { forceManual: true }
              ),
            immediateToast: '👑 Queen Rani is telling off Milo — watch him bolt under his plaid blanket!',
            droppedToast: '🛏️ Rani, Milo, or Milo’s blanket stayed busy — cower command cleared.',
          }),
      },
      {
        id: 'milo:blanket',
        label: '🎀 Nap Under Plaid Blanket',
        onClick: () =>
          commandAgentToFurniture(
            milo,
            ['milo_blanket', 'milo_corner'],
            ['nap', 'sleep'],
            '🎀 Nap Under Plaid Blanket',
            'milo:nap_blanket'
          ),
      },
      {
        id: 'milo:cat_flap',
        label: '🚪 Cat Flap Garden Trip',
        onClick: () =>
          submitManualAction({
            channel: 'milo',
            ownerLabel: milo.displayName,
            label: '🚪 Cat Flap Garden Trip',
            agentIds: ['milo'],
            dedupeKey: 'milo:cat_flap',
            evaluate: () => {
              if (getWeather() !== 'clear' || getTimeOfDay() === 'night') return 'drop';
              return isAgentFree(milo) && !activityDirector.isCatUsingCatFlap('milo')
                ? 'ready'
                : 'wait';
            },
            execute: () =>
              activityDirector.triggerCatFlapTrip(
                milo,
                navGrid,
                activityAgents,
                agents,
                activityCallbacks,
                undefined,
                getWeather(),
                getTimeOfDay()
              ),
            immediateToast: '🚪 Milo is scampering out through the cat flap!',
            droppedToast: '🌧️ Outdoor cat-flap trips require clear daytime weather.',
          }),
      },
      {
        id: 'milo:garden_chase',
        label: '🌿⚡ Outdoor Garden Chase (with Raja)',
        onClick: () =>
          submitManualAction({
            channel: 'milo',
            ownerLabel: milo.displayName,
            label: '🌿⚡ Outdoor Garden Chase',
            agentIds: ['raja', 'milo'],
            dedupeKey: 'pair:garden_chase',
            evaluate: () => {
              if (
                getWeather() !== 'clear' ||
                getTimeOfDay() === 'night' ||
                raja.floor !== 0 ||
                milo.floor !== 0
              ) {
                return 'drop';
              }
              return isAgentFree(raja) &&
                isAgentFree(milo) &&
                !activityDirector.isOutdoorGardenChaseActive
                ? 'ready'
                : 'wait';
            },
            execute: () =>
              activityDirector.triggerOutdoorRajaMiloChase(
                navGrid,
                activityAgents,
                agents,
                activityCallbacks,
                getWeather(),
                getTimeOfDay(),
                true
              ),
            immediateToast: '🌿⚡ Milo & Raja are sprinting out to play chase on the West Lawn!',
            droppedToast: '🌧️ Outdoor Garden Chase needs clear daytime weather & both pets downstairs.',
          }),
      },
      {
        id: 'milo:lawn_roll',
        label: '🌿🐾 Roll on Lawn',
        onClick: () =>
          submitManualAction({
            channel: 'milo',
            ownerLabel: milo.displayName,
            label: '🌿🐾 Roll on Lawn',
            agentIds: ['milo'],
            dedupeKey: 'milo:lawn_roll',
            evaluate: () => {
              if (getWeather() !== 'clear' || getTimeOfDay() === 'night') return 'drop';
              return isAgentFree(milo) && !activityDirector.isCatUsingCatFlap('milo')
                ? 'ready'
                : 'wait';
            },
            execute: () =>
              activityDirector.triggerCatFlapTrip(
                milo,
                navGrid,
                activityAgents,
                agents,
                activityCallbacks,
                'lawn_roll',
                getWeather(),
                getTimeOfDay()
              ),
            immediateToast: '🌿🐾 Milo is zooming out to roll around on the grass!',
            droppedToast: '🌧️ Lawn rolling requires clear daytime weather.',
          }),
      },
      {
        id: 'milo:patio_snooze',
        label: '🛋️ Snooze on Patio Furniture',
        onClick: () =>
          submitManualAction({
            channel: 'milo',
            ownerLabel: milo.displayName,
            label: '🛋️ Snooze on Patio Furniture',
            agentIds: ['milo'],
            dedupeKey: 'milo:patio_snooze',
            evaluate: () => {
              if (getWeather() !== 'clear' || getTimeOfDay() === 'night') return 'drop';
              return isAgentFree(milo) && !activityDirector.isCatUsingCatFlap('milo')
                ? 'ready'
                : 'wait';
            },
            execute: () =>
              activityDirector.triggerCatFlapTrip(
                milo,
                navGrid,
                activityAgents,
                agents,
                activityCallbacks,
                'patio_snooze',
                getWeather(),
                getTimeOfDay()
              ),
            immediateToast: '🛋️ Milo is heading out to snooze on the West Patio furniture!',
            droppedToast: '🌧️ Patio snoozing requires clear daytime weather.',
          }),
      },
      {
        id: 'milo:belly_roll',
        label: '🐾 Belly-Up Floor Roll',
        onClick: () =>
          submitManualAction({
            channel: 'milo',
            ownerLabel: milo.displayName,
            label: '🐾 Belly-Up Floor Roll',
            agentIds: ['milo'],
            dedupeKey: 'milo:belly_roll',
            canRunNow: () => isAgentFree(milo) && !activityDirector.isBellyRollActive,
            execute: () =>
              activityDirector.triggerPetBellyRoll(
                'milo',
                navGrid,
                activityAgents,
                agents,
                activityCallbacks,
                undefined,
                true
              ),
            immediateToast: '🐾 Milo flopped belly-up wiggling for baby-talk belly rubs!',
          }),
      },
      {
        id: 'milo:feather_wand',
        label: '🪶 Wave Feather Stick for Cat',
        onClick: () =>
          submitManualAction({
            channel: 'milo',
            ownerLabel: milo.displayName,
            label: '🪶 Wave Feather Stick',
            agentIds: ['milo'],
            dedupeKey: 'milo:feather_wand',
            evaluate: () => {
              if (!activityDirector.hasToyInWorldOrActiveRoutine('cat_feather_wand', worldRegistry)) {
                return 'drop';
              }
              return isAgentFree(milo) && !activityDirector.isFeatherWandActive ? 'ready' : 'wait';
            },
            execute: () =>
              activityDirector.triggerFeatherWandPlay(
                'milo',
                navGrid,
                worldRegistry,
                activityAgents,
                agents,
                activityCallbacks,
                { allowNapping: true }
              ),
            immediateToast: '🪶 Milo is grabbing the Cat Feather Stick in his mouth to tease a cat!',
            droppedToast:
              '🪶 No awake indoor cat is currently free to play (or the feather stick was removed).',
          }),
      },
      {
        id: 'milo:zoomies',
        label: '⚡ Best-Pals Zoomies with Raja',
        onClick: () =>
          submitManualAction({
            channel: 'milo',
            ownerLabel: milo.displayName,
            label: '⚡ Best-Pals Zoomies',
            agentIds: ['raja', 'milo'],
            dedupeKey: 'pair:zoomies',
            canRunNow: () =>
              isAgentFree(raja) &&
              isAgentFree(milo) &&
              raja.floor === milo.floor &&
              !petDirector.isPlayChaseActive,
            execute: () =>
              petDirector.triggerPlayChase(
                navGrid,
                raja,
                milo,
                activityCallbacks.showBubble,
                agents,
                activityCallbacks.playSound,
                true
              ),
            immediateToast: '⚡ Milo & Raja kicked off indoor best-pals zoomies!',
            droppedToast: '⚡ Milo & Raja were on different floors — zoomies command cleared.',
          }),
      },
    ],
  };
}
