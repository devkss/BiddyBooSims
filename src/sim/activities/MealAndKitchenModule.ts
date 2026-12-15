import {
  getSimConfig,
  isRoutineAutoEnabled,
  recordSimTrace,
  sampleRoutineCooldown,
  scaledDuration,
} from '../../config/simConfig';
import type { TimeOfDay } from '../../dialogue/types';
import type { CarriedPropKind, KandyRoutineAction } from '../../render/CharacterRig';
import { LOCK_PRIORITY } from '../AgentLeaseManager';
import type { CharacterAgent } from '../CharacterAgent';
import type { NavGrid } from '../NavGrid';
import { findNearestUnoccupiedWalkableTile, getSlotOccupant } from '../Occupancy';
import { simRandom } from '../rng';
import type { ResolvedInteractionSlot, WorldRegistry } from '../WorldRegistry';
import {
  type ActivityAgents,
  type ActivityCallbacks,
  type ActivityState,
  type DirtySinkItem,
  type KitchenPropItem,
  type MealKind,
} from './types';

const KANDY_COLOR = '#d97706';

export type MealStationTarget =
  | 'fridge'
  | 'counter'
  | 'high_cupboard'
  | 'low_cupboard'
  | 'hob'
  | 'sink'
  | 'table'
  | 'sofa';

export interface MealStepDef {
  id: string;
  target: MealStationTarget;
  walkingStatus: string;
  performingStatus: string;
  action: KandyRoutineAction;
  /** Optional sound played periodically while performing (e.g. pan_sizzle / cutlery_clink). */
  loopSfx?: 'pan_sizzle' | 'cutlery_clink';
  loopSfxIntervalSec?: number;
  getDurationSec: () => number;
  onBeforeWalk?: (ctx: MealStepContext) => void;
  onArrive: (ctx: MealStepContext) => void;
  onComplete?: (ctx: MealStepContext) => void;
}

interface MealStepContext {
  kandy: CharacterAgent;
  state: ActivityState;
  callbacks: ActivityCallbacks;
  registry: WorldRegistry;
  emitVfx: () => void;
  addDirtySinkItem: (item: DirtySinkItem) => void;
}

/**
 * Returns true when autonomous Kandy Breakfast is allowed:
 * - In live UK-clock Auto mode (`ukHour` provided): strictly 8:00 AM–10:59 AM UK time (`timeOfDay === 'morning' && ukHour >= 8 && ukHour < 11`).
 * - When the user explicitly selects HUD `Morning` mode (`ukHour === undefined`): enabled whenever `timeOfDay === 'morning'`.
 */
export function isBreakfastWindow(timeOfDay: TimeOfDay, ukHour?: number): boolean {
  if (timeOfDay !== 'morning') return false;
  if (ukHour === undefined) return true;
  return ukHour >= 8 && ukHour < 11;
}

function addCounterProp(state: ActivityState, item: KitchenPropItem): void {
  if (!state.mealCounterItems.includes(item)) state.mealCounterItems.push(item);
}

function removeCounterProp(state: ActivityState, item: KitchenPropItem): void {
  state.mealCounterItems = state.mealCounterItems.filter((i) => i !== item);
}

function addTableProp(state: ActivityState, item: KitchenPropItem): void {
  if (!state.mealTableItems.includes(item)) state.mealTableItems.push(item);
}

function removeTableProp(state: ActivityState, item: KitchenPropItem): void {
  state.mealTableItems = state.mealTableItems.filter((i) => i !== item);
}

/**
 * Declarative recipe step definitions (extensible for future Lunch & Dinner recipes!).
 */
const CEREAL_BREAKFAST_STEPS: readonly MealStepDef[] = [
  {
    id: 'fridge_get_milk',
    target: 'fridge',
    walkingStatus: 'Heading to fridge for milk 🥛',
    performingStatus: 'Getting milk from the fridge 🥛',
    action: 'none',
    getDurationSec: () => scaledDuration(0.9, 0.4),
    onArrive: ({ kandy, callbacks }) => {
      kandy.carriedItem = 'milk_jug';
      callbacks.playSound?.('item_pickup');
    },
  },
  {
    id: 'counter_place_milk',
    target: 'counter',
    walkingStatus: 'Carrying milk to kitchen counter 🥛',
    performingStatus: 'Putting milk on kitchen counter 🥛',
    action: 'none',
    getDurationSec: () => scaledDuration(0.7, 0.35),
    onArrive: ({ kandy, state, callbacks, emitVfx }) => {
      kandy.carriedItem = 'none';
      addCounterProp(state, 'milk_jug');
      callbacks.playSound?.('item_drop');
      emitVfx();
    },
  },
  {
    id: 'cupboard_get_cereal_bowl',
    target: 'high_cupboard',
    walkingStatus: 'Heading to wall cupboard for cereal & bowl 🥣',
    performingStatus: 'Reaching head-height cupboard for cereal & bowl 🥣',
    action: 'reach_high_cupboard',
    getDurationSec: () => scaledDuration(1.3, 0.5),
    onArrive: ({ kandy, callbacks }) => {
      kandy.carriedItem = 'cereal_box';
      callbacks.playSound?.('item_pickup');
    },
  },
  {
    id: 'counter_pour_cereal',
    target: 'counter',
    walkingStatus: 'Taking cereal box & bowl to counter 🥣',
    performingStatus: 'Pouring cereal into bowl 🥣',
    action: 'none',
    getDurationSec: () => scaledDuration(1.5, 0.6),
    onArrive: ({ kandy, state, callbacks, emitVfx }) => {
      kandy.carriedItem = 'cereal_box';
      addCounterProp(state, 'cereal_bowl');
      callbacks.playSound?.('cereal_pour');
      emitVfx();
    },
  },
  {
    id: 'cupboard_return_cereal',
    target: 'high_cupboard',
    walkingStatus: 'Putting cereal box back in cupboard 📦',
    performingStatus: 'Storing cereal box in head-height cupboard 📦',
    action: 'reach_high_cupboard',
    getDurationSec: () => scaledDuration(1.1, 0.45),
    onArrive: ({ kandy, callbacks }) => {
      kandy.carriedItem = 'none';
      callbacks.playSound?.('item_drop');
    },
  },
  {
    id: 'counter_pour_milk_spoon',
    target: 'counter',
    walkingStatus: 'Back to counter for milk & spoon 🥛🥄',
    performingStatus: 'Pouring milk on cereal & adding spoon 🥛🥄',
    action: 'none',
    getDurationSec: () => scaledDuration(1.5, 0.6),
    onArrive: ({ kandy, callbacks }) => {
      kandy.carriedItem = 'milk_jug';
      callbacks.playSound?.('liquid_pour');
    },
    onComplete: ({ kandy, state, callbacks, emitVfx }) => {
      removeCounterProp(state, 'milk_jug');
      removeCounterProp(state, 'cereal_bowl');
      kandy.carriedItem = 'milk_and_bowl';
      callbacks.playSound?.('cutlery_clink');
      emitVfx();
    },
  },
  {
    id: 'fridge_return_milk',
    target: 'fridge',
    walkingStatus: 'Putting milk back in fridge (bowl in hand!) 🥛🥣',
    performingStatus: 'Popping milk back into the fridge 🥛',
    action: 'none',
    getDurationSec: () => scaledDuration(0.95, 0.4),
    onArrive: ({ kandy, callbacks }) => {
      kandy.carriedItem = 'cereal_bowl';
      callbacks.playSound?.('item_drop');
    },
  },
  {
    id: 'sofa_eat_cereal',
    target: 'sofa',
    walkingStatus: 'Taking cereal bowl & spoon to the sofa 🥣',
    performingStatus: 'Enjoying cereal on the sofa 🥣🥄',
    action: 'eat_meal',
    loopSfx: 'cutlery_clink',
    loopSfxIntervalSec: 3.4,
    getDurationSec: () => scaledDuration(getSimConfig().durations.breakfastEatSec, 4.0),
    onArrive: ({ kandy, callbacks }) => {
      kandy.carriedItem = 'cereal_bowl';
      callbacks.showBubble(
        'kandy',
        '👓 Kandy',
        KANDY_COLOR,
        'Proper crunchy cereal on the sofa — lovely way to start the morning! 🥣',
        3.0
      );
    },
  },
  {
    id: 'sink_drop_cereal_bowl',
    target: 'sink',
    walkingStatus: 'Taking empty cereal bowl & spoon to sink 🫧',
    performingStatus: 'Popping cereal bowl & spoon in the sink 🫧',
    action: 'none',
    getDurationSec: () => scaledDuration(0.8, 0.35),
    onBeforeWalk: ({ kandy }) => {
      kandy.carriedItem = 'cereal_bowl';
    },
    onArrive: ({ kandy, callbacks, addDirtySinkItem }) => {
      kandy.carriedItem = 'none';
      callbacks.playSound?.('item_drop');
      callbacks.playSound?.('cutlery_clink');
      addDirtySinkItem('cereal_bowl');
      callbacks.showBubble(
        'kandy',
        '👓 Kandy',
        KANDY_COLOR,
        'Lovely breakfast! Popping the bowl in the sink for washing up. 🥣🫧',
        2.8
      );
    },
  },
];

const COOKED_BREAKFAST_STEPS: readonly MealStepDef[] = [
  {
    id: 'fridge_get_eggs_sausages',
    target: 'fridge',
    walkingStatus: 'Heading to fridge for eggs & sausages 🍳',
    performingStatus: 'Getting eggs & sausages from fridge 🍳',
    action: 'none',
    getDurationSec: () => scaledDuration(1.0, 0.4),
    onArrive: ({ kandy, callbacks }) => {
      kandy.carriedItem = 'eggs_and_sausages';
      callbacks.playSound?.('item_pickup');
    },
  },
  {
    id: 'counter_place_eggs_sausages',
    target: 'counter',
    walkingStatus: 'Carrying eggs & sausages to kitchen counter 🍳',
    performingStatus: 'Setting eggs & sausages on the counter 🍳',
    action: 'none',
    getDurationSec: () => scaledDuration(0.75, 0.35),
    onArrive: ({ kandy, state, callbacks, emitVfx }) => {
      kandy.carriedItem = 'none';
      addCounterProp(state, 'eggs_and_sausages');
      callbacks.playSound?.('item_drop');
      emitVfx();
    },
  },
  {
    id: 'low_cupboard_get_pan',
    target: 'low_cupboard',
    walkingStatus: 'Getting frying pan from floor cupboard 🍳',
    performingStatus: 'Reaching floor-level cupboard for frying pan 🍳',
    action: 'reach_low_cupboard',
    getDurationSec: () => scaledDuration(1.3, 0.5),
    onArrive: ({ kandy, callbacks }) => {
      kandy.carriedItem = 'frying_pan';
      callbacks.playSound?.('item_pickup');
    },
    onComplete: ({ kandy, state, callbacks, emitVfx }) => {
      kandy.carriedItem = 'none';
      state.mealHobPan = 'empty';
      callbacks.playSound?.('item_drop');
      emitVfx();
    },
  },
  {
    id: 'hob_cook_breakfast',
    target: 'hob',
    walkingStatus: 'Putting sausages & eggs on the stove 🍳🔥',
    performingStatus: 'Cooking sausages & eggs on the stove! 🍳🔥',
    action: 'cook_hob',
    loopSfx: 'pan_sizzle',
    loopSfxIntervalSec: 2.2,
    getDurationSec: () => scaledDuration(getSimConfig().durations.breakfastCookSec, 2.5),
    onArrive: ({ kandy, state, callbacks, emitVfx }) => {
      kandy.carriedItem = 'none';
      removeCounterProp(state, 'eggs_and_sausages');
      state.mealHobPan = 'cooking';
      callbacks.playSound?.('pan_sizzle');
      callbacks.showBubble(
        'kandy',
        '👓 Kandy',
        KANDY_COLOR,
        'Sausages and eggs sizzling nicely — smells proper gorgeous! 🍳🔥',
        3.0
      );
      emitVfx();
    },
    onComplete: ({ state, emitVfx }) => {
      state.mealHobPan = 'cooked';
      emitVfx();
    },
  },
  {
    id: 'high_cupboard_get_plate',
    target: 'high_cupboard',
    walkingStatus: 'Grabbing a dinner plate from wall cupboard 🍽️',
    performingStatus: 'Taking plate from head-height cupboard 🍽️',
    action: 'reach_high_cupboard',
    getDurationSec: () => scaledDuration(1.15, 0.45),
    onArrive: ({ kandy, callbacks }) => {
      kandy.carriedItem = 'clean_dish';
      callbacks.playSound?.('item_pickup');
    },
  },
  {
    id: 'counter_plate_up',
    target: 'counter',
    walkingStatus: 'Plating sausages & eggs on the counter 🍳🍽️',
    performingStatus: 'Sliding cooked sausages & eggs onto plate 🍳🍽️',
    action: 'none',
    getDurationSec: () => scaledDuration(1.4, 0.55),
    onArrive: ({ kandy, state, callbacks, emitVfx }) => {
      kandy.carriedItem = 'none';
      state.mealHobPan = 'none';
      addCounterProp(state, 'breakfast_plate');
      callbacks.playSound?.('cutlery_clink');
      emitVfx();
    },
    onComplete: ({ kandy, callbacks }) => {
      kandy.carriedItem = 'frying_pan';
      callbacks.playSound?.('item_pickup');
    },
  },
  {
    id: 'sink_drop_frying_pan',
    target: 'sink',
    walkingStatus: 'Putting frying pan into the kitchen sink 🍳🫧',
    performingStatus: 'Dropping frying pan in the sink to soak 🫧',
    action: 'none',
    getDurationSec: () => scaledDuration(0.85, 0.35),
    onArrive: ({ kandy, callbacks, addDirtySinkItem }) => {
      kandy.carriedItem = 'none';
      callbacks.playSound?.('item_drop');
      addDirtySinkItem('frying_pan');
    },
  },
  {
    id: 'counter_pickup_plate',
    target: 'counter',
    walkingStatus: 'Picking up breakfast plate with knife & fork 🍽️',
    performingStatus: 'Grabbing plated breakfast & cutlery 🍽️',
    action: 'none',
    getDurationSec: () => scaledDuration(0.65, 0.3),
    onArrive: ({ kandy, state, callbacks, emitVfx }) => {
      removeCounterProp(state, 'breakfast_plate');
      kandy.carriedItem = 'breakfast_plate';
      callbacks.playSound?.('cutlery_clink');
      emitVfx();
    },
  },
  {
    id: 'table_place_plate',
    target: 'table',
    walkingStatus: 'Carrying cooked breakfast & cutlery to table 🍳🍽️',
    performingStatus: 'Setting breakfast plate on the table 🍽️',
    action: 'none',
    getDurationSec: () => scaledDuration(0.7, 0.3),
    onArrive: ({ kandy, state, callbacks, emitVfx }) => {
      if (state.mealTablePos) {
        kandy.carriedItem = 'none';
        addTableProp(state, 'breakfast_plate');
        callbacks.playSound?.('item_drop');
        callbacks.playSound?.('cutlery_clink');
        emitVfx();
      }
    },
  },
  {
    id: 'sofa_eat_cooked',
    target: 'sofa',
    walkingStatus: 'Sitting down on the sofa for cooked breakfast 🍳',
    performingStatus: 'Tucking into sausages & eggs on the sofa! 🍳🍴',
    action: 'eat_meal',
    loopSfx: 'cutlery_clink',
    loopSfxIntervalSec: 3.1,
    getDurationSec: () => scaledDuration(getSimConfig().durations.breakfastEatSec, 4.0),
    onArrive: ({ kandy, state, callbacks, emitVfx }) => {
      // Pull the breakfast plate cleanly off the coffee table onto Kandy's centered lap/left hand
      // so the plate sits directly in front of him while his right hand eats with his fork!
      removeTableProp(state, 'breakfast_plate');
      kandy.carriedItem = 'breakfast_plate';
      emitVfx();
      callbacks.showBubble(
        'kandy',
        '👓 Kandy',
        KANDY_COLOR,
        'Best cooked breakfast in town — sausages & eggs cooked to perfection! 🍳🍴',
        3.2
      );
    },
  },
  {
    id: 'sink_drop_plate',
    target: 'sink',
    walkingStatus: 'Clearing breakfast plate & cutlery to sink 🫧',
    performingStatus: 'Putting plate & cutlery in the kitchen sink 🫧',
    action: 'none',
    getDurationSec: () => scaledDuration(0.85, 0.35),
    onBeforeWalk: ({ kandy, state, callbacks, emitVfx }) => {
      removeTableProp(state, 'breakfast_plate');
      kandy.carriedItem = 'breakfast_plate';
      callbacks.playSound?.('cutlery_clink');
      emitVfx();
    },
    onArrive: ({ kandy, callbacks, addDirtySinkItem }) => {
      kandy.carriedItem = 'none';
      callbacks.playSound?.('item_drop');
      callbacks.playSound?.('cutlery_clink');
      addDirtySinkItem('breakfast_plate');
      callbacks.showBubble(
        'kandy',
        '👓 Kandy',
        KANDY_COLOR,
        'Sorted! Plate and pan are in the sink ready for a wash-up later. 🍽️🫧',
        2.8
      );
    },
  },
];

export const MEAL_RECIPES: Readonly<Record<MealKind, readonly MealStepDef[]>> = {
  cereal_breakfast: CEREAL_BREAKFAST_STEPS,
  cooked_breakfast: COOKED_BREAKFAST_STEPS,
};

const EMPTY_MEAL_VFX = () => ({
  counterItems: [] as KitchenPropItem[],
  hobPan: 'none' as const,
  tableItems: [] as KitchenPropItem[],
});

/**
 * Reusable Meal & Kitchen Engine + Dirty Sink Wash-Up controller (V2.52 — Milestone 3).
 * Designed cleanly so future Lunch & Dinner recipes plug into `MEAL_RECIPES` with zero structural rewrites!
 */
export class MealAndKitchenModule {
  private resumeStepRemainingSec = 0;
  private resumeParkedLocation: 'counter' | 'table' = 'counter';
  private resumeCarriedItem: CarriedPropKind = 'none';
  private resumePropVisual: KitchenPropItem | null = null;

  constructor(private readonly state: ActivityState) {}

  private cacheKitchenStationPoses(registry: WorldRegistry): void {
    const s = this.state;
    const counter =
      registry.getAll().find((o) => o.def.defId === 'kitchen_right_return') ??
      registry.getAll().find((o) => o.def.defId === 'kitchen_cooker_run');
    if (counter) {
      s.mealCounterPos = registry.getWorldCenter(counter);
      s.mealCounterRot = counter.rotation;
    } else {
      s.mealCounterPos = null;
      s.mealCounterRot = 0;
    }

    const cooker = registry.getAll().find((o) => o.def.defId === 'kitchen_cooker_run');
    if (cooker) {
      s.mealHobPos = registry.getWorldCenter(cooker);
      s.mealHobRot = cooker.rotation;
    } else {
      s.mealHobPos = null;
      s.mealHobRot = 0;
    }

    const table =
      registry.getAll().find((o) => o.def.defId === 'rustic_iron_coffee_table') ??
      registry.getAll().find((o) => o.def.defId === 'coffee_table');
    if (table) {
      s.mealTablePos = registry.getWorldCenter(table);
      s.mealTableRot = table.rotation;
    } else {
      s.mealTablePos = null;
      s.mealTableRot = 0;
    }

    const sink = registry.getAll().find((o) => o.def.defId === 'kitchen_sink_washer_run');
    if (sink) {
      s.mealSinkPos = registry.getWorldCenter(sink);
      s.mealSinkRot = sink.rotation;
    } else {
      s.mealSinkPos = null;
      s.mealSinkRot = 0;
    }
  }

  private emitMealVfx(callbacks: ActivityCallbacks): void {
    const s = this.state;
    callbacks.setKitchenMealVFX?.({
      counterItems: [...s.mealCounterItems],
      hobPan: s.mealHobPan,
      tableItems: [...s.mealTableItems],
      counterPos: s.mealCounterPos ? { ...s.mealCounterPos } : undefined,
      counterRot: s.mealCounterRot,
      hobPos: s.mealHobPos ? { ...s.mealHobPos } : undefined,
      hobRot: s.mealHobRot,
      tablePos: s.mealTablePos ? { ...s.mealTablePos } : undefined,
      tableRot: s.mealTableRot,
    });
  }

  private emitSinkVfx(callbacks: ActivityCallbacks): void {
    const s = this.state;
    callbacks.setDirtySinkVFX?.({
      items: [...s.dirtySinkItems],
      washing: s.sinkWashPhase === 'washing',
      sinkPos: s.mealSinkPos ? { ...s.mealSinkPos } : undefined,
      sinkRot: s.mealSinkRot,
    });
  }

  private addDirtySinkItem(item: DirtySinkItem, callbacks: ActivityCallbacks): void {
    if (!this.state.dirtySinkItems.includes(item)) {
      this.state.dirtySinkItems.push(item);
    }
    this.emitSinkVfx(callbacks);
  }

  private resolveStationSlot(
    target: MealStationTarget,
    registry: WorldRegistry,
    kandy: CharacterAgent,
    allAgents: readonly CharacterAgent[]
  ): ResolvedInteractionSlot | null {
    if (target === 'fridge') {
      const obj =
        registry.getAll().find((o) => o.def.defId === 'photo_fridge_freezer') ??
        registry.getAll().find((o) => o.def.defId === 'fridge');
      return obj ? registry.resolveSlots(obj, 'human')[0] ?? null : null;
    }
    if (target === 'counter') {
      const obj =
        registry.getAll().find((o) => o.def.defId === 'kitchen_right_return') ??
        registry.getAll().find((o) => o.def.defId === 'kitchen_cooker_run');
      return obj ? registry.resolveSlots(obj, 'human')[0] ?? null : null;
    }
    if (target === 'high_cupboard' || target === 'low_cupboard' || target === 'hob') {
      const obj = registry.getAll().find((o) => o.def.defId === 'kitchen_cooker_run');
      if (!obj) return null;
      const slots = registry.resolveSlots(obj, 'human');
      return slots.find((sl) => sl.slotId === 'cook_dinner') ?? slots[0] ?? null;
    }
    if (target === 'sink') {
      const obj = registry.getAll().find((o) => o.def.defId === 'kitchen_sink_washer_run');
      if (!obj) return null;
      const slots = registry.resolveSlots(obj, 'human');
      return slots.find((sl) => sl.slotId === 'wash_up_sink') ?? slots[0] ?? null;
    }
    if (target === 'table') {
      const obj =
        registry.getAll().find((o) => o.def.defId === 'rustic_iron_coffee_table') ??
        registry.getAll().find((o) => o.def.defId === 'coffee_table');
      return obj ? registry.resolveSlots(obj, 'human')[0] ?? null : null;
    }
    // 'sofa' -> prefer Navy Sofa center seat (front-and-center facing Coffee Table & TV!),
    // falling back cleanly to any free seat on Navy Sofa, Armchair, or Striped Chair!
    for (const defId of ['navy_sofa', 'navy_armchair', 'striped_yellow_chair']) {
      const objs = registry.getAll().filter((o) => o.def.defId === defId && o.floor === 0);
      for (const obj of objs) {
        const slots = registry
          .resolveSlots(obj, 'human')
          .filter((sl) => sl.posture === 'sit' && !getSlotOccupant(sl, allAgents, kandy.id, true));
        if (slots.length > 0) {
          const centerSlot = slots.find((sl) => sl.slotId === 'sit_center');
          return centerSlot ?? slots[Math.floor(simRandom() * slots.length)];
        }
      }
    }
    return null;
  }

  private isKandyBusyInCoreRoutine(): boolean {
    const s = this.state;
    return (
      s.toiletPhase !== 'idle' ||
      s.smokePhase !== 'idle' ||
      s.gardenSmokePhase !== 'idle' ||
      s.coffeePhase !== 'idle' ||
      s.doorPhase !== 'idle' ||
      s.kitchenRefugees.has('kandy') ||
      s.rajaTpPhase === 'kandy_to_mess' ||
      s.rajaTpPhase === 'kandy_cleaning' ||
      s.laserPhase !== 'idle' ||
      s.arcadePhase !== 'idle' ||
      s.readingPhase !== 'idle' ||
      s.sinkWashPhase !== 'idle' ||
      (s.bellyPhase !== 'idle' && s.bellyHelperId === 'kandy') ||
      s.teddyPhase === 'caught_spray' ||
      Boolean(s.kandyTidyingPropId)
    );
  }

  private getCurrentRecipe(): readonly MealStepDef[] | null {
    return this.state.mealKind ? MEAL_RECIPES[this.state.mealKind] : null;
  }

  private dispatchStepWalk(
    step: MealStepDef,
    grid: NavGrid,
    registry: WorldRegistry,
    kandy: CharacterAgent,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): boolean {
    const s = this.state;
    const cfg = getSimConfig();
    const speedFactor = Math.max(0.35, Math.min(cfg.characterSpeeds.kandy, cfg.global.actionTempo));

    if (kandy.getActiveSlot()) {
      kandy.vacateActiveSlot(grid, allAgents);
    }
    kandy.kandyAction = 'none';

    const stepCtx = this.makeStepContext(kandy, registry, callbacks);
    step.onBeforeWalk?.(stepCtx);

    // If table was removed in Build Mode on `table_place_plate`, skip straight to the next step cleanly!
    const slot = this.resolveStationSlot(step.target, registry, kandy, allAgents);
    if (!slot) {
      if (step.target === 'table') {
        s.mealStepIndex++;
        return this.startCurrentStep(grid, registry, kandy, allAgents, callbacks);
      }
      return false;
    }

    s.mealStepId = step.id;
    s.mealRepathRetries = 0;
    s.mealHardTimeout = Math.ceil(38 / speedFactor);
    s.mealPhase = 'walking_step';

    if (step.target === 'sofa') {
      if (!kandy.goToSlot(grid, slot, allAgents)) return false;
      kandy.statusLabel = step.walkingStatus;
      return true;
    }

    const approach =
      findNearestUnoccupiedWalkableTile(grid, slot.approachTile, allAgents, kandy.id, 2) ??
      slot.approachTile;
    const distNow = Math.hypot(kandy.position.x - slot.anchorPos.x, kandy.position.z - slot.anchorPos.z);
    if (kandy.floor === 0 && !kandy.onStairs && distNow <= 0.35) {
      // Already standing right at this exact station — consume any pending resume remaining timer cleanly!
      const overrideDur = this.resumeStepRemainingSec > 0 ? this.resumeStepRemainingSec : undefined;
      this.resumeStepRemainingSec = 0;
      kandy.stopWalking(false);
      this.enterPerformingStep(step, slot, kandy, registry, callbacks, overrideDur);
      return true;
    }
    if (!kandy.walkToTile(grid, approach, step.walkingStatus, allAgents)) {
      return false;
    }
    return true;
  }

  private startCurrentStep(
    grid: NavGrid,
    registry: WorldRegistry,
    kandy: CharacterAgent,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): boolean {
    const s = this.state;
    const recipe = this.getCurrentRecipe();
    if (!recipe || s.mealStepIndex >= recipe.length) {
      s.breakfastCooldown = sampleRoutineCooldown('breakfast', 0.2);
      this.teardownMeal(callbacks, true, grid, allAgents);
      return false;
    }
    const step = recipe[s.mealStepIndex];
    return this.dispatchStepWalk(step, grid, registry, kandy, allAgents, callbacks);
  }

  private makeStepContext(
    kandy: CharacterAgent,
    registry: WorldRegistry,
    callbacks: ActivityCallbacks
  ): MealStepContext {
    return {
      kandy,
      state: this.state,
      callbacks,
      registry,
      emitVfx: () => this.emitMealVfx(callbacks),
      addDirtySinkItem: (item) => this.addDirtySinkItem(item, callbacks),
    };
  }

  private enterPerformingStep(
    step: MealStepDef,
    slot: ResolvedInteractionSlot,
    kandy: CharacterAgent,
    registry: WorldRegistry,
    callbacks: ActivityCallbacks,
    overrideDurationSec?: number
  ): void {
    const s = this.state;
    const dur = overrideDurationSec ?? step.getDurationSec();

    kandy.inScriptOverride = true;
    if (step.target !== 'sofa') {
      kandy.yaw = slot.facingYaw;
      kandy.state = 'idle';
    }
    kandy.kandyAction = step.action;
    kandy.statusLabel = step.performingStatus;

    s.mealPhase = 'performing_step';
    s.mealStepId = step.id;
    s.mealStepTimer = dur;
    s.mealSfxTimer = step.loopSfxIntervalSec ? Math.min(1.6, step.loopSfxIntervalSec * 0.7) : 99;
    s.mealHardTimeout = Math.max(18, dur + 14);

    if (overrideDurationSec === undefined) {
      step.onArrive(this.makeStepContext(kandy, registry, callbacks));
    }
  }

  /**
   * Triggers Kandy's 50/50 Cereal or Cooked Breakfast routine (either specific kind or random 50/50 via `simRandom()`).
   */
  triggerKandyBreakfast(
    kind: MealKind | undefined,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): boolean {
    const s = this.state;
    const { kandy } = agents;
    if (s.mealPhase !== 'idle') return false;
    if (
      kandy.isOutdoors ||
      kandy.onStairs ||
      kandy.inScriptOverride ||
      kandy.inFreeformMotion ||
      kandy.isJumping ||
      this.isKandyBusyInCoreRoutine()
    ) {
      return false;
    }

    const chosenKind: MealKind =
      kind ?? (simRandom() < 0.5 ? 'cereal_breakfast' : 'cooked_breakfast');

    this.cacheKitchenStationPoses(registry);
    if (!s.mealCounterPos && !s.mealHobPos) return false;
    // Pre-check Fridge & downstairs Sofa/Chair availability before emitting start bubble or locking lease!
    if (!this.resolveStationSlot('fridge', registry, kandy, allAgents)) return false;
    if (!this.resolveStationSlot('sofa', registry, kandy, allAgents)) return false;

    if (
      !s.leases.tryAcquire(kandy, {
        ownerId: 'kandy_meal',
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.pauseMealForInterruption('nearest', callbacks, grid, allAgents),
      })
    ) {
      return false;
    }

    // Clear any stale paused breakfast or leftover resume state when starting fresh!
    s.pausedMeal = null;
    this.resumeStepRemainingSec = 0;
    this.resumeCarriedItem = 'none';
    this.resumePropVisual = null;
    s.mealKind = chosenKind;
    s.mealStepIndex = 0;
    s.mealStepId = null;
    s.mealCounterItems = [];
    s.mealHobPan = 'none';
    s.mealTableItems = [];
    this.emitMealVfx(callbacks);

    recordSimTrace(
      'routine',
      chosenKind === 'cereal_breakfast' ? '🥣 Kandy Cereal Breakfast started' : '🍳 Kandy Cooked Breakfast started'
    );
    callbacks.showBubble(
      'kandy',
      '👓 Kandy',
      KANDY_COLOR,
      chosenKind === 'cereal_breakfast'
        ? 'Time for a nice bowl of cereal! 🥣🥛'
        : 'Fancy a proper cooked breakfast — sausages and eggs! 🍳',
      2.8
    );

    if (!this.startCurrentStep(grid, registry, kandy, allAgents, callbacks)) {
      this.teardownMeal(callbacks, true, grid, allAgents);
      return false;
    }
    return true;
  }

  private mapCarriedToVisualProp(item: CarriedPropKind): KitchenPropItem | null {
    switch (item) {
      case 'milk_jug':
        return 'milk_jug';
      case 'cereal_box':
        return 'cereal_box';
      case 'cereal_bowl':
      case 'milk_and_bowl':
        return 'cereal_bowl';
      case 'eggs_and_sausages':
        return 'eggs_and_sausages';
      case 'frying_pan':
        return 'frying_pan_empty';
      case 'breakfast_plate':
        return 'breakfast_plate';
      default:
        return null;
    }
  }

  private parkVisualOnSurface(
    surface: 'counter' | 'table',
    carried: CarriedPropKind
  ): KitchenPropItem | null {
    const s = this.state;
    const add = surface === 'counter' ? addCounterProp : addTableProp;
    if (carried === 'milk_and_bowl') {
      add(s, 'milk_jug');
      add(s, 'cereal_bowl');
      return 'cereal_bowl';
    }
    const vis = this.mapCarriedToVisualProp(carried);
    if (vis) add(s, vis);
    return vis;
  }

  private unparkVisualFromSurface(
    surface: 'counter' | 'table',
    carried: CarriedPropKind,
    propVisual: KitchenPropItem | null
  ): void {
    const s = this.state;
    const rem = surface === 'counter' ? removeCounterProp : removeTableProp;
    if (carried === 'milk_and_bowl') {
      rem(s, 'milk_jug');
      rem(s, 'cereal_bowl');
    } else if (propVisual) {
      rem(s, propVisual);
    }
  }

  /**
   * Pauses active Breakfast on organic interruptions (Queen Rani Door Service, Ginger Intruder, Toilet, Set Scene):
   * parks carried breakfast items visibly on the nearest surface (Kitchen Counter or Coffee Table — strictly Counter
   * during Ginger Kitchen raids, never spawning mid-air props if a surface was removed in Build Mode!) and resumes
   * automatically once Kandy is free.
   */
  pauseMealForInterruption(
    preferSurface: 'nearest' | 'counter',
    callbacks: ActivityCallbacks,
    grid?: NavGrid,
    allAgents?: readonly CharacterAgent[]
  ): void {
    const s = this.state;
    if (s.mealPhase === 'idle' || !s.mealKind) return;

    const kandy = allAgents?.find((a) => a.id === 'kandy');
    if (!kandy) {
      this.teardownMeal(callbacks, true, grid, allAgents);
      return;
    }

    // Re-interrupted mid-walk back to already-parked items -> preserve exact checkpoint without dropping props!
    if (s.mealPhase === 'to_parked_resume') {
      s.pausedMeal = {
        mealKind: s.mealKind,
        stepIndex: s.mealStepIndex,
        stepRemainingSec: this.resumeStepRemainingSec,
        parkedLocation: this.resumeParkedLocation,
        parkedCarriedItem: this.resumeCarriedItem,
        parkedPropVisual: this.resumePropVisual,
        counterItems: [...s.mealCounterItems],
        hobPan: s.mealHobPan,
        tableItems: [...s.mealTableItems],
        resumeDelaySec: 1.4,
      };
      this.teardownMeal(callbacks, false, grid, allAgents);
      return;
    }

    let chosenSurface: 'counter' | 'table' | null = null;
    if (preferSurface === 'counter') {
      chosenSurface = s.mealCounterPos ? 'counter' : s.mealTablePos ? 'table' : null;
    } else if (kandy.currentRoom === 'kitchen') {
      chosenSurface = s.mealCounterPos ? 'counter' : s.mealTablePos ? 'table' : null;
    } else {
      // In Living Room -> nearest is Coffee Table if present, else Kitchen Counter
      chosenSurface = s.mealTablePos ? 'table' : s.mealCounterPos ? 'counter' : null;
    }

    if (!chosenSurface) {
      this.teardownMeal(callbacks, true, grid, allAgents);
      return;
    }

    const carried = kandy.carriedItem;
    const parkedVisual = carried !== 'none' ? this.parkVisualOnSurface(chosenSurface, carried) : null;
    const remainingSec =
      s.mealPhase === 'performing_step'
        ? Math.max(1.5, s.mealStepTimer)
        : this.resumeStepRemainingSec;

    s.pausedMeal = {
      mealKind: s.mealKind,
      stepIndex: s.mealStepIndex,
      stepRemainingSec: remainingSec,
      parkedLocation: chosenSurface,
      parkedCarriedItem: carried,
      parkedPropVisual: parkedVisual,
      counterItems: [...s.mealCounterItems],
      hobPan: s.mealHobPan,
      tableItems: [...s.mealTableItems],
      resumeDelaySec: 1.4,
    };

    if (carried !== 'none') {
      callbacks.playSound?.('item_drop');
    }
    this.emitMealVfx(callbacks);
    callbacks.showBubble(
      'kandy',
      '👓 Kandy',
      KANDY_COLOR,
      preferSurface === 'counter'
        ? 'Ginger!! Putting breakfast down on the counter — run!! 🙀'
        : chosenSurface === 'table'
          ? 'Popping my breakfast on the table for a sec — back shortly! 🍳'
          : 'Setting breakfast down on the counter for a sec — back shortly! 🍳',
      2.6
    );

    this.teardownMeal(callbacks, false, grid, allAgents);
  }

  private tryResumePausedMeal(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): boolean {
    const s = this.state;
    const paused = s.pausedMeal;
    const { kandy } = agents;
    if (!paused || s.mealPhase !== 'idle') return false;
    if (
      s.gingerIntruderPhase !== 'idle' ||
      kandy.isOutdoors ||
      kandy.onStairs ||
      kandy.inScriptOverride ||
      kandy.inFreeformMotion ||
      kandy.isJumping ||
      this.isKandyBusyInCoreRoutine() ||
      s.leases.hasLease(kandy) ||
      s.isAgentReservedForManual('kandy')
    ) {
      return false;
    }

    if (
      !s.leases.tryAcquire(kandy, {
        ownerId: 'kandy_meal',
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.pauseMealForInterruption('nearest', callbacks, grid, allAgents),
      })
    ) {
      return false;
    }

    this.cacheKitchenStationPoses(registry);
    if (kandy.getActiveSlot()) kandy.vacateActiveSlot(grid, allAgents);

    s.mealKind = paused.mealKind;
    s.mealStepIndex = paused.stepIndex;
    s.mealCounterItems = [...paused.counterItems];
    s.mealHobPan = paused.hobPan;
    s.mealTableItems = [...paused.tableItems];
    this.resumeStepRemainingSec = paused.stepRemainingSec;
    this.resumeParkedLocation = paused.parkedLocation;
    this.resumeCarriedItem = paused.parkedCarriedItem;
    this.resumePropVisual = paused.parkedPropVisual;
    s.pausedMeal = null;

    const cfg = getSimConfig();
    const speedFactor = Math.max(0.35, Math.min(cfg.characterSpeeds.kandy, cfg.global.actionTempo));

    // If Kandy set something down on the Counter or Coffee Table, walk back there to pick it up first!
    if (paused.parkedCarriedItem !== 'none') {
      const slot = this.resolveStationSlot(paused.parkedLocation, registry, kandy, allAgents);
      if (slot) {
        const approach =
          findNearestUnoccupiedWalkableTile(grid, slot.approachTile, allAgents, kandy.id, 2) ??
          slot.approachTile;
        const distNow = Math.hypot(kandy.position.x - slot.anchorPos.x, kandy.position.z - slot.anchorPos.z);
        if (kandy.floor === 0 && !kandy.onStairs && distNow <= 1.45) {
          return this.finishPickupAndResumeStep(grid, registry, kandy, allAgents, callbacks);
        }
        if (kandy.walkToTile(grid, approach, 'Heading back to pick up breakfast 🍳', allAgents)) {
          s.mealPhase = 'to_parked_resume';
          s.mealStepId = 'resume_pickup';
          s.mealRepathRetries = 0;
          s.mealHardTimeout = Math.ceil(36 / speedFactor);
          callbacks.showBubble(
            'kandy',
            '👓 Kandy',
            KANDY_COLOR,
            'Right — back to my breakfast! 🍳',
            2.4
          );
          return true;
        }
        // Surface exists but temporarily blocked -> defer retry cleanly without vanishing props!
        s.mealKind = null;
        s.mealPhase = 'idle';
        s.pausedMeal = { ...paused, resumeDelaySec: 1.5 };
        s.leases.release(kandy, 'kandy_meal');
        return false;
      }
      // Surface was removed in Build Mode while paused -> pick up directly and resume!
      return this.finishPickupAndResumeStep(grid, registry, kandy, allAgents, callbacks);
    }

    // Nothing was held in hand (e.g., cooking on hob) -> resume directly at checkpoint step!
    callbacks.showBubble(
      'kandy',
      '👓 Kandy',
      KANDY_COLOR,
      'Phew — back to finishing breakfast! 🍳',
      2.4
    );
    if (!this.startCurrentStep(grid, registry, kandy, allAgents, callbacks)) {
      this.teardownMeal(callbacks, true, grid, allAgents);
      return false;
    }
    return true;
  }

  private finishPickupAndResumeStep(
    grid: NavGrid,
    registry: WorldRegistry,
    kandy: CharacterAgent,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): boolean {
    this.unparkVisualFromSurface(
      this.resumeParkedLocation,
      this.resumeCarriedItem,
      this.resumePropVisual
    );
    kandy.carriedItem = this.resumeCarriedItem;
    this.resumeCarriedItem = 'none';
    this.resumePropVisual = null;
    callbacks.playSound?.('item_pickup');
    this.emitMealVfx(callbacks);

    if (!this.startCurrentStep(grid, registry, kandy, allAgents, callbacks)) {
      this.teardownMeal(callbacks, true, grid, allAgents);
      return false;
    }
    return true;
  }

  clearPausedMeal(callbacks: ActivityCallbacks): void {
    this.resumeStepRemainingSec = 0;
    this.resumeCarriedItem = 'none';
    this.resumePropVisual = null;
    if (this.state.pausedMeal) {
      this.state.pausedMeal = null;
      this.state.mealCounterItems = [];
      this.state.mealHobPan = 'none';
      this.state.mealTableItems = [];
      callbacks.setKitchenMealVFX?.(EMPTY_MEAL_VFX());
    }
  }

  /** Clears all persistent dirty Kitchen Sink dishes & VFX (used by Test Harness Reset All & Reset Layout). */
  clearDirtySink(callbacks: ActivityCallbacks): void {
    this.state.dirtySinkItems = [];
    this.state.sinkPutAwayQueue = [];
    callbacks.setKitchenTapVFX?.(false);
    this.emitSinkVfx(callbacks);
  }

  teardownMeal(
    callbacks: ActivityCallbacks,
    clearPaused: boolean,
    grid?: NavGrid,
    allAgents?: readonly CharacterAgent[]
  ): void {
    const s = this.state;
    const wasActive = s.mealPhase !== 'idle' || s.mealKind !== null;

    s.mealPhase = 'idle';
    s.mealKind = null;
    s.mealStepIndex = 0;
    s.mealStepId = null;
    s.mealStepTimer = 0;
    s.mealSfxTimer = 0;
    s.mealHardTimeout = 0;
    s.mealRepathRetries = 0;

    if (clearPaused) {
      s.pausedMeal = null;
      this.resumeStepRemainingSec = 0;
      this.resumeCarriedItem = 'none';
      this.resumePropVisual = null;
      s.mealCounterItems = [];
      s.mealHobPan = 'none';
      s.mealTableItems = [];
      callbacks.setKitchenMealVFX?.(EMPTY_MEAL_VFX());
    }

    if (wasActive && allAgents) {
      const kandy = allAgents.find((a) => a.id === 'kandy');
      if (kandy) {
        kandy.carriedItem = 'none';
        kandy.kandyAction = 'none';
        if (grid && kandy.getActiveSlot()) {
          kandy.vacateActiveSlot(grid, allAgents);
        }
        kandy.releaseScriptSafely();
        s.leases.release(kandy, 'kandy_meal');
      }
    }
  }

  triggerSinkWashUp(
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    callbacks: ActivityCallbacks
  ): boolean {
    const s = this.state;
    const { kandy } = agents;
    if (s.sinkWashPhase !== 'idle' || s.dirtySinkItems.length === 0) return false;
    if (s.mealPhase !== 'idle' || s.pausedMeal) return false;
    if (
      kandy.isOutdoors ||
      kandy.onStairs ||
      kandy.inScriptOverride ||
      kandy.inFreeformMotion ||
      kandy.isJumping ||
      this.isKandyBusyInCoreRoutine()
    ) {
      return false;
    }

    this.cacheKitchenStationPoses(registry);
    const sinkSlot = this.resolveStationSlot('sink', registry, kandy, allAgents);
    if (!sinkSlot) return false;

    if (
      !s.leases.tryAcquire(kandy, {
        ownerId: 'sink_wash',
        priority: LOCK_PRIORITY.casual,
        onPreempt: () => this.teardownSinkWashUp(callbacks, grid, allAgents),
      })
    ) {
      return false;
    }

    if (kandy.getActiveSlot()) kandy.vacateActiveSlot(grid, allAgents);

    const cfg = getSimConfig();
    const speedFactor = Math.max(0.35, Math.min(cfg.characterSpeeds.kandy, cfg.global.actionTempo));
    const approach =
      findNearestUnoccupiedWalkableTile(grid, sinkSlot.approachTile, allAgents, kandy.id, 2) ??
      sinkSlot.approachTile;

    const distNow = Math.hypot(kandy.position.x - sinkSlot.anchorPos.x, kandy.position.z - sinkSlot.anchorPos.z);
    if (kandy.floor === 0 && !kandy.onStairs && distNow <= 1.25) {
      kandy.stopWalking(false);
      this.beginSinkWashing(sinkSlot, kandy, callbacks);
      return true;
    }

    if (!kandy.walkToTile(grid, approach, 'Heading to kitchen sink to wash up 🫧', allAgents)) {
      s.leases.release(kandy, 'sink_wash');
      return false;
    }

    s.sinkWashPhase = 'to_sink';
    s.sinkWashRepathRetries = 0;
    s.sinkWashHardTimeout = Math.ceil(32 / speedFactor);
    s.sinkPutAwayQueue = [];
    recordSimTrace('routine', `🫧 Kandy Sink Wash-Up started (${s.dirtySinkItems.length} items)`);
    callbacks.showBubble(
      'kandy',
      '👓 Kandy',
      KANDY_COLOR,
      'Better wash up these dishes in the sink and put them away! 🫧',
      2.8
    );
    return true;
  }

  private beginSinkWashing(
    sinkSlot: ResolvedInteractionSlot,
    kandy: CharacterAgent,
    callbacks: ActivityCallbacks
  ): void {
    const s = this.state;
    const washDur = scaledDuration(getSimConfig().durations.sinkWashSec, 2.5);
    kandy.inScriptOverride = true;
    kandy.yaw = sinkSlot.facingYaw;
    kandy.state = 'idle';
    kandy.carriedItem = 'none';
    kandy.kandyAction = 'wash_dishes';
    kandy.statusLabel = 'Washing breakfast dishes in the sink 🫧';

    s.sinkWashPhase = 'washing';
    s.sinkWashTimer = washDur;
    s.sinkWashSfxTimer = 1.6;
    s.sinkWashHardTimeout = Math.max(20, washDur + 14);

    callbacks.setKitchenTapVFX?.(true, s.mealSinkPos ?? undefined, s.mealSinkRot);
    callbacks.playSound?.('tap_running');
    callbacks.playSound?.('dish_wash');
    this.emitSinkVfx(callbacks);
  }

  private updateSinkWashUp(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    allowAuto: boolean,
    callbacks: ActivityCallbacks
  ): void {
    const s = this.state;
    const { kandy } = agents;

    if (s.sinkWashPhase === 'idle') {
      // Automatic cleaning trigger: whenever Kandy is inside the Kitchen and dirty dishes sit in the sink!
      if (
        allowAuto &&
        isRoutineAutoEnabled('sinkWashUp') &&
        s.dirtySinkItems.length > 0 &&
        s.sinkWashCooldown <= 0 &&
        s.mealPhase === 'idle' &&
        !s.pausedMeal &&
        kandy.floor === 0 &&
        kandy.currentRoom === 'kitchen' &&
        kandy.state !== 'napping' &&
        !s.isAgentReservedForManual('kandy')
      ) {
        if (!this.triggerSinkWashUp(grid, registry, agents, allAgents, callbacks)) {
          s.sinkWashCooldown = 8;
        }
      }
      return;
    }

    s.sinkWashHardTimeout -= dt;
    if (s.sinkWashHardTimeout <= 0) {
      s.sinkWashCooldown = 8;
      this.teardownSinkWashUp(callbacks, grid, allAgents);
      return;
    }

    const cfg = getSimConfig();
    const speedFactor = Math.max(0.35, Math.min(cfg.characterSpeeds.kandy, cfg.global.actionTempo));

    if (s.sinkWashPhase === 'to_sink') {
      if (!kandy.onStairs && kandy.path.length === 0) {
        const sinkSlot = this.resolveStationSlot('sink', registry, kandy, allAgents);
        if (!sinkSlot) {
          s.sinkWashCooldown = 8;
          this.teardownSinkWashUp(callbacks, grid, allAgents);
          return;
        }
        const dist = Math.hypot(kandy.position.x - sinkSlot.anchorPos.x, kandy.position.z - sinkSlot.anchorPos.z);
        if (kandy.floor !== 0 || dist > 1.75) {
          if (s.sinkWashRepathRetries < 3) {
            s.sinkWashRepathRetries++;
            const approach =
              findNearestUnoccupiedWalkableTile(grid, sinkSlot.approachTile, allAgents, kandy.id, 2) ??
              sinkSlot.approachTile;
            if (kandy.walkToTile(grid, approach, 'Heading to kitchen sink to wash up 🫧', allAgents)) return;
          }
          s.sinkWashCooldown = 8;
          this.teardownSinkWashUp(callbacks, grid, allAgents);
          return;
        }
        this.beginSinkWashing(sinkSlot, kandy, callbacks);
      }
      return;
    }

    if (s.sinkWashPhase === 'washing') {
      s.sinkWashTimer -= dt;
      s.sinkWashSfxTimer -= dt;
      if (s.sinkWashSfxTimer <= 0) {
        s.sinkWashSfxTimer = 2.4;
        callbacks.playSound?.('dish_wash');
      }
      if (s.sinkWashTimer <= 0) {
        callbacks.setKitchenTapVFX?.(false);
        kandy.kandyAction = 'none';
        kandy.inScriptOverride = false;

        // Queue cupboard put-aways matching washed items (bowls/plates -> head-height; frying pan -> floor cupboard!)
        const queue: Array<'high_cupboard' | 'low_cupboard'> = [];
        if (s.dirtySinkItems.includes('cereal_bowl') || s.dirtySinkItems.includes('breakfast_plate')) {
          queue.push('high_cupboard');
        }
        if (s.dirtySinkItems.includes('frying_pan')) {
          queue.push('low_cupboard');
        }
        s.dirtySinkItems = [];
        s.sinkPutAwayQueue = queue;
        this.emitSinkVfx(callbacks);

        if (queue.length === 0) {
          s.sinkWashCooldown = sampleRoutineCooldown('sinkWashUp', 0.25);
          this.teardownSinkWashUp(callbacks, grid, allAgents);
          return;
        }

        const firstDest = queue[0];
        const cupSlot = this.resolveStationSlot(firstDest, registry, kandy, allAgents);
        if (!cupSlot) {
          s.sinkWashCooldown = sampleRoutineCooldown('sinkWashUp', 0.25);
          this.teardownSinkWashUp(callbacks, grid, allAgents);
          return;
        }

        kandy.carriedItem = firstDest === 'low_cupboard' ? 'frying_pan' : 'clean_dish';
        const approach =
          findNearestUnoccupiedWalkableTile(grid, cupSlot.approachTile, allAgents, kandy.id, 2) ??
          cupSlot.approachTile;
        if (!kandy.walkToTile(grid, approach, 'Putting washed dishes back in cupboard 🍽️', allAgents)) {
          s.sinkWashCooldown = sampleRoutineCooldown('sinkWashUp', 0.25);
          this.teardownSinkWashUp(callbacks, grid, allAgents);
          return;
        }

        s.sinkWashPhase = 'putting_away';
        s.sinkWashTimer = 0; // 0 = still walking to cupboard; >0 = performing put-away pose
        s.sinkWashRepathRetries = 0;
        s.sinkWashHardTimeout = Math.ceil(32 / speedFactor);
      }
      return;
    }

    if (s.sinkWashPhase === 'putting_away') {
      const dest = s.sinkPutAwayQueue[0];
      if (!dest) {
        s.sinkWashCooldown = sampleRoutineCooldown('sinkWashUp', 0.25);
        this.teardownSinkWashUp(callbacks, grid, allAgents);
        return;
      }

      if (s.sinkWashTimer > 0) {
        s.sinkWashTimer -= dt;
        if (s.sinkWashTimer <= 0) {
          callbacks.playSound?.('item_drop');
          s.sinkPutAwayQueue.shift();
          const nextDest = s.sinkPutAwayQueue[0];
          if (nextDest) {
            kandy.carriedItem = nextDest === 'low_cupboard' ? 'frying_pan' : 'clean_dish';
            kandy.kandyAction =
              nextDest === 'low_cupboard' ? 'reach_low_cupboard' : 'reach_high_cupboard';
            kandy.statusLabel =
              nextDest === 'low_cupboard'
                ? 'Putting clean frying pan in floor cupboard 🍳'
                : 'Putting clean dishes in wall cupboard 🍽️';
            s.sinkWashTimer = scaledDuration(1.15, 0.45);
            s.sinkWashHardTimeout = Math.max(s.sinkWashHardTimeout, 14);
            return;
          }
          callbacks.showBubble(
            'kandy',
            '👓 Kandy',
            KANDY_COLOR,
            'Sparkling clean sink and everything put back in the cupboards! ✨🫧',
            2.8
          );
          s.sinkWashCooldown = sampleRoutineCooldown('sinkWashUp', 0.25);
          this.teardownSinkWashUp(callbacks, grid, allAgents);
        }
        return;
      }

      // Arriving at cupboard to begin put-away animation
      if (!kandy.onStairs && kandy.path.length === 0) {
        const cupSlot = this.resolveStationSlot(dest, registry, kandy, allAgents);
        if (!cupSlot) {
          s.sinkWashCooldown = 8;
          this.teardownSinkWashUp(callbacks, grid, allAgents);
          return;
        }
        const dist = Math.hypot(kandy.position.x - cupSlot.anchorPos.x, kandy.position.z - cupSlot.anchorPos.z);
        if (kandy.floor !== 0 || dist > 1.75) {
          if (s.sinkWashRepathRetries < 3) {
            s.sinkWashRepathRetries++;
            const approach =
              findNearestUnoccupiedWalkableTile(grid, cupSlot.approachTile, allAgents, kandy.id, 2) ??
              cupSlot.approachTile;
            if (kandy.walkToTile(grid, approach, 'Putting washed dishes back in cupboard 🍽️', allAgents)) return;
          }
          s.sinkWashCooldown = 8;
          this.teardownSinkWashUp(callbacks, grid, allAgents);
          return;
        }
        kandy.inScriptOverride = true;
        kandy.yaw = cupSlot.facingYaw;
        kandy.state = 'idle';
        kandy.kandyAction = dest === 'low_cupboard' ? 'reach_low_cupboard' : 'reach_high_cupboard';
        kandy.statusLabel =
          dest === 'low_cupboard'
            ? 'Putting clean frying pan in floor cupboard 🍳'
            : 'Putting clean dishes in wall cupboard 🍽️';
        s.sinkWashTimer = scaledDuration(1.15, 0.45);
        s.sinkWashHardTimeout = Math.max(s.sinkWashHardTimeout, 14);
      }
    }
  }

  teardownSinkWashUp(
    callbacks: ActivityCallbacks,
    _grid?: NavGrid,
    allAgents?: readonly CharacterAgent[]
  ): void {
    const s = this.state;
    const wasActive = s.sinkWashPhase !== 'idle';
    s.sinkWashPhase = 'idle';
    s.sinkWashTimer = 0;
    s.sinkWashSfxTimer = 0;
    s.sinkWashHardTimeout = 0;
    s.sinkWashRepathRetries = 0;
    s.sinkPutAwayQueue = [];
    if (wasActive) {
      callbacks.setKitchenTapVFX?.(false);
      this.emitSinkVfx(callbacks);
      const kandy = allAgents?.find((a) => a.id === 'kandy');
      if (kandy) {
        kandy.carriedItem = 'none';
        kandy.kandyAction = 'none';
        kandy.releaseScriptSafely();
        s.leases.release(kandy, 'sink_wash');
      }
    }
  }

  updateMealAndKitchen(
    dt: number,
    grid: NavGrid,
    registry: WorldRegistry,
    agents: ActivityAgents,
    allAgents: readonly CharacterAgent[],
    allowAuto: boolean,
    timeOfDay: TimeOfDay,
    callbacks: ActivityCallbacks,
    ukHour?: number
  ): void {
    const s = this.state;
    const { kandy } = agents;

    if (s.mealPhase === 'idle') {
      // 1. Always check if an interrupted Breakfast can resume cleanly (even when autonomy is toggled off!)
      if (s.pausedMeal) {
        const canTick =
          s.gingerIntruderPhase === 'idle' &&
          !kandy.isOutdoors &&
          !kandy.onStairs &&
          !kandy.inScriptOverride &&
          !this.isKandyBusyInCoreRoutine() &&
          !s.leases.hasLease(kandy);
        if (canTick) {
          s.pausedMeal.resumeDelaySec -= dt;
          if (s.pausedMeal.resumeDelaySec <= 0) {
            this.tryResumePausedMeal(grid, registry, agents, allAgents, callbacks);
          }
        }
      } else if (
        allowAuto &&
        isRoutineAutoEnabled('breakfast') &&
        isBreakfastWindow(timeOfDay, ukHour) &&
        s.breakfastCooldown <= 0 &&
        !s.pausedReading &&
        kandy.state !== 'napping' &&
        !s.isAgentReservedForManual('kandy')
      ) {
        const started = this.triggerKandyBreakfast(undefined, grid, registry, agents, allAgents, callbacks);
        if (!started) {
          s.breakfastCooldown = 25;
        }
      }

      // 2. Update persistent Dirty Kitchen Sink Wash-Up routine whenever no meal is active!
      if (s.mealPhase === 'idle') {
        this.updateSinkWashUp(dt, grid, registry, agents, allAgents, allowAuto, callbacks);
      }
      return;
    }

    if (s.mealPhase === 'to_parked_resume') {
      s.mealHardTimeout -= dt;
      if (s.mealHardTimeout <= 0) {
        this.teardownMeal(callbacks, true, grid, allAgents);
        return;
      }
      if (!kandy.onStairs && kandy.path.length === 0) {
        const slot = this.resolveStationSlot(this.resumeParkedLocation, registry, kandy, allAgents);
        const nearSurface =
          !slot ||
          (kandy.floor === 0 &&
            Math.hypot(kandy.position.x - slot.anchorPos.x, kandy.position.z - slot.anchorPos.z) <= 1.75);
        if (!nearSurface && slot) {
          if (s.mealRepathRetries < 3) {
            s.mealRepathRetries++;
            const approach =
              findNearestUnoccupiedWalkableTile(grid, slot.approachTile, allAgents, kandy.id, 2) ??
              slot.approachTile;
            if (kandy.walkToTile(grid, approach, 'Heading back to pick up breakfast 🍳', allAgents)) return;
          }
          // Still blocked -> preserve pausedMeal cleanly and retry shortly!
          if (s.mealKind) {
            s.pausedMeal = {
              mealKind: s.mealKind,
              stepIndex: s.mealStepIndex,
              stepRemainingSec: this.resumeStepRemainingSec,
              parkedLocation: this.resumeParkedLocation,
              parkedCarriedItem: this.resumeCarriedItem,
              parkedPropVisual: this.resumePropVisual,
              counterItems: [...s.mealCounterItems],
              hobPan: s.mealHobPan,
              tableItems: [...s.mealTableItems],
              resumeDelaySec: 2.0,
            };
          }
          this.teardownMeal(callbacks, false, grid, allAgents);
          return;
        }
        this.finishPickupAndResumeStep(grid, registry, kandy, allAgents, callbacks);
      }
      return;
    }

    const recipe = this.getCurrentRecipe();
    const step = recipe?.[s.mealStepIndex];
    if (!recipe || !step) {
      this.teardownMeal(callbacks, true, grid, allAgents);
      return;
    }

    s.mealHardTimeout -= dt;
    if (s.mealHardTimeout <= 0) {
      this.teardownMeal(callbacks, true, grid, allAgents);
      return;
    }

    if (s.mealPhase === 'walking_step') {
      const overrideDur = this.resumeStepRemainingSec > 0 ? this.resumeStepRemainingSec : undefined;
      if (step.target === 'sofa') {
        if (kandy.state === 'sitting' && kandy.getActiveSlot()) {
          this.resumeStepRemainingSec = 0;
          this.enterPerformingStep(step, kandy.getActiveSlot()!, kandy, registry, callbacks, overrideDur);
          return;
        }
        if (!kandy.onStairs && kandy.path.length === 0 && !kandy.getActiveSlot()) {
          if (s.mealRepathRetries < 3) {
            s.mealRepathRetries++;
            const seatSlot = this.resolveStationSlot('sofa', registry, kandy, allAgents);
            if (seatSlot && kandy.goToSlot(grid, seatSlot, allAgents)) return;
          }
          this.teardownMeal(callbacks, true, grid, allAgents);
        }
        return;
      }

      if (!kandy.onStairs && kandy.path.length === 0) {
        const slot = this.resolveStationSlot(step.target, registry, kandy, allAgents);
        if (!slot) {
          this.teardownMeal(callbacks, true, grid, allAgents);
          return;
        }
        const dist = Math.hypot(kandy.position.x - slot.anchorPos.x, kandy.position.z - slot.anchorPos.z);
        if (kandy.floor !== 0 || dist > 1.75) {
          if (s.mealRepathRetries < 3) {
            s.mealRepathRetries++;
            const approach =
              findNearestUnoccupiedWalkableTile(grid, slot.approachTile, allAgents, kandy.id, 2) ??
              slot.approachTile;
            if (kandy.walkToTile(grid, approach, step.walkingStatus, allAgents)) return;
          }
          this.teardownMeal(callbacks, true, grid, allAgents);
          return;
        }
        this.resumeStepRemainingSec = 0;
        this.enterPerformingStep(step, slot, kandy, registry, callbacks, overrideDur);
      }
      return;
    }

    if (s.mealPhase === 'performing_step') {
      s.mealStepTimer -= dt;
      if (step.loopSfx && step.loopSfxIntervalSec) {
        s.mealSfxTimer -= dt;
        if (s.mealSfxTimer <= 0) {
          s.mealSfxTimer = step.loopSfxIntervalSec;
          callbacks.playSound?.(step.loopSfx);
        }
      }
      if (s.mealStepTimer <= 0) {
        kandy.kandyAction = 'none';
        kandy.inScriptOverride = false;
        step.onComplete?.(this.makeStepContext(kandy, registry, callbacks));

        s.mealStepIndex++;
        if (s.mealStepIndex >= recipe.length) {
          s.breakfastCooldown = sampleRoutineCooldown('breakfast', 0.2);
          this.teardownMeal(callbacks, true, grid, allAgents);
          return;
        }
        if (!this.startCurrentStep(grid, registry, kandy, allAgents, callbacks)) {
          this.teardownMeal(callbacks, true, grid, allAgents);
        }
      }
    }
  }
}
